import { Router } from 'express';
import type { Env } from '../../config/env.js';
import { createRequireAuth, requireRole } from '../../middleware/auth.js';
import { createBurstRateLimiter, createHeavyOpRateLimiter, createPublicReadRateLimiter } from '../../middleware/rate-limit.js';
import { createResolveFcShop, requireFcRole } from './fc-shop-context.js';
import { FcommerceController } from './fcommerce.controller.js';
import type { FcommerceService } from './fcommerce.service.js';

/** Express router for `/api/v1/fc` shop, courier settings, team, orders, risk & webhooks. */
export function createFcommerceRouter(service: FcommerceService, env: Env): Router {
  const router = Router();
  const controller = new FcommerceController(service);
  const requireAuth = createRequireAuth(env);
  const resolveFcShop = createResolveFcShop(service);
  const heavyLimiter = createHeavyOpRateLimiter(env.NODE_ENV === 'test' ? 500 : 30);
  const webhookLimiter = createBurstRateLimiter(env.NODE_ENV === 'test' ? 200 : 30);

  router.post(
    '/shops',
    requireAuth,
    requireRole('owner', 'platform_admin'),
    controller.createShop,
  );
  router.get('/shops/me', requireAuth, resolveFcShop, controller.getMyShop);
  router.patch(
    '/shops/me',
    requireAuth,
    resolveFcShop,
    requireFcRole('owner'),
    controller.updateMyShop,
  );

  router.put(
    '/settings/steadfast',
    requireAuth,
    resolveFcShop,
    requireFcRole('owner'),
    controller.updateSteadfastSettings,
  );
  router.post(
    '/settings/webhook-token',
    requireAuth,
    resolveFcShop,
    requireFcRole('owner'),
    controller.generateWebhookToken,
  );

  router.get(
    '/team/members',
    requireAuth,
    resolveFcShop,
    requireFcRole('owner'),
    controller.listTeamMembers,
  );
  router.post(
    '/team/members',
    requireAuth,
    resolveFcShop,
    requireFcRole('owner'),
    controller.upsertTeamMember,
  );

  router.get('/website-orders', requireAuth, resolveFcShop, controller.listWebsiteOrders);
  router.post(
    '/orders/parse',
    heavyLimiter,
    requireAuth,
    resolveFcShop,
    requireFcRole('owner', 'moderator'),
    controller.parseOrder,
  );
  router.post(
    '/orders',
    requireAuth,
    resolveFcShop,
    requireFcRole('owner', 'moderator'),
    controller.createOrder,
  );
  router.get('/orders', requireAuth, resolveFcShop, controller.listOrders);
  router.get('/orders/:id', requireAuth, resolveFcShop, controller.getOrder);
  router.patch(
    '/orders/:id/advance',
    requireAuth,
    resolveFcShop,
    requireFcRole('owner', 'moderator'),
    controller.updateOrderAdvance,
  );
  router.get('/risk/:phone', heavyLimiter, requireAuth, resolveFcShop, controller.evaluateRisk);
  router.post(
    '/orders/risk-check',
    heavyLimiter,
    requireAuth,
    resolveFcShop,
    controller.evaluateRiskPost,
  );
  router.post(
    '/orders/:id/book',
    heavyLimiter,
    requireAuth,
    resolveFcShop,
    requireFcRole('owner', 'moderator'),
    controller.bookOrder,
  );
  router.post(
    '/orders/:id/book-steadfast',
    heavyLimiter,
    requireAuth,
    resolveFcShop,
    requireFcRole('owner', 'moderator'),
    controller.bookOrder,
  );
  router.post(
    '/orders/:id/sync-status',
    heavyLimiter,
    requireAuth,
    resolveFcShop,
    requireFcRole('owner', 'moderator'),
    controller.syncOrderStatus,
  );

  // Public server-to-server webhook verified with per-shop Bearer token (CSRF-exempt in csrf.ts)
  router.post('/webhooks/steadfast/:shopId', webhookLimiter, controller.handleSteadfastWebhook);

  // Owner-only finance & team analytics
  router.get(
    '/finance/summary',
    requireAuth,
    resolveFcShop,
    requireFcRole('owner'),
    controller.getFinanceSummary,
  );
  router.get(
    '/finance/payouts',
    requireAuth,
    resolveFcShop,
    requireFcRole('owner'),
    controller.listPayouts,
  );
  router.post(
    '/finance/sync',
    heavyLimiter,
    requireAuth,
    resolveFcShop,
    requireFcRole('owner'),
    controller.syncPayouts,
  );
  router.get(
    '/finance/export.csv',
    requireAuth,
    resolveFcShop,
    requireFcRole('owner'),
    controller.exportLedgerCsv,
  );
  router.get(
    '/team/stats',
    requireAuth,
    resolveFcShop,
    requireFcRole('owner'),
    controller.getTeamStats,
  );

  // Subscriptions & Platform Admin TrxID approval queue
  router.post(
    '/subscriptions/request',
    requireAuth,
    resolveFcShop,
    requireFcRole('owner'),
    controller.requestSubscription,
  );
  router.get(
    '/subscriptions',
    requireAuth,
    resolveFcShop,
    requireFcRole('owner'),
    controller.listMySubscriptions,
  );
  router.get(
    '/subscriptions/admin/all',
    requireAuth,
    requireRole('platform_admin'),
    controller.listAllSubscriptionsAdmin,
  );
  router.patch(
    '/subscriptions/:id/review',
    requireAuth,
    requireRole('platform_admin'),
    controller.reviewSubscription,
  );

  return router;
}

/** Public rate-limited router for `/api/v1/public/fc` privacy-safe parcel tracking. */
export function createPublicFcommerceRouter(
  service: FcommerceService,
  env: Env,
  publicReadMax?: number,
): Router {
  const router = Router();
  const controller = new FcommerceController(service);
  const limiter = createPublicReadRateLimiter(publicReadMax ?? (env.NODE_ENV === 'test' ? 1000 : 120));

  router.get('/track', limiter, controller.trackPublicParcel);

  return router;
}

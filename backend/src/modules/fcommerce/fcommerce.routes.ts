import { Router } from 'express';
import type { Env } from '../../config/env.js';
import { createRequireAuth, requireRole } from '../../middleware/auth.js';
import { createResolveFcShop, requireFcRole } from './fc-shop-context.js';
import { FcommerceController } from './fcommerce.controller.js';
import type { FcommerceService } from './fcommerce.service.js';

/** Express router for `/api/v1/fc` shop, courier settings, and team endpoints. */
export function createFcommerceRouter(service: FcommerceService, env: Env): Router {
  const router = Router();
  const controller = new FcommerceController(service);
  const requireAuth = createRequireAuth(env);
  const resolveFcShop = createResolveFcShop(service);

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

  return router;
}

import { Router } from 'express';
import type { Env } from '../../config/env.js';
import { createRequireAuth } from '../../middleware/auth.js';
import {
  createBurstRateLimiter,
  createHeavyOpRateLimiter,
} from '../../middleware/rate-limit.js';
import { createResolveFcShop, requireFcRole } from './fc-shop-context.js';
import { FcOmnichannelController } from './fc-omnichannel.controller.js';
import type { FcOmnichannelService } from './fc-omnichannel.service.js';
import type { FcommerceService } from './fcommerce.service.js';

/** Express router for `/api/v1/fc` Meta channels, webhooks, unified inbox, AI extractions & catalog. */
export function createFcOmnichannelRouter(
  omniService: FcOmnichannelService,
  fcommerceService: FcommerceService,
  env: Env,
): Router {
  const router = Router();
  const controller = new FcOmnichannelController(omniService);
  const requireAuth = createRequireAuth(env);
  const resolveFcShop = createResolveFcShop(fcommerceService);
  const heavyLimiter = createHeavyOpRateLimiter(env.NODE_ENV === 'test' ? 500 : 30);
  const webhookLimiter = createBurstRateLimiter(env.NODE_ENV === 'test' ? 200 : 60);

  // Stage 1: FB Page & Instagram Channel Connections (Owner only)
  router.get(
    '/channels/webhook-info',
    requireAuth,
    resolveFcShop,
    requireFcRole('owner'),
    controller.getMetaWebhookInfo,
  );
  router.get(
    '/channels',
    requireAuth,
    resolveFcShop,
    requireFcRole('owner'),
    controller.listChannels,
  );
  router.get(
    '/channels/meta/oauth-url',
    requireAuth,
    resolveFcShop,
    requireFcRole('owner'),
    controller.getMetaOauthUrl,
  );
  router.post(
    '/channels/meta/callback',
    heavyLimiter,
    requireAuth,
    resolveFcShop,
    requireFcRole('owner'),
    controller.handleMetaOauthCallback,
  );
  router.post(
    '/channels/manual',
    heavyLimiter,
    requireAuth,
    resolveFcShop,
    requireFcRole('owner'),
    controller.connectManualChannel,
  );
  router.post(
    '/channels/:id/health',
    heavyLimiter,
    requireAuth,
    resolveFcShop,
    requireFcRole('owner'),
    controller.checkChannelHealth,
  );
  router.post(
    '/channels/:id/sync',
    heavyLimiter,
    requireAuth,
    resolveFcShop,
    requireFcRole('owner', 'moderator'),
    controller.syncChannelMessages,
  );

  // Stage 2: Public Meta Webhook Challenge, Fast-Ack Event Ingestion & Data Deletion
  router.get('/webhooks/meta', webhookLimiter, controller.verifyMetaWebhook);
  router.post('/webhooks/meta', webhookLimiter, controller.handleMetaWebhook);
  router.post('/webhooks/meta/data-deletion', webhookLimiter, controller.handleMetaDataDeletion);

  // Stage 2: Unified Messenger & Instagram Inbox
  router.post(
    '/inbox/sync',
    heavyLimiter,
    requireAuth,
    resolveFcShop,
    requireFcRole('owner', 'moderator'),
    controller.syncInboxAllChannels,
  );
  router.get(
    '/inbox/conversations',
    requireAuth,
    resolveFcShop,
    controller.listConversations,
  );
  router.get(
    '/inbox/conversations/:id',
    requireAuth,
    resolveFcShop,
    controller.getConversationDetail,
  );
  router.post(
    '/inbox/conversations/:id/reply',
    heavyLimiter,
    requireAuth,
    resolveFcShop,
    requireFcRole('owner', 'moderator'),
    controller.replyConversation,
  );
  router.patch(
    '/inbox/conversations/:id/status',
    requireAuth,
    resolveFcShop,
    requireFcRole('owner', 'moderator'),
    controller.updateConversationStatus,
  );

  // Stage 3: AI Extractions (Name, Phone, Email, District, Address, Items, Intent)
  router.post(
    '/ai/extract',
    heavyLimiter,
    requireAuth,
    resolveFcShop,
    requireFcRole('owner', 'moderator'),
    controller.runAiExtract,
  );
  router.get(
    '/ai/extractions/:conversationId',
    requireAuth,
    resolveFcShop,
    controller.listExtractionsByConversation,
  );

  // Quick Replies & Shop Product Catalog
  router.get('/quick-replies', requireAuth, resolveFcShop, controller.listQuickReplies);
  router.post(
    '/quick-replies',
    requireAuth,
    resolveFcShop,
    requireFcRole('owner', 'moderator'),
    controller.upsertQuickReply,
  );
  router.delete(
    '/quick-replies/:id',
    requireAuth,
    resolveFcShop,
    requireFcRole('owner', 'moderator'),
    controller.deleteQuickReply,
  );

  router.get('/products', requireAuth, resolveFcShop, controller.listProducts);
  router.post(
    '/products',
    requireAuth,
    resolveFcShop,
    requireFcRole('owner'),
    controller.createProduct,
  );
  router.patch(
    '/products/:id',
    requireAuth,
    resolveFcShop,
    requireFcRole('owner'),
    controller.updateProduct,
  );
  router.delete(
    '/products/:id',
    requireAuth,
    resolveFcShop,
    requireFcRole('owner'),
    controller.deleteProduct,
  );

  return router;
}

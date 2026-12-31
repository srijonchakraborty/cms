import { Router } from 'express';
import type { Env } from '../../config/env.js';
import { createRequireAuth, requireRole } from '../../middleware/auth.js';
import { createAuthRateLimiter, createHeavyOpRateLimiter } from '../../middleware/rate-limit.js';
import { SocialController } from './social.controller.js';
import type { SocialService } from './social.service.js';

export function createSiteSocialRouter(service: SocialService, env: Env): Router {
  const router = Router({ mergeParams: true });
  const controller = new SocialController(service);
  const requireAuth = createRequireAuth(env);
  const previewLimiter = createAuthRateLimiter(env.NODE_ENV === 'test' ? 200 : 15);
  const publishLimiter = createHeavyOpRateLimiter(env.NODE_ENV === 'test' ? 500 : 30);

  router.post(
    '/preview',
    previewLimiter,
    requireAuth,
    requireRole('owner', 'editor', 'platform_admin'),
    controller.previewFacebookPost,
  );
  router.post(
    '/publish',
    publishLimiter,
    requireAuth,
    requireRole('owner', 'editor', 'platform_admin'),
    controller.publishFacebookPost,
  );

  return router;
}

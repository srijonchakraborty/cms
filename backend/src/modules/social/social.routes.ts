import { Router } from 'express';
import type { Env } from '../../config/env.js';
import { createRequireAuth, requireRole } from '../../middleware/auth.js';
import { SocialController } from './social.controller.js';
import type { SocialService } from './social.service.js';

export function createSiteSocialRouter(service: SocialService, env: Env): Router {
  const router = Router({ mergeParams: true });
  const controller = new SocialController(service);
  const requireAuth = createRequireAuth(env);

  router.post(
    '/preview',
    requireAuth,
    requireRole('owner', 'editor', 'platform_admin'),
    controller.previewFacebookPost,
  );
  router.post(
    '/publish',
    requireAuth,
    requireRole('owner', 'editor', 'platform_admin'),
    controller.publishFacebookPost,
  );

  return router;
}

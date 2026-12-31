import { Router } from 'express';
import type { Env } from '../../config/env.js';
import { createRequireAuth, requireRole } from '../../middleware/auth.js';
import { createHeavyOpRateLimiter } from '../../middleware/rate-limit.js';
import { LocalizationController } from './localization.controller.js';
import type { LocalizationService } from './localization.service.js';

export function createLocalizationRouter(service: LocalizationService, env: Env): Router {
  const router = Router();
  const controller = new LocalizationController(service);
  const requireAuth = createRequireAuth(env);
  const batchLimiter = createHeavyOpRateLimiter(env.NODE_ENV === 'test' ? 500 : 30);

  router.get(
    '/',
    requireAuth,
    requireRole('owner', 'editor', 'viewer', 'platform_admin'),
    controller.list,
  );
  router.get(
    '/cms-bundle',
    requireAuth,
    requireRole('owner', 'editor', 'viewer', 'platform_admin'),
    controller.getCmsBundle,
  );
  router.put(
    '/',
    requireAuth,
    requireRole('owner', 'editor', 'platform_admin'),
    controller.upsert,
  );
  router.post(
    '/import',
    batchLimiter,
    requireAuth,
    requireRole('owner', 'editor', 'platform_admin'),
    controller.importBatch,
  );
  router.post(
    '/publish',
    batchLimiter,
    requireAuth,
    requireRole('owner', 'editor', 'platform_admin'),
    controller.publish,
  );
  router.delete(
    '/:id',
    requireAuth,
    requireRole('owner', 'editor', 'platform_admin'),
    controller.remove,
  );

  return router;
}

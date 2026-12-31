import { Router } from 'express';
import type { Env } from '../../config/env.js';
import { createRequireAuth, requireRole } from '../../middleware/auth.js';
import { createHeavyOpRateLimiter } from '../../middleware/rate-limit.js';
import { LanguagesController } from './languages.controller.js';
import type { LanguagesService } from './languages.service.js';

export function createSiteLanguagesRouter(service: LanguagesService, env: Env): Router {
  const router = Router({ mergeParams: true });
  const controller = new LanguagesController(service);
  const requireAuth = createRequireAuth(env);
  const packLimiter = createHeavyOpRateLimiter(env.NODE_ENV === 'test' ? 500 : 30);

  router.get(
    '/export',
    packLimiter,
    requireAuth,
    requireRole('owner', 'editor', 'viewer', 'platform_admin'),
    controller.exportPack,
  );
  router.post(
    '/import',
    packLimiter,
    requireAuth,
    requireRole('owner', 'editor', 'platform_admin'),
    controller.importPack,
  );

  return router;
}

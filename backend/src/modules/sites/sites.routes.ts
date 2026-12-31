import { Router } from 'express';
import type { Env } from '../../config/env.js';
import { createRequireAuth, requireRole } from '../../middleware/auth.js';
import { createHeavyOpRateLimiter } from '../../middleware/rate-limit.js';
import { SitesController } from './sites.controller.js';
import type { SitesService } from './sites.service.js';

export function createSitesRouter(service: SitesService, env: Env): Router {
  const router = Router();
  const controller = new SitesController(service);
  const requireAuth = createRequireAuth(env);
  const siteOpsLimiter = createHeavyOpRateLimiter(env.NODE_ENV === 'test' ? 500 : 30);

  router.get('/', requireAuth, requireRole('owner', 'editor', 'viewer', 'platform_admin'), controller.list);
  router.post('/', siteOpsLimiter, requireAuth, requireRole('owner', 'platform_admin'), controller.create);
  router.get('/:id', requireAuth, requireRole('owner', 'editor', 'viewer', 'platform_admin'), controller.getOne);
  router.patch('/:id', requireAuth, requireRole('owner', 'editor', 'platform_admin'), controller.update);
  router.delete('/:id', siteOpsLimiter, requireAuth, requireRole('owner', 'platform_admin'), controller.remove);
  router.post('/:id/assign', siteOpsLimiter, requireAuth, requireRole('platform_admin'), controller.assignToTenant);

  return router;
}

import { Router } from 'express';
import type { Env } from '../../config/env.js';
import { createRequireAuth, requireRole } from '../../middleware/auth.js';
import { SitesController } from './sites.controller.js';
import type { SitesService } from './sites.service.js';

export function createSitesRouter(service: SitesService, env: Env): Router {
  const router = Router();
  const controller = new SitesController(service);
  const requireAuth = createRequireAuth(env);

  router.get('/', requireAuth, requireRole('owner', 'editor', 'viewer', 'platform_admin'), controller.list);
  router.post('/', requireAuth, requireRole('owner', 'platform_admin'), controller.create);
  router.get('/:id', requireAuth, requireRole('owner', 'editor', 'viewer', 'platform_admin'), controller.getOne);
  router.patch('/:id', requireAuth, requireRole('owner', 'editor', 'platform_admin'), controller.update);
  router.delete('/:id', requireAuth, requireRole('owner', 'platform_admin'), controller.remove);
  router.post('/:id/assign', requireAuth, requireRole('platform_admin'), controller.assignToTenant);

  return router;
}

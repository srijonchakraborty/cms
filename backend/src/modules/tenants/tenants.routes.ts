import { Router } from 'express';
import type { Env } from '../../config/env.js';
import { createRequireAuth, requireRole } from '../../middleware/auth.js';
import { TenantsController } from './tenants.controller.js';
import type { TenantsService } from './tenants.service.js';

export function createTenantsRouter(service: TenantsService, env: Env): Router {
  const router = Router();
  const controller = new TenantsController(service);
  const requireAuth = createRequireAuth(env);

  router.get('/me', requireAuth, controller.getMine);
  router.get('/me/export', requireAuth, requireRole('owner', 'platform_admin'), controller.exportMine);
  router.get('/', requireAuth, requireRole('platform_admin'), controller.list);
  router.post('/', requireAuth, requireRole('platform_admin'), controller.create);
  router.patch('/:id', requireAuth, requireRole('platform_admin'), controller.update);

  return router;
}

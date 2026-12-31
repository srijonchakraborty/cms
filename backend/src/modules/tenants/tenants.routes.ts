import { Router } from 'express';
import type { Env } from '../../config/env.js';
import { createRequireAuth, requireRole } from '../../middleware/auth.js';
import { createHeavyOpRateLimiter } from '../../middleware/rate-limit.js';
import { TenantsController } from './tenants.controller.js';
import type { TenantsService } from './tenants.service.js';

export function createTenantsRouter(service: TenantsService, env: Env): Router {
  const router = Router();
  const controller = new TenantsController(service);
  const requireAuth = createRequireAuth(env);
  const tenantAdminLimiter = createHeavyOpRateLimiter(env.NODE_ENV === 'test' ? 500 : 30);

  router.get('/me', requireAuth, controller.getMine);
  router.get(
    '/me/export',
    tenantAdminLimiter,
    requireAuth,
    requireRole('owner', 'platform_admin'),
    controller.exportMine,
  );
  router.get('/', requireAuth, requireRole('platform_admin'), controller.list);
  router.post('/', tenantAdminLimiter, requireAuth, requireRole('platform_admin'), controller.create);
  router.patch('/:id', tenantAdminLimiter, requireAuth, requireRole('platform_admin'), controller.update);

  return router;
}

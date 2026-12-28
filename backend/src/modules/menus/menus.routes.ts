import { Router } from 'express';
import type { Env } from '../../config/env.js';
import { createRequireAuth, requireRole } from '../../middleware/auth.js';
import { MenusController } from './menus.controller.js';
import type { MenusService } from './menus.service.js';

export function createSiteMenusRouter(service: MenusService, env: Env): Router {
  const router = Router({ mergeParams: true });
  const controller = new MenusController(service);
  const requireAuth = createRequireAuth(env);

  router.get(
    '/',
    requireAuth,
    requireRole('owner', 'editor', 'viewer', 'platform_admin'),
    controller.listBySite,
  );
  router.put(
    '/',
    requireAuth,
    requireRole('owner', 'editor', 'platform_admin'),
    controller.upsertForSite,
  );

  return router;
}

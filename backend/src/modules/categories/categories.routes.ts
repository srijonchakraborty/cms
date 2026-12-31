import { Router } from 'express';
import type { Env } from '../../config/env.js';
import { createRequireAuth, requireRole } from '../../middleware/auth.js';
import { CategoriesController } from './categories.controller.js';
import type { CategoriesService } from './categories.service.js';

export function createSiteCategoriesRouter(service: CategoriesService, env: Env): Router {
  const router = Router({ mergeParams: true });
  const controller = new CategoriesController(service);
  const requireAuth = createRequireAuth(env);

  router.get(
    '/',
    requireAuth,
    requireRole('owner', 'editor', 'viewer', 'platform_admin'),
    controller.listBySite,
  );
  router.post(
    '/',
    requireAuth,
    requireRole('owner', 'editor', 'platform_admin'),
    controller.create,
  );

  return router;
}

export function createCategoriesRouter(service: CategoriesService, env: Env): Router {
  const router = Router();
  const controller = new CategoriesController(service);
  const requireAuth = createRequireAuth(env);

  router.patch(
    '/:id',
    requireAuth,
    requireRole('owner', 'editor', 'platform_admin'),
    controller.update,
  );
  router.delete(
    '/:id',
    requireAuth,
    requireRole('owner', 'editor', 'platform_admin'),
    controller.remove,
  );

  return router;
}

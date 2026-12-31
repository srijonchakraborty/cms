import { Router } from 'express';
import type { Env } from '../../config/env.js';
import { createRequireAuth, requireRole } from '../../middleware/auth.js';
import { PagesController } from './pages.controller.js';
import type { PagesService } from './pages.service.js';

export function createSitePagesRouter(service: PagesService, env: Env): Router {
  const router = Router({ mergeParams: true });
  const controller = new PagesController(service);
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
    controller.createForSite,
  );

  return router;
}

export function createPagesRouter(service: PagesService, env: Env): Router {
  const router = Router();
  const controller = new PagesController(service);
  const requireAuth = createRequireAuth(env);

  router.get(
    '/:id',
    requireAuth,
    requireRole('owner', 'editor', 'viewer', 'platform_admin'),
    controller.getOne,
  );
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
  router.post(
    '/:id/publish',
    requireAuth,
    requireRole('owner', 'editor', 'platform_admin'),
    controller.publish,
  );
  router.post(
    '/:id/schedule',
    requireAuth,
    requireRole('owner', 'editor', 'platform_admin'),
    controller.schedule,
  );
  router.post(
    '/:id/preview-token',
    requireAuth,
    requireRole('owner', 'editor', 'viewer', 'platform_admin'),
    controller.createPreviewToken,
  );
  router.get(
    '/:id/preview',
    requireAuth,
    requireRole('owner', 'editor', 'viewer', 'platform_admin'),
    controller.previewDraft,
  );
  router.get(
    '/:id/translations',
    requireAuth,
    requireRole('owner', 'editor', 'viewer', 'platform_admin'),
    controller.listTranslations,
  );
  router.put(
    '/:id/translations/:locale',
    requireAuth,
    requireRole('owner', 'editor', 'platform_admin'),
    controller.upsertTranslation,
  );
  router.delete(
    '/:id/translations/:locale',
    requireAuth,
    requireRole('owner', 'editor', 'platform_admin'),
    controller.deleteTranslation,
  );

  return router;
}

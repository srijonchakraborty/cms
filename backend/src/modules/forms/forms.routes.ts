import { Router } from 'express';
import type { Env } from '../../config/env.js';
import { createRequireAuth, requireRole } from '../../middleware/auth.js';
import { createAuthRateLimiter } from '../../middleware/rate-limit.js';
import { FormsController } from './forms.controller.js';
import type { FormsService } from './forms.service.js';

export function createPublicFormsRouter(service: FormsService, env: Env): Router {
  const router = Router({ mergeParams: true });
  const controller = new FormsController(service);
  const formLimiter = createAuthRateLimiter(env.NODE_ENV === 'test' ? 100 : 15);

  router.post('/:formKey/submit', formLimiter, controller.submitPublic);

  return router;
}

export function createSiteSubmissionsRouter(service: FormsService, env: Env): Router {
  const router = Router({ mergeParams: true });
  const controller = new FormsController(service);
  const requireAuth = createRequireAuth(env);

  router.get(
    '/',
    requireAuth,
    requireRole('owner', 'editor', 'viewer', 'platform_admin'),
    controller.listForSite,
  );

  return router;
}

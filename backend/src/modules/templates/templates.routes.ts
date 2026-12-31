import { Router } from 'express';
import type { Env } from '../../config/env.js';
import { createRequireAuth, requireRole } from '../../middleware/auth.js';
import { createHeavyOpRateLimiter } from '../../middleware/rate-limit.js';
import { TemplatesController } from './templates.controller.js';
import type { TemplatesService } from './templates.service.js';

export function createTemplatesRoutes(service: TemplatesService, env: Env) {
  const controller = new TemplatesController(service);
  const requireAuth = createRequireAuth(env);
  const templateCreateLimiter = createHeavyOpRateLimiter(env.NODE_ENV === 'test' ? 500 : 30);

  const templatesRouter = Router();
  templatesRouter.get('/', requireAuth, controller.list);

  const createFromTemplateHandler = [
    templateCreateLimiter,
    requireAuth,
    requireRole('owner', 'platform_admin'),
    controller.createSiteFromTemplate,
  ] as const;

  return {
    templatesRouter,
    createFromTemplateHandler,
  };
}

import { Router } from 'express';
import type { Env } from '../../config/env.js';
import { createRequireAuth, requireRole } from '../../middleware/auth.js';
import { GovernanceController } from './governance.controller.js';
import type { GovernanceService } from './governance.service.js';

export function createGovernanceRoutes(service: GovernanceService, env: Env) {
  const controller = new GovernanceController(service);
  const requireAuth = createRequireAuth(env);

  const pageRevisionsRouter = Router({ mergeParams: true });
  pageRevisionsRouter.get(
    '/',
    requireAuth,
    requireRole('owner', 'editor', 'viewer', 'platform_admin'),
    controller.listRevisions,
  );
  pageRevisionsRouter.post(
    '/:revisionId/restore',
    requireAuth,
    requireRole('owner', 'editor', 'platform_admin'),
    controller.restoreRevision,
  );

  const trashRouter = Router();
  trashRouter.get(
    '/',
    requireAuth,
    requireRole('owner', 'editor', 'platform_admin'),
    controller.listTrash,
  );

  const auditRouter = Router();
  auditRouter.get(
    '/',
    requireAuth,
    requireRole('owner', 'platform_admin'),
    controller.listAuditLogs,
  );

  const restoreSiteHandler = [
    requireAuth,
    requireRole('owner', 'platform_admin'),
    controller.restoreSite,
  ] as const;

  const restorePageHandler = [
    requireAuth,
    requireRole('owner', 'editor', 'platform_admin'),
    controller.restorePage,
  ] as const;

  return {
    pageRevisionsRouter,
    trashRouter,
    auditRouter,
    restoreSiteHandler,
    restorePageHandler,
  };
}

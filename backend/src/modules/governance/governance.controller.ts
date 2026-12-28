import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middleware/error-handler.js';
import { pageIdParamSchema } from '../pages/pages.schema.js';
import { siteIdParamSchema } from '../sites/sites.schema.js';
import { listAuditLogsQuerySchema, revisionParamsSchema } from './governance.schema.js';
import type { GovernanceService } from './governance.service.js';

export class GovernanceController {
  constructor(private readonly service: GovernanceService) {}

  listRevisions = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const { id } = pageIdParamSchema.parse(req.params);
      const revisions = await this.service.listPageRevisions(req.auth.tenantId, id);
      res.status(200).json({ data: { revisions } });
    } catch (err) {
      next(err);
    }
  };

  restoreRevision = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const { id, revisionId } = revisionParamsSchema.parse(req.params);
      const restored = await this.service.restorePageRevision(
        req.auth.tenantId,
        id,
        revisionId,
        req.auth.userId,
      );
      res.status(200).json({ data: restored });
    } catch (err) {
      next(err);
    }
  };

  listTrash = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const trash = await this.service.listTrash(req.auth.tenantId);
      res.status(200).json({ data: trash });
    } catch (err) {
      next(err);
    }
  };

  restoreSite = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const { id } = siteIdParamSchema.parse(req.params);
      await this.service.restoreSite(req.auth.tenantId, id, req.auth.userId);
      res.status(200).json({ data: { success: true } });
    } catch (err) {
      next(err);
    }
  };

  restorePage = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const { id } = pageIdParamSchema.parse(req.params);
      await this.service.restorePage(req.auth.tenantId, id, req.auth.userId);
      res.status(200).json({ data: { success: true } });
    } catch (err) {
      next(err);
    }
  };

  listAuditLogs = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const query = listAuditLogsQuerySchema.parse(req.query);
      const result = await this.service.listAuditLogs(req.auth.tenantId, query);
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  };
}

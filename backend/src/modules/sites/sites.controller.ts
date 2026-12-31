import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middleware/error-handler.js';
import {
  assignSiteTenantSchema,
  createSiteSchema,
  listSitesQuerySchema,
  siteIdParamSchema,
  updateSiteSchema,
} from './sites.schema.js';
import type { SitesService } from './sites.service.js';

export class SitesController {
  constructor(private readonly service: SitesService) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const query = listSitesQuerySchema.parse(req.query);
      const result = await this.service.listSites(req.auth.tenantId, query, req.auth.role);
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  };

  getOne = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const { id } = siteIdParamSchema.parse(req.params);
      const site = await this.service.getSite(req.auth.tenantId, id, {
        actorRole: req.auth.role,
        isTenantSwitched: req.auth.isTenantSwitched,
      });
      res.status(200).json({ data: { site } });
    } catch (err) {
      next(err);
    }
  };

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const input = createSiteSchema.parse(req.body);
      const site = await this.service.createSite(req.auth.tenantId, req.auth.userId, input);
      res.status(201).json({ data: { site } });
    } catch (err) {
      next(err);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const { id } = siteIdParamSchema.parse(req.params);
      const input = updateSiteSchema.parse(req.body);
      const site = await this.service.updateSite(req.auth.tenantId, id, req.auth.userId, input);
      res.status(200).json({ data: { site } });
    } catch (err) {
      next(err);
    }
  };

  remove = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const { id } = siteIdParamSchema.parse(req.params);
      await this.service.deleteSite(req.auth.tenantId, id, req.auth.userId);
      res.status(200).json({ data: { success: true } });
    } catch (err) {
      next(err);
    }
  };

  assignToTenant = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const { id } = siteIdParamSchema.parse(req.params);
      const input = assignSiteTenantSchema.parse(req.body);
      const result = await this.service.assignSiteToTenant(
        id,
        req.auth.userId,
        req.auth.role,
        input,
      );
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  };
}

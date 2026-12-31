import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middleware/error-handler.js';
import {
  createTenantSchema,
  listTenantsQuerySchema,
  tenantIdParamSchema,
  updateTenantSchema,
} from './tenants.schema.js';
import type { TenantsService } from './tenants.service.js';

export class TenantsController {
  constructor(private readonly service: TenantsService) {}

  getMine = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) {
        throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const tenant = await this.service.getMyTenant(req.auth.tenantId);
      res.status(200).json({ data: { tenant } });
    } catch (err) {
      next(err);
    }
  };

  exportMine = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) {
        throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const payload = await this.service.exportMyTenant(req.auth.tenantId);
      res.setHeader('Content-Disposition', 'attachment; filename="tenant-export.json"');
      res.status(200).json({ data: payload });
    } catch (err) {
      next(err);
    }
  };

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const query = listTenantsQuerySchema.parse(req.query);
      const result = await this.service.listTenants(query);
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  };

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) {
        throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const input = createTenantSchema.parse(req.body);
      const created = await this.service.createTenant(req.auth.userId, input);
      res.status(201).json({ data: created });
    } catch (err) {
      next(err);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = tenantIdParamSchema.parse(req.params);
      const input = updateTenantSchema.parse(req.body);
      const tenant = await this.service.updateTenant(id, input);
      res.status(200).json({ data: { tenant } });
    } catch (err) {
      next(err);
    }
  };
}

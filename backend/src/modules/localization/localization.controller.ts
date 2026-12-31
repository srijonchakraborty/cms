import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middleware/error-handler.js';
import {
  importLocalizationSchema,
  listLocalizationQuerySchema,
  localizationIdParamSchema,
  publishLocalizationSchema,
  upsertLocalizationSchema,
} from './localization.schema.js';
import type { LocalizationService } from './localization.service.js';

export class LocalizationController {
  constructor(private readonly service: LocalizationService) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const query = listLocalizationQuerySchema.parse(req.query);
      const entries = await this.service.listEntries(req.auth.tenantId, query);
      res.status(200).json({ data: { entries } });
    } catch (err) {
      next(err);
    }
  };

  getCmsBundle = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const bundles = await this.service.getPublishedCmsBundles(req.auth.tenantId);
      res.status(200).json({ data: { bundles } });
    } catch (err) {
      next(err);
    }
  };

  upsert = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const input = upsertLocalizationSchema.parse(req.body);
      const entry = await this.service.upsertEntry(req.auth.tenantId, req.auth.userId, input);
      res.status(200).json({ data: { entry } });
    } catch (err) {
      next(err);
    }
  };

  importBatch = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const input = importLocalizationSchema.parse(req.body);
      const result = await this.service.importEntries(req.auth.tenantId, req.auth.userId, input);
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  };

  publish = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const input = publishLocalizationSchema.parse(req.body);
      const result = await this.service.publishEntries(req.auth.tenantId, req.auth.userId, input);
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  };

  remove = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const { id } = localizationIdParamSchema.parse(req.params);
      await this.service.deleteEntry(req.auth.tenantId, id, req.auth.userId);
      res.status(200).json({ data: { success: true } });
    } catch (err) {
      next(err);
    }
  };
}

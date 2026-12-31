import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middleware/error-handler.js';
import {
  categoryIdParamSchema,
  createCategorySchema,
  siteCategoriesParamSchema,
  updateCategorySchema,
} from './categories.schema.js';
import type { CategoriesService } from './categories.service.js';

export class CategoriesController {
  constructor(private readonly service: CategoriesService) {}

  listBySite = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const { siteId } = siteCategoriesParamSchema.parse(req.params);
      const categories = await this.service.listSiteCategories(req.auth.tenantId, siteId);
      res.status(200).json({ data: { categories } });
    } catch (err) {
      next(err);
    }
  };

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const { siteId } = siteCategoriesParamSchema.parse(req.params);
      const input = createCategorySchema.parse(req.body);
      const category = await this.service.createCategory(
        req.auth.tenantId,
        siteId,
        req.auth.userId,
        input,
      );
      res.status(201).json({ data: { category } });
    } catch (err) {
      next(err);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const { id } = categoryIdParamSchema.parse(req.params);
      const input = updateCategorySchema.parse(req.body);
      const category = await this.service.updateCategory(
        req.auth.tenantId,
        id,
        req.auth.userId,
        input,
      );
      res.status(200).json({ data: { category } });
    } catch (err) {
      next(err);
    }
  };

  remove = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const { id } = categoryIdParamSchema.parse(req.params);
      await this.service.deleteCategory(req.auth.tenantId, id, req.auth.userId);
      res.status(200).json({ data: { success: true } });
    } catch (err) {
      next(err);
    }
  };
}

import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middleware/error-handler.js';
import {
  createPageSchema,
  listPagesQuerySchema,
  pageIdParamSchema,
  pageTranslationParamSchema,
  schedulePageSchema,
  sitePagesParamSchema,
  updatePageSchema,
  upsertPageTranslationSchema,
} from './pages.schema.js';
import type { PagesService } from './pages.service.js';

export class PagesController {
  constructor(private readonly service: PagesService) {}

  listBySite = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const { siteId } = sitePagesParamSchema.parse(req.params);
      const query = listPagesQuerySchema.parse(req.query);
      const result = await this.service.listSitePages(req.auth.tenantId, siteId, query);
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  };

  createForSite = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const { siteId } = sitePagesParamSchema.parse(req.params);
      const input = createPageSchema.parse(req.body);
      const page = await this.service.createPage(
        req.auth.tenantId,
        siteId,
        req.auth.userId,
        input,
      );
      res.status(201).json({ data: { page } });
    } catch (err) {
      next(err);
    }
  };

  getOne = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const { id } = pageIdParamSchema.parse(req.params);
      const page = await this.service.getPage(req.auth.tenantId, id);
      res.status(200).json({ data: { page } });
    } catch (err) {
      next(err);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const { id } = pageIdParamSchema.parse(req.params);
      const input = updatePageSchema.parse(req.body);
      const page = await this.service.updatePage(req.auth.tenantId, id, req.auth.userId, input);
      res.status(200).json({ data: { page } });
    } catch (err) {
      next(err);
    }
  };

  remove = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const { id } = pageIdParamSchema.parse(req.params);
      await this.service.deletePage(req.auth.tenantId, id, req.auth.userId);
      res.status(200).json({ data: { success: true } });
    } catch (err) {
      next(err);
    }
  };

  publish = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const { id } = pageIdParamSchema.parse(req.params);
      const page = await this.service.publishPage(req.auth.tenantId, id, req.auth.userId);
      res.status(200).json({ data: { page } });
    } catch (err) {
      next(err);
    }
  };

  schedule = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const { id } = pageIdParamSchema.parse(req.params);
      const input = schedulePageSchema.parse(req.body);
      const page = await this.service.schedulePage(req.auth.tenantId, id, req.auth.userId, input);
      res.status(200).json({ data: { page } });
    } catch (err) {
      next(err);
    }
  };

  createPreviewToken = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const { id } = pageIdParamSchema.parse(req.params);
      const result = await this.service.createPreviewToken(req.auth.tenantId, id);
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  };

  previewDraft = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const { id } = pageIdParamSchema.parse(req.params);
      const page = await this.service.getPage(req.auth.tenantId, id);
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).json({ data: { page, isPreview: true } });
    } catch (err) {
      next(err);
    }
  };

  listTranslations = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const { id } = pageIdParamSchema.parse(req.params);
      const translations = await this.service.listTranslations(req.auth.tenantId, id);
      res.status(200).json({ data: { translations } });
    } catch (err) {
      next(err);
    }
  };

  upsertTranslation = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const { id, locale } = pageTranslationParamSchema.parse(req.params);
      const input = upsertPageTranslationSchema.parse(req.body);
      const translation = await this.service.upsertTranslation(
        req.auth.tenantId,
        id,
        locale,
        req.auth.userId,
        input,
      );
      res.status(200).json({ data: { translation } });
    } catch (err) {
      next(err);
    }
  };

  deleteTranslation = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const { id, locale } = pageTranslationParamSchema.parse(req.params);
      await this.service.deleteTranslation(req.auth.tenantId, id, locale, req.auth.userId);
      res.status(200).json({ data: { success: true } });
    } catch (err) {
      next(err);
    }
  };
}

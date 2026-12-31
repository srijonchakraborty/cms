import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middleware/error-handler.js';
import {
  exportLanguagesQuerySchema,
  importSiteLanguagePackSchema,
  siteLanguagesParamSchema,
} from './languages.schema.js';
import type { LanguagesService } from './languages.service.js';

export class LanguagesController {
  constructor(private readonly service: LanguagesService) {}

  exportPack = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const { siteId } = siteLanguagesParamSchema.parse(req.params);
      const { locale } = exportLanguagesQuerySchema.parse(req.query);
      const pack = await this.service.exportSiteLanguages(req.auth.tenantId, siteId, locale);
      res.status(200).json({ data: { pack } });
    } catch (err) {
      next(err);
    }
  };

  importPack = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const { siteId } = siteLanguagesParamSchema.parse(req.params);
      const pack = importSiteLanguagePackSchema.parse(req.body);
      const result = await this.service.importSiteLanguages(
        req.auth.tenantId,
        siteId,
        req.auth.userId,
        pack,
      );
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  };
}

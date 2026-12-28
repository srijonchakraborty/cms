import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middleware/error-handler.js';
import { createSiteFromTemplateSchema } from './templates.schema.js';
import type { TemplatesService } from './templates.service.js';

export class TemplatesController {
  constructor(private readonly service: TemplatesService) {}

  list = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const templates = await this.service.listTemplates();
      res.status(200).json({ data: { templates } });
    } catch (err) {
      next(err);
    }
  };

  createSiteFromTemplate = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const input = createSiteFromTemplateSchema.parse(req.body);
      const created = await this.service.createSiteFromTemplate(
        req.auth.tenantId,
        req.auth.userId,
        input,
      );
      res.status(201).json({ data: created });
    } catch (err) {
      next(err);
    }
  };
}

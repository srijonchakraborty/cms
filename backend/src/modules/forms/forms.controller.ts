import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middleware/error-handler.js';
import {
  listSubmissionsQuerySchema,
  publicFormSubmitParamsSchema,
  siteSubmissionsParamsSchema,
  submitFormBodySchema,
} from './forms.schema.js';
import type { FormsService } from './forms.service.js';

export class FormsController {
  constructor(private readonly service: FormsService) {}

  submitPublic = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { slug, formKey } = publicFormSubmitParamsSchema.parse(req.params);
      const input = submitFormBodySchema.parse(req.body);
      const clientIp = req.ip ?? 'unknown';
      const result = await this.service.submitPublicForm(slug, formKey, clientIp, input);
      res.status(201).json({ data: result });
    } catch (err) {
      next(err);
    }
  };

  listForSite = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const { siteId } = siteSubmissionsParamsSchema.parse(req.params);
      const query = listSubmissionsQuerySchema.parse(req.query);
      const result = await this.service.listSiteSubmissions(req.auth.tenantId, siteId, query);
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  };
}

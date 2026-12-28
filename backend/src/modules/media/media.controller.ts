import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middleware/error-handler.js';
import {
  listMediaQuerySchema,
  mediaIdParamSchema,
  mediaSiteParamSchema,
  updateMediaSchema,
  uploadMediaBodySchema,
} from './media.schema.js';
import type { MediaService } from './media.service.js';

export class MediaController {
  constructor(private readonly service: MediaService) {}

  listBySite = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const { siteId } = mediaSiteParamSchema.parse(req.params);
      const query = listMediaQuerySchema.parse(req.query);
      const result = await this.service.listSiteMedia(req.auth.tenantId, siteId, query);
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  };

  uploadForSite = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const { siteId } = mediaSiteParamSchema.parse(req.params);
      const body = uploadMediaBodySchema.parse(req.body ?? {});
      const media = await this.service.uploadMedia(
        req.auth.tenantId,
        siteId,
        req.auth.userId,
        req.file?.buffer,
        body,
      );
      res.status(201).json({ data: { media } });
    } catch (err) {
      next(err);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const { id } = mediaIdParamSchema.parse(req.params);
      const input = updateMediaSchema.parse(req.body);
      const media = await this.service.updateMedia(req.auth.tenantId, id, req.auth.userId, input);
      res.status(200).json({ data: { media } });
    } catch (err) {
      next(err);
    }
  };

  remove = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const { id } = mediaIdParamSchema.parse(req.params);
      await this.service.deleteMedia(req.auth.tenantId, id, req.auth.userId);
      res.status(200).json({ data: { success: true } });
    } catch (err) {
      next(err);
    }
  };
}

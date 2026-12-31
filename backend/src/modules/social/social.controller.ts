import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middleware/error-handler.js';
import {
  facebookPreviewSchema,
  publishFacebookPostSchema,
  socialSiteIdParamSchema,
} from './social.schema.js';
import type { SocialService } from './social.service.js';

export class SocialController {
  constructor(private readonly service: SocialService) {}

  previewFacebookPost = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const { siteId } = socialSiteIdParamSchema.parse(req.params);
      const input = facebookPreviewSchema.parse(req.body);
      const preview = await this.service.previewFacebookPost(req.auth.tenantId, siteId, input);
      res.status(200).json({ data: { preview } });
    } catch (err) {
      next(err);
    }
  };

  publishFacebookPost = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const { siteId } = socialSiteIdParamSchema.parse(req.params);
      const input = publishFacebookPostSchema.parse(req.body);
      const result = await this.service.publishFacebookPostToPage(
        req.auth.tenantId,
        siteId,
        req.auth.userId,
        input,
      );
      res.status(201).json({ data: result });
    } catch (err) {
      next(err);
    }
  };
}

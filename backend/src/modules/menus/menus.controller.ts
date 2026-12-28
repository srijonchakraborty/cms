import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middleware/error-handler.js';
import { siteMenusParamSchema, upsertMenuSchema } from './menus.schema.js';
import type { MenusService } from './menus.service.js';

export class MenusController {
  constructor(private readonly service: MenusService) {}

  listBySite = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const { siteId } = siteMenusParamSchema.parse(req.params);
      const menus = await this.service.listSiteMenus(req.auth.tenantId, siteId);
      res.status(200).json({ data: { menus } });
    } catch (err) {
      next(err);
    }
  };

  upsertForSite = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      const { siteId } = siteMenusParamSchema.parse(req.params);
      const input = upsertMenuSchema.parse(req.body);
      const menu = await this.service.upsertSiteMenu(
        req.auth.tenantId,
        siteId,
        req.auth.userId,
        input,
      );
      res.status(200).json({ data: { menu } });
    } catch (err) {
      next(err);
    }
  };
}

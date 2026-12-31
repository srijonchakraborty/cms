import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middleware/error-handler.js';
import {
  createFcShopSchema,
  updateFcShopSchema,
  updateSteadfastSettingsSchema,
  upsertTeamMemberSchema,
} from './fcommerce.schema.js';
import type { FcommerceService } from './fcommerce.service.js';

/** Thin Express HTTP controller for F-Commerce shop settings and team endpoints. */
export class FcommerceController {
  constructor(private readonly service: FcommerceService) {}

  createShop = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) {
        next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'));
        return;
      }
      const input = createFcShopSchema.parse(req.body);
      const data = await this.service.createShop(req.auth.tenantId, req.auth.userId, input);
      res.status(201).json({ data });
    } catch (err) {
      next(err);
    }
  };

  getMyShop = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth || !req.fcShop) {
        next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop not found'));
        return;
      }
      const data = await this.service.getMyShopOverview(req.auth.tenantId, req.fcShop);
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  };

  updateMyShop = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth || !req.fcShop) {
        next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop not found'));
        return;
      }
      const input = updateFcShopSchema.parse(req.body);
      const shop = await this.service.updateShop(
        req.auth.tenantId,
        req.fcShop.shop.id,
        req.auth.userId,
        input,
      );
      res.status(200).json({ data: shop });
    } catch (err) {
      next(err);
    }
  };

  updateSteadfastSettings = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      if (!req.auth || !req.fcShop) {
        next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop not found'));
        return;
      }
      const input = updateSteadfastSettingsSchema.parse(req.body);
      const courier = await this.service.saveSteadfastCredentials(
        req.auth.tenantId,
        req.fcShop.shop.id,
        req.auth.userId,
        input,
      );
      res.status(200).json({ data: courier });
    } catch (err) {
      next(err);
    }
  };

  generateWebhookToken = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      if (!req.auth || !req.fcShop) {
        next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop not found'));
        return;
      }
      const data = await this.service.generateWebhookToken(
        req.auth.tenantId,
        req.fcShop.shop.id,
        req.auth.userId,
      );
      res.status(201).json({ data });
    } catch (err) {
      next(err);
    }
  };

  listTeamMembers = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth || !req.fcShop) {
        next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop not found'));
        return;
      }
      const members = await this.service.listTeamMembers(req.auth.tenantId, req.fcShop.shop.id);
      res.status(200).json({ data: members });
    } catch (err) {
      next(err);
    }
  };

  upsertTeamMember = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth || !req.fcShop) {
        next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop not found'));
        return;
      }
      const input = upsertTeamMemberSchema.parse(req.body);
      const member = await this.service.upsertTeamMember(
        req.auth.tenantId,
        req.fcShop.shop,
        req.auth.userId,
        input,
      );
      res.status(200).json({ data: member });
    } catch (err) {
      next(err);
    }
  };
}

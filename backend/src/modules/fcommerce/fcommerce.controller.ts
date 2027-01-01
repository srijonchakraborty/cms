import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { AppError } from '../../middleware/error-handler.js';
import {
  bookOrderSchema,
  createFcOrderSchema,
  createFcShopSchema,
  parseOrderSchema,
  publicParcelTrackQuerySchema,
  reviewSubscriptionSchema,
  subscriptionRequestSchema,
  updateFcShopSchema,
  updateOrderAdvanceSchema,
  updateSteadfastSettingsSchema,
  upsertTeamMemberSchema,
} from './fcommerce.schema.js';
import { riskCheckPostSchema } from './fc-omnichannel.schema.js';

const uuidParamSchema = z.string().trim().uuid('Invalid order identifier');
const shopUuidParamSchema = z.string().trim().uuid('Invalid shop identifier');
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
      const data = await this.service.createShop(
        req.auth.tenantId,
        req.auth.userId,
        input,
        req.auth.role,
      );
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

  parseOrder = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.fcShop) {
        next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop not found'));
        return;
      }
      const { rawText } = parseOrderSchema.parse(req.body);
      const parsed = await this.service.parseChatOrder(req.fcShop.shop, rawText);
      res.status(200).json({ data: parsed });
    } catch (err) {
      next(err);
    }
  };

  listWebsiteOrders = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth || !req.fcShop) {
        next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop not found'));
        return;
      }
      const items = await this.service.listWebsiteOrders(req.auth.tenantId, req.fcShop.shop);
      res.status(200).json({ data: items });
    } catch (err) {
      next(err);
    }
  };

  createOrder = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth || !req.fcShop) {
        next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop not found'));
        return;
      }
      const input = createFcOrderSchema.parse(req.body);
      const result = await this.service.createOrder(
        req.auth.tenantId,
        req.fcShop.shop,
        req.auth.userId,
        input,
      );
      res.status(201).json({ data: result });
    } catch (err) {
      next(err);
    }
  };

  listOrders = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth || !req.fcShop) {
        next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop not found'));
        return;
      }
      const status = typeof req.query['status'] === 'string' ? req.query['status'] : undefined;
      const q = typeof req.query['q'] === 'string' ? req.query['q'] : undefined;
      const orders = await this.service.listOrders(req.auth.tenantId, req.fcShop.shop.id, {
        status,
        q,
      });
      res.status(200).json({ data: orders });
    } catch (err) {
      next(err);
    }
  };

  getOrder = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth || !req.fcShop) {
        next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop not found'));
        return;
      }
      const orderId = uuidParamSchema.parse(req.params['id']);
      const order = await this.service.getOrder(req.auth.tenantId, req.fcShop.shop.id, orderId);
      res.status(200).json({ data: order });
    } catch (err) {
      next(err);
    }
  };

  updateOrderAdvance = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth || !req.fcShop) {
        next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop not found'));
        return;
      }
      const orderId = uuidParamSchema.parse(req.params['id']);
      const input = updateOrderAdvanceSchema.parse(req.body);
      const order = await this.service.updateOrderAdvance(
        req.auth.tenantId,
        req.fcShop.shop.id,
        orderId,
        req.auth.userId,
        input,
      );
      res.status(200).json({ data: order });
    } catch (err) {
      next(err);
    }
  };

  evaluateRisk = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth || !req.fcShop) {
        next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop not found'));
        return;
      }
      const rawPhone = typeof req.params['phone'] === 'string' ? req.params['phone'] : '';
      const result = await this.service.evaluatePhoneRisk(
        req.auth.tenantId,
        req.fcShop.shop.id,
        rawPhone,
      );
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  };

  evaluateRiskPost = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth || !req.fcShop) {
        next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop not found'));
        return;
      }
      const input = riskCheckPostSchema.parse(req.body);
      const result = await this.service.evaluatePhoneRisk(
        req.auth.tenantId,
        req.fcShop.shop.id,
        input.phone,
      );
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  };

  bookOrder = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth || !req.fcShop) {
        next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop not found'));
        return;
      }
      const orderId = uuidParamSchema.parse(req.params['id']);
      const input = bookOrderSchema.parse(req.body ?? {});
      const result = await this.service.bookOrderToSteadfast(
        req.auth.tenantId,
        req.fcShop,
        orderId,
        req.auth.userId,
        input,
      );
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  };

  syncOrderStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth || !req.fcShop) {
        next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop not found'));
        return;
      }
      const orderId = uuidParamSchema.parse(req.params['id']);
      const order = await this.service.syncOrderStatusFromSteadfast(
        req.auth.tenantId,
        req.fcShop.shop.id,
        orderId,
      );
      res.status(200).json({ data: order });
    } catch (err) {
      next(err);
    }
  };

  handleSteadfastWebhook = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const shopId = shopUuidParamSchema.parse(req.params['shopId']);
      const body =
        req.body && typeof req.body === 'object' && !Array.isArray(req.body)
          ? (req.body as Record<string, unknown>)
          : {};
      const result = await this.service.processSteadfastWebhook({
        shopId,
        authorizationHeader: req.get('authorization'),
        payload: body,
      });
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  };

  getFinanceSummary = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth || !req.fcShop) {
        next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop not found'));
        return;
      }
      const data = await this.service.getFinanceSummary(req.auth.tenantId, req.fcShop.shop.id);
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  };

  listPayouts = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth || !req.fcShop) {
        next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop not found'));
        return;
      }
      const data = await this.service.listPayouts(req.auth.tenantId, req.fcShop.shop.id);
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  };

  syncPayouts = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth || !req.fcShop) {
        next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop not found'));
        return;
      }
      const data = await this.service.syncPayoutsFromSteadfast(
        req.auth.tenantId,
        req.fcShop.shop.id,
      );
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  };

  exportLedgerCsv = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth || !req.fcShop) {
        next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop not found'));
        return;
      }
      const csv = await this.service.exportLedgerCsv(req.auth.tenantId, req.fcShop.shop.id);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="fcommerce-ledger.csv"');
      res.status(200).send(csv);
    } catch (err) {
      next(err);
    }
  };

  getTeamStats = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth || !req.fcShop) {
        next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop not found'));
        return;
      }
      const data = await this.service.getTeamStats(req.auth.tenantId, req.fcShop.shop.id);
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  };

  requestSubscription = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      if (!req.auth || !req.fcShop) {
        next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop not found'));
        return;
      }
      const input = subscriptionRequestSchema.parse(req.body);
      const data = await this.service.requestSubscription(
        req.auth.tenantId,
        req.fcShop.shop.id,
        req.auth.userId,
        input,
      );
      res.status(201).json({ data });
    } catch (err) {
      next(err);
    }
  };

  listMySubscriptions = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      if (!req.auth || !req.fcShop) {
        next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop not found'));
        return;
      }
      const data = await this.service.listShopSubscriptions(
        req.auth.tenantId,
        req.fcShop.shop.id,
      );
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  };

  listAllSubscriptionsAdmin = async (
    _req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const data = await this.service.listAllSubscriptionsForAdmin();
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  };

  reviewSubscription = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) {
        next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'));
        return;
      }
      const subId = uuidParamSchema.parse(req.params['id']);
      const input = reviewSubscriptionSchema.parse(req.body);
      const data = await this.service.reviewSubscription(subId, req.auth.userId, input);
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  };

  trackPublicParcel = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const query = publicParcelTrackQuerySchema.parse(req.query);
      const data = await this.service.trackParcelPublic(query);
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  };
}

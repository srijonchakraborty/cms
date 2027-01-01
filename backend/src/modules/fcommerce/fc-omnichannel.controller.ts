import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { AppError } from '../../middleware/error-handler.js';
import {
  connectManualChannelSchema,
  createProductSchema,
  createQuickReplySchema,
  listConversationsQuerySchema,
  metaOauthCallbackSchema,
  replyInboxSchema,
  runAiExtractSchema,
  updateConversationStatusSchema,
  updateProductSchema,
} from './fc-omnichannel.schema.js';
import type { FcOmnichannelService } from './fc-omnichannel.service.js';

const uuidParamSchema = z.string().trim().uuid('Invalid identifier');

interface RawBodyRequest extends Request {
  rawBody?: Buffer;
}

/** Express controller for Meta channels, fast-ack webhooks, unified inbox, AI extractions & catalog. */
export class FcOmnichannelController {
  constructor(private readonly service: FcOmnichannelService) {}

  // --- Stage 1: Channels ---

  getMetaOauthUrl = (req: Request, res: Response, next: NextFunction): void => {
    try {
      if (!req.auth || !req.fcShop) {
        next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop not found'));
        return;
      }
      const data = this.service.getMetaOauthUrl(req.auth.tenantId, req.fcShop.shop.id);
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  };

  handleMetaOauthCallback = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      if (!req.auth || !req.fcShop) {
        next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop not found'));
        return;
      }
      const input = metaOauthCallbackSchema.parse(req.body);
      const data = await this.service.handleMetaOauthCallback(
        req.auth.tenantId,
        req.fcShop.shop.id,
        req.auth.userId,
        input,
      );
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  };

  connectManualChannel = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      if (!req.auth || !req.fcShop) {
        next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop not found'));
        return;
      }
      const input = connectManualChannelSchema.parse(req.body);
      const data = await this.service.connectManualChannel(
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

  listChannels = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth || !req.fcShop) {
        next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop not found'));
        return;
      }
      const data = await this.service.listChannels(req.auth.tenantId, req.fcShop.shop.id);
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  };

  checkChannelHealth = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      if (!req.auth || !req.fcShop) {
        next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop not found'));
        return;
      }
      const channelId = uuidParamSchema.parse(req.params['id']);
      const data = await this.service.checkChannelHealth(
        req.auth.tenantId,
        req.fcShop.shop.id,
        channelId,
      );
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  };

  syncChannelMessages = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      if (!req.auth || !req.fcShop) {
        next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop not found'));
        return;
      }
      const channelId = uuidParamSchema.parse(req.params['id']);
      const data = await this.service.syncChannelConversations(
        req.auth.tenantId,
        req.fcShop.shop,
        channelId,
        req.auth.userId,
        req.fcShop.fcRole,
      );
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  };

  syncInboxAllChannels = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      if (!req.auth || !req.fcShop) {
        next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop not found'));
        return;
      }
      const data = await this.service.syncAllChannelConversations(
        req.auth.tenantId,
        req.fcShop.shop,
        req.auth.userId,
        req.fcShop.fcRole,
      );
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  };

  // --- Stage 2: Meta Webhooks ---

  getMetaWebhookInfo = (_req: Request, res: Response, next: NextFunction): void => {
    try {
      const data = this.service.getMetaWebhookInfo();
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  };

  handleMetaDataDeletion = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const body =
        req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const signedRequest =
        typeof body['signed_request'] === 'string' ? body['signed_request'] : undefined;
      const result = await this.service.handleMetaDataDeletion(signedRequest);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  };

  verifyMetaWebhook = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const challenge = this.service.verifyMetaWebhookChallenge(
        req.query as Record<string, unknown>,
      );
      res.status(200).type('text/plain').send(challenge);
    } catch (err) {
      next(err);
    }
  };

  handleMetaWebhook = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const rawReq = req as RawBodyRequest;
      const payload =
        req.body && typeof req.body === 'object' && !Array.isArray(req.body)
          ? (req.body as Record<string, unknown>)
          : {};
      const data = await this.service.ingestMetaWebhook({
        rawBody: rawReq.rawBody,
        signatureHeader: req.get('x-hub-signature-256'),
        payload,
      });
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  };

  // --- Stage 2: Inbox ---

  listConversations = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth || !req.fcShop) {
        next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop not found'));
        return;
      }
      const query = listConversationsQuerySchema.parse(req.query);
      const data = await this.service.listConversations(
        req.auth.tenantId,
        req.fcShop.shop.id,
        query,
      );
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  };

  getConversationDetail = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      if (!req.auth || !req.fcShop) {
        next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop not found'));
        return;
      }
      const conversationId = uuidParamSchema.parse(req.params['id']);
      const data = await this.service.getConversationDetail(
        req.auth.tenantId,
        req.fcShop.shop.id,
        conversationId,
      );
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  };

  replyConversation = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth || !req.fcShop) {
        next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop not found'));
        return;
      }
      const conversationId = uuidParamSchema.parse(req.params['id']);
      const input = replyInboxSchema.parse(req.body);
      const data = await this.service.replyToConversation(
        req.auth.tenantId,
        req.fcShop.shop.id,
        conversationId,
        req.auth.userId,
        input,
      );
      res.status(201).json({ data });
    } catch (err) {
      next(err);
    }
  };

  updateConversationStatus = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      if (!req.auth || !req.fcShop) {
        next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop not found'));
        return;
      }
      const conversationId = uuidParamSchema.parse(req.params['id']);
      const input = updateConversationStatusSchema.parse(req.body);
      const data = await this.service.updateConversationStatus(
        req.auth.tenantId,
        req.fcShop.shop.id,
        conversationId,
        input,
      );
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  };

  // --- Stage 3: AI Extractions ---

  runAiExtract = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth || !req.fcShop) {
        next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop not found'));
        return;
      }
      const input = runAiExtractSchema.parse(req.body);
      const data = await this.service.runAiExtraction(
        req.auth.tenantId,
        req.fcShop.shop,
        req.auth.userId,
        req.fcShop.fcRole,
        input,
      );
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  };

  listExtractionsByConversation = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      if (!req.auth || !req.fcShop) {
        next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop not found'));
        return;
      }
      const conversationId = uuidParamSchema.parse(req.params['conversationId']);
      const data = await this.service.listExtractionsByConversation(
        req.auth.tenantId,
        req.fcShop.shop.id,
        conversationId,
      );
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  };

  // --- Quick Replies & Catalog Products ---

  listQuickReplies = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth || !req.fcShop) {
        next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop not found'));
        return;
      }
      const data = await this.service.listQuickReplies(req.auth.tenantId, req.fcShop.shop.id);
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  };

  upsertQuickReply = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth || !req.fcShop) {
        next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop not found'));
        return;
      }
      const input = createQuickReplySchema.parse(req.body);
      const data = await this.service.upsertQuickReply(
        req.auth.tenantId,
        req.fcShop.shop.id,
        input,
      );
      res.status(201).json({ data });
    } catch (err) {
      next(err);
    }
  };

  deleteQuickReply = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth || !req.fcShop) {
        next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop not found'));
        return;
      }
      const id = uuidParamSchema.parse(req.params['id']);
      await this.service.deleteQuickReply(req.auth.tenantId, req.fcShop.shop.id, id);
      res.status(200).json({ data: { deleted: true } });
    } catch (err) {
      next(err);
    }
  };

  listProducts = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth || !req.fcShop) {
        next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop not found'));
        return;
      }
      const data = await this.service.listProducts(req.auth.tenantId, req.fcShop.shop.id);
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  };

  createProduct = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth || !req.fcShop) {
        next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop not found'));
        return;
      }
      const input = createProductSchema.parse(req.body);
      const data = await this.service.createProduct(
        req.auth.tenantId,
        req.fcShop.shop.id,
        input,
      );
      res.status(201).json({ data });
    } catch (err) {
      next(err);
    }
  };

  updateProduct = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth || !req.fcShop) {
        next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop not found'));
        return;
      }
      const id = uuidParamSchema.parse(req.params['id']);
      const input = updateProductSchema.parse(req.body);
      const data = await this.service.updateProduct(
        req.auth.tenantId,
        req.fcShop.shop.id,
        id,
        input,
      );
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  };

  deleteProduct = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth || !req.fcShop) {
        next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop not found'));
        return;
      }
      const id = uuidParamSchema.parse(req.params['id']);
      await this.service.deleteProduct(req.auth.tenantId, req.fcShop.shop.id, id);
      res.status(200).json({ data: { deleted: true } });
    } catch (err) {
      next(err);
    }
  };
}

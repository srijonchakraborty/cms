import crypto from 'node:crypto';
import type { Env } from '../../config/env.js';
import type { FcChannelPlatform, FcConversationStatus } from '../../db/types.js';
import { AppError } from '../../middleware/error-handler.js';
import { logger } from '../../utils/logger.js';
import { AiOrderParserService, type FetchLike, type ParsedOrderSuggestion } from './ai-parser.service.js';
import { decryptSecret, encryptSecret, resolveFcVaultKey } from './crypto.service.js';
import type { FcEffectiveRole } from './fc-shop-context.js';
import type {
  FcAiExtractionRecord,
  FcChannelConnectionRecord,
  FcConversationRecord,
  FcMessageRecord,
  FcOmnichannelRepository,
  FcProductRecord,
  FcQuickReplyRecord,
} from './fc-omnichannel.repository.js';
import type {
  ConnectManualChannelInput,
  CreateProductInput,
  CreateQuickReplyInput,
  MetaOauthCallbackInput,
  ReplyInboxInput,
  RunAiExtractInput,
  UpdateConversationStatusInput,
  UpdateProductInput,
} from './fc-omnichannel.schema.js';
import type { FcOrderRecord, FcShopRecord, FcommerceRepository } from './fcommerce.repository.js';
import type { FcommerceService } from './fcommerce.service.js';
import {
  MetaGraphClient,
  parseAndVerifyMetaSignedRequest,
  verifyMetaSignature,
  type MetaFetchLike,
} from './meta.client.js';
import type { RiskEvaluationResult } from './risk-engine.service.js';
import { RiskEngineService } from './risk-engine.service.js';
import { SteadfastClient, type CourierFetchLike } from './steadfast.client.js';

export interface MetaWebhookInfoView {
  webhookPath: string;
  dataDeletionPath: string;
  hasAppId: boolean;
  hasAppSecret: boolean;
  hasVerifyToken: boolean;
  signatureHeader: string;
  subscribedFields: string[];
}

export interface FcChannelView {
  id: string;
  tenantId: string;
  shopId: string;
  platform: FcChannelPlatform;
  pageId: string;
  pageName: string;
  igAccountId: string | null;
  igUsername: string | null;
  webhookSubscribed: boolean;
  tokenStatus: string;
  lastWebhookAt: Date | null;
  lastError: string | null;
  connectedAt: Date;
  updatedAt: Date;
}

export interface AiExtractionWithRiskResponse {
  extraction: FcAiExtractionRecord;
  suggestion: ParsedOrderSuggestion;
  risk: RiskEvaluationResult | null;
  autoOrder: FcOrderRecord | null;
}

function toChannelView(row: FcChannelConnectionRecord): FcChannelView {
  return {
    id: row.id,
    tenantId: row.tenantId,
    shopId: row.shopId,
    platform: row.platform,
    pageId: row.pageId,
    pageName: row.pageName,
    igAccountId: row.igAccountId,
    igUsername: row.igUsername,
    webhookSubscribed: row.webhookSubscribed,
    tokenStatus: row.tokenStatus,
    lastWebhookAt: row.lastWebhookAt,
    lastError: row.lastError,
    connectedAt: row.connectedAt,
    updatedAt: row.updatedAt,
  };
}

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_QUEUE_RETRIES = 5;

/** Coordinates Stage 1–5 Meta Messenger/IG omnichannel intake, AI extraction, inbox, and auto-green booking. */
export class FcOmnichannelService {
  private readonly metaClient: MetaGraphClient;
  private readonly aiParser: AiOrderParserService;
  private readonly riskEngine: RiskEngineService;
  private onEventsQueued?: () => void;

  constructor(
    private readonly omniRepo: FcOmnichannelRepository,
    private readonly fcRepo: FcommerceRepository,
    private readonly fcommerceService: FcommerceService,
    private readonly env: Pick<
      Env,
      | 'NODE_ENV'
      | 'JWT_SECRET'
      | 'FRONTEND_URL'
      | 'FC_KEYS_ENCRYPTION_KEY'
      | 'GEMINI_API_KEY'
      | 'OPENAI_API_KEY'
      | 'META_APP_ID'
      | 'META_APP_SECRET'
      | 'META_WEBHOOK_VERIFY_TOKEN'
      | 'META_GRAPH_API_VERSION'
      | 'META_OAUTH_REDIRECT_URI'
    >,
    metaFetchImpl?: MetaFetchLike,
    aiFetchImpl?: FetchLike,
    steadfastFetchImpl?: CourierFetchLike,
  ) {
    this.metaClient = new MetaGraphClient(metaFetchImpl, env.META_GRAPH_API_VERSION ?? 'v21.0');
    this.aiParser = new AiOrderParserService(env, aiFetchImpl);
    this.riskEngine = new RiskEngineService(fcRepo, new SteadfastClient(steadfastFetchImpl), env);
  }

  setOnEventsQueued(handler: () => void): void {
    this.onEventsQueued = handler;
  }

  // --- Stage 1: Channel Configuration ---

  getMetaOauthUrl(tenantId: string, shopId: string): { url: string; state: string } {
    if (!this.env.META_APP_ID) {
      throw new AppError(400, 'META_NOT_CONFIGURED', 'META_APP_ID is not configured on the server');
    }
    const redirectUri =
      this.env.META_OAUTH_REDIRECT_URI ?? `${this.env.FRONTEND_URL.replace(/\/+$/, '')}/admin/fc/channels`;
    const nonce = crypto.randomBytes(12).toString('hex');
    const rawState = `${tenantId}:${shopId}:${nonce}`;
    const sig = crypto
      .createHmac('sha256', this.env.JWT_SECRET)
      .update(rawState)
      .digest('hex')
      .slice(0, 16);
    const state = `${rawState}:${sig}`;
    const url = this.metaClient.buildOAuthUrl({
      appId: this.env.META_APP_ID,
      redirectUri,
      state,
    });
    return { url, state };
  }

  async handleMetaOauthCallback(
    tenantId: string,
    shopId: string,
    actorUserId: string,
    input: MetaOauthCallbackInput,
  ): Promise<FcChannelView[]> {
    if (!this.env.META_APP_ID || !this.env.META_APP_SECRET) {
      throw new AppError(
        400,
        'META_NOT_CONFIGURED',
        'META_APP_ID and META_APP_SECRET must be configured for Meta OAuth',
      );
    }
    const redirectUri =
      this.env.META_OAUTH_REDIRECT_URI ?? `${this.env.FRONTEND_URL.replace(/\/+$/, '')}/admin/fc/channels`;

    const pages = await this.metaClient.exchangeCodeForPages({
      appId: this.env.META_APP_ID,
      appSecret: this.env.META_APP_SECRET,
      redirectUri,
      code: input.code,
    });

    const filtered = input.pageId ? pages.filter((p) => p.pageId === input.pageId) : pages;
    if (filtered.length === 0) {
      throw new AppError(404, 'META_PAGE_NOT_FOUND', 'No matching Facebook Pages found for OAuth user');
    }

    const masterKey = resolveFcVaultKey(this.env);
    const savedViews: FcChannelView[] = [];

    for (const page of filtered) {
      let subscribed = false;
      let lastError: string | null = null;
      if (input.subscribeWebhook) {
        try {
          subscribed = await this.metaClient.subscribePageWebhook(page.pageId, page.pageToken);
        } catch (err) {
          lastError = err instanceof Error ? err.message : 'Webhook subscription failed';
        }
      }

      const saved = await this.omniRepo.upsertChannel({
        tenantId,
        shopId,
        actorUserId,
        platform: 'messenger',
        pageId: page.pageId,
        pageName: page.pageName,
        igAccountId: page.igAccountId,
        igUsername: page.igUsername,
        pageTokenEnc: encryptSecret(page.pageToken, masterKey),
        webhookSubscribed: subscribed,
        tokenStatus: 'active',
        lastError,
      });
      savedViews.push(toChannelView(saved));
    }

    return savedViews;
  }

  async connectManualChannel(
    tenantId: string,
    shopId: string,
    actorUserId: string,
    input: ConnectManualChannelInput,
  ): Promise<FcChannelView> {
    let pageId = input.pageId;
    let pageName = input.pageName ?? 'Connected Page';
    let igAccountId = input.igAccountId ?? null;
    let igUsername = input.igUsername ?? null;

    if (input.verifyWithMeta) {
      const info = await this.metaClient.inspectPageToken({
        pageToken: input.pageToken,
        pageId: input.pageId,
      });
      pageId = info.pageId;
      pageName = info.pageName;
      igAccountId = info.igAccountId ?? igAccountId;
      igUsername = info.igUsername ?? igUsername;
    }

    let subscribed = false;
    let lastError: string | null = null;
    if (input.subscribeWebhook && input.verifyWithMeta) {
      try {
        subscribed = await this.metaClient.subscribePageWebhook(pageId, input.pageToken);
      } catch (err) {
        lastError = err instanceof Error ? err.message : 'Webhook subscription failed';
      }
    }

    const masterKey = resolveFcVaultKey(this.env);
    const saved = await this.omniRepo.upsertChannel({
      tenantId,
      shopId,
      actorUserId,
      platform: input.platform,
      pageId,
      pageName,
      igAccountId,
      igUsername,
      pageTokenEnc: encryptSecret(input.pageToken, masterKey),
      webhookSubscribed: subscribed,
      tokenStatus: 'active',
      lastError,
    });

    return toChannelView(saved);
  }

  async listChannels(tenantId: string, shopId: string): Promise<FcChannelView[]> {
    const rows = await this.omniRepo.listChannels(tenantId, shopId);
    return rows.map(toChannelView);
  }

  async checkChannelHealth(
    tenantId: string,
    shopId: string,
    channelId: string,
  ): Promise<FcChannelView> {
    const channel = await this.omniRepo.findChannelById(tenantId, shopId, channelId);
    if (!channel) {
      throw new AppError(404, 'CHANNEL_NOT_FOUND', 'Channel connection not found');
    }

    const masterKey = resolveFcVaultKey(this.env);
    const pageToken = decryptSecret(channel.pageTokenEnc, masterKey);

    try {
      await this.metaClient.inspectPageToken({ pageToken, pageId: channel.pageId });
      const updated = await this.omniRepo.updateChannelHealth({
        tenantId,
        shopId,
        channelId,
        tokenStatus: 'active',
        lastError: null,
      });
      return toChannelView(updated ?? channel);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Meta token verification failed';
      const updated = await this.omniRepo.updateChannelHealth({
        tenantId,
        shopId,
        channelId,
        tokenStatus: 'expired',
        lastError: msg,
      });
      return toChannelView(updated ?? channel);
    }
  }

  // --- Stage 2: Meta Webhook Verification, Fast-Ack Ingestion & Queue Processing ---

  getMetaWebhookInfo(): MetaWebhookInfoView {
    return {
      webhookPath: '/api/v1/fc/webhooks/meta',
      dataDeletionPath: '/api/v1/fc/webhooks/meta/data-deletion',
      hasAppId: Boolean(this.env.META_APP_ID),
      hasAppSecret: Boolean(this.env.META_APP_SECRET),
      hasVerifyToken: Boolean(this.env.META_WEBHOOK_VERIFY_TOKEN),
      signatureHeader: 'X-Hub-Signature-256',
      subscribedFields: ['messages', 'messaging_postbacks', 'message_reads'],
    };
  }

  async handleMetaDataDeletion(signedRequest: string | undefined): Promise<{
    url: string;
    confirmation_code: string;
  }> {
    const payload = parseAndVerifyMetaSignedRequest(signedRequest, this.env.META_APP_SECRET);
    if (!payload) {
      throw new AppError(401, 'META_SIGNED_REQUEST_INVALID', 'Invalid Meta signed_request');
    }

    const userId = payload['user_id'] ? String(payload['user_id']) : '';
    if (userId && this.omniRepo.anonymizeSenderData) {
      await this.omniRepo.anonymizeSenderData(userId);
    }

    const confirmationCode = `del_${crypto.randomBytes(8).toString('hex')}`;
    const baseFrontend = this.env.FRONTEND_URL.replace(/\/+$/, '');
    return {
      url: `${baseFrontend}/fc/track?deletion=${confirmationCode}`,
      confirmation_code: confirmationCode,
    };
  }

  verifyMetaWebhookChallenge(query: Record<string, unknown>): string {
    const mode = typeof query['hub.mode'] === 'string' ? query['hub.mode'] : '';
    const token = typeof query['hub.verify_token'] === 'string' ? query['hub.verify_token'] : '';
    const challenge = typeof query['hub.challenge'] === 'string' ? query['hub.challenge'] : '';

    if (mode !== 'subscribe' || !this.env.META_WEBHOOK_VERIFY_TOKEN || !challenge) {
      throw new AppError(403, 'META_VERIFY_FAILED', 'Invalid Meta webhook verification parameters');
    }

    const a = Buffer.from(token, 'utf8');
    const b = Buffer.from(this.env.META_WEBHOOK_VERIFY_TOKEN, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      throw new AppError(403, 'META_VERIFY_FAILED', 'Meta verify token mismatch');
    }

    return challenge;
  }

  async ingestMetaWebhook(params: {
    rawBody: Buffer | undefined;
    signatureHeader: string | undefined;
    payload: Record<string, unknown>;
  }): Promise<{ ok: true; queuedCount: number; duplicateCount: number }> {
    if (!verifyMetaSignature(params.rawBody, params.signatureHeader, this.env.META_APP_SECRET)) {
      throw new AppError(401, 'META_SIGNATURE_INVALID', 'Invalid Meta webhook HMAC signature');
    }

    const parsedEvents = this.metaClient.parseWebhookEvents(params.payload);
    let queuedCount = 0;
    let duplicateCount = 0;

    for (const evt of parsedEvents) {
      const channel = await this.omniRepo.findChannelByPageIdForWebhook(evt.pageId);
      if (!channel) {
        logger.warn({ pageId: evt.pageId }, 'Received Meta webhook for unconnected page');
        continue;
      }

      const dedupeKey = `meta:${evt.pageId}:${evt.metaMid}`;
      const res = await this.omniRepo.enqueueInboundEvent({
        tenantId: channel.tenantId,
        shopId: channel.shopId,
        source: 'meta',
        dedupeKey,
        payload: {
          channelId: channel.id,
          ...evt,
        },
      });
      if (res.duplicate) {
        duplicateCount += 1;
      } else if (res.enqueued) {
        queuedCount += 1;
      }
    }

    if (queuedCount > 0 && this.onEventsQueued) {
      queueMicrotask(() => {
        this.onEventsQueued?.();
      });
    }

    return { ok: true, queuedCount, duplicateCount };
  }

  async processPendingInboundEvents(limit = 10): Promise<{
    processed: number;
    failed: number;
  }> {
    const claimed = await this.omniRepo.claimPendingInboundEvents(limit);
    let processed = 0;
    let failed = 0;

    for (const item of claimed) {
      try {
        if (item.source === 'meta' && item.shopId) {
          await this.processSingleMetaInboundEvent(item.tenantId, item.shopId, item.payload);
        }
        await this.omniRepo.markInboundEventDone(item.tenantId, item.id);
        processed += 1;
      } catch (err) {
        const nextRetry = item.retryCount + 1;
        const terminal = nextRetry >= MAX_QUEUE_RETRIES;
        const backoffMs = Math.pow(2, nextRetry) * 15_000;
        const errorMsg = err instanceof Error ? err.message : 'Inbound event processing failed';
        await this.omniRepo.markInboundEventFailed({
          tenantId: item.tenantId,
          eventId: item.id,
          retryCount: nextRetry,
          nextRetryAt: new Date(Date.now() + backoffMs),
          terminal,
          errorMsg,
        });
        failed += 1;
      }
    }

    return { processed, failed };
  }

  private async processSingleMetaInboundEvent(
    tenantId: string,
    shopId: string,
    payload: Record<string, unknown>,
  ): Promise<void> {
    const channelId = typeof payload['channelId'] === 'string' ? payload['channelId'] : '';
    const platform = payload['platform'] === 'instagram' ? 'instagram' : 'messenger';
    const senderPsid = typeof payload['senderPsid'] === 'string' ? payload['senderPsid'] : '';
    const metaMid = typeof payload['metaMid'] === 'string' ? payload['metaMid'] : '';
    const messageType =
      payload['messageType'] === 'image' ||
      payload['messageType'] === 'audio' ||
      payload['messageType'] === 'template'
        ? payload['messageType']
        : 'text';
    const text = typeof payload['text'] === 'string' ? payload['text'] : null;
    const attachmentsJson = Array.isArray(payload['attachments'])
      ? (payload['attachments'] as Array<Record<string, unknown>>)
      : null;
    const referralSourceJson =
      payload['referral'] && typeof payload['referral'] === 'object'
        ? (payload['referral'] as Record<string, unknown>)
        : null;
    const timestampMs =
      typeof payload['timestampMs'] === 'number' ? payload['timestampMs'] : Date.now();

    if (!channelId || !senderPsid || !metaMid) {
      throw new Error('Malformed Meta inbound event payload');
    }

    const { conversation, duplicateMessage } =
      await this.omniRepo.upsertConversationAndInboundMessage({
        tenantId,
        shopId,
        channelId,
        platform,
        senderPsid,
        referralSourceJson,
        metaMid,
        messageType,
        body: text,
        attachmentsJson,
        receivedAt: new Date(timestampMs),
      });

    if (duplicateMessage || !text || text.trim().length < 2) {
      return;
    }

    const shop = await this.omniRepo.findShopByIdForWorker(tenantId, shopId);
    if (!shop) {
      return;
    }

    await this.runAiExtractionInternal({
      tenantId,
      shop,
      conversationId: conversation.id,
      rawTextOverride: null,
      allowAutoPlanOrder: true,
      allowAutoGreenBooking: true,
      actorRole: 'owner',
      actorUserId: shop.ownerCmsUserId,
    });
  }

  /** Actively fetches Messenger conversations & messages from Meta Graph API and runs Stage 3–5. */
  async syncChannelConversations(
    tenantId: string,
    shop: FcShopRecord,
    channelId: string,
    actorUserId: string,
    actorRole: FcEffectiveRole,
  ): Promise<{
    fetchedConversations: number;
    importedMessages: number;
    plannedOrders: number;
  }> {
    const channel = await this.omniRepo.findChannelById(tenantId, shop.id, channelId);
    if (!channel) {
      throw new AppError(404, 'CHANNEL_NOT_FOUND', 'Channel connection not found');
    }

    const masterKey = resolveFcVaultKey(this.env);
    const pageToken = decryptSecret(channel.pageTokenEnc, masterKey);
    const fetched = await this.metaClient.fetchPageConversations({
      pageId: channel.pageId,
      pageToken,
      limit: 20,
    });

    let importedMessages = 0;
    let plannedOrders = 0;

    for (const convo of fetched) {
      let targetConvoId: string | null = null;
      let hasNewMsg = false;

      for (const msg of convo.messages) {
        const res = await this.omniRepo.upsertConversationAndInboundMessage({
          tenantId,
          shopId: shop.id,
          channelId: channel.id,
          platform: channel.platform,
          senderPsid: convo.senderPsid,
          customerName: convo.customerName,
          metaMid: msg.metaMid,
          messageType: 'text',
          body: msg.text,
          attachmentsJson: null,
          receivedAt: msg.createdAt,
        });
        targetConvoId = res.conversation.id;
        if (!res.duplicateMessage) {
          importedMessages += 1;
          hasNewMsg = true;
        }
      }

      if (targetConvoId && hasNewMsg) {
        const existingOrder = await this.omniRepo.findActiveOrderByConversation(
          tenantId,
          shop.id,
          targetConvoId,
        );
        const extracted = await this.runAiExtractionInternal({
          tenantId,
          shop,
          conversationId: targetConvoId,
          rawTextOverride: null,
          allowAutoPlanOrder: !existingOrder,
          allowAutoGreenBooking: !existingOrder,
          actorRole,
          actorUserId,
        });
        if (!existingOrder && extracted.autoOrder) {
          plannedOrders += 1;
        }
      }
    }

    return {
      fetchedConversations: fetched.length,
      importedMessages,
      plannedOrders,
    };
  }

  async syncAllChannelConversations(
    tenantId: string,
    shop: FcShopRecord,
    actorUserId: string,
    actorRole: FcEffectiveRole,
  ): Promise<{
    channelsSynced: number;
    fetchedConversations: number;
    importedMessages: number;
    plannedOrders: number;
  }> {
    const channels = await this.omniRepo.listChannels(tenantId, shop.id);
    let fetchedConversations = 0;
    let importedMessages = 0;
    let plannedOrders = 0;

    for (const ch of channels) {
      const res = await this.syncChannelConversations(
        tenantId,
        shop,
        ch.id,
        actorUserId,
        actorRole,
      );
      fetchedConversations += res.fetchedConversations;
      importedMessages += res.importedMessages;
      plannedOrders += res.plannedOrders;
    }

    return {
      channelsSynced: channels.length,
      fetchedConversations,
      importedMessages,
      plannedOrders,
    };
  }

  // --- Stage 2: Inbox Read & Reply ---

  async listConversations(
    tenantId: string,
    shopId: string,
    filter: {
      status?: FcConversationStatus;
      platform?: FcChannelPlatform;
      q?: string;
      limit?: number;
    },
  ): Promise<FcConversationRecord[]> {
    return this.omniRepo.listConversations(tenantId, shopId, filter);
  }

  async getConversationDetail(
    tenantId: string,
    shopId: string,
    conversationId: string,
  ): Promise<{
    conversation: FcConversationRecord;
    messages: FcMessageRecord[];
    extractions: FcAiExtractionRecord[];
  }> {
    const conversation = await this.omniRepo.findConversationById(tenantId, shopId, conversationId);
    if (!conversation) {
      throw new AppError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found');
    }
    const [messages, extractions] = await Promise.all([
      this.omniRepo.listMessages(tenantId, shopId, conversationId),
      this.omniRepo.listAiExtractionsByConversation(tenantId, shopId, conversationId),
    ]);
    return { conversation, messages, extractions };
  }

  async replyToConversation(
    tenantId: string,
    shopId: string,
    conversationId: string,
    actorUserId: string,
    input: ReplyInboxInput,
  ): Promise<FcMessageRecord> {
    const conversation = await this.omniRepo.findConversationById(tenantId, shopId, conversationId);
    if (!conversation) {
      throw new AppError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found');
    }
    const channel = await this.omniRepo.findChannelById(tenantId, shopId, conversation.channelId);
    if (!channel) {
      throw new AppError(404, 'CHANNEL_NOT_FOUND', 'Channel connection for conversation not found');
    }

    const now = Date.now();
    const withinStandardWindow =
      conversation.windowExpiresAt !== null && conversation.windowExpiresAt.getTime() > now;
    const withinHumanAgentWindow =
      conversation.lastCustomerMsgAt !== null &&
      conversation.lastCustomerMsgAt.getTime() + SEVEN_DAYS_MS > now;

    let tag: 'HUMAN_AGENT' | undefined;
    if (!withinStandardWindow) {
      if (input.useHumanAgentTag && withinHumanAgentWindow) {
        tag = 'HUMAN_AGENT';
      } else {
        throw new AppError(
          422,
          'META_WINDOW_EXPIRED',
          'Meta 24-hour customer reply window has expired',
        );
      }
    }

    const masterKey = resolveFcVaultKey(this.env);
    const pageToken = decryptSecret(channel.pageTokenEnc, masterKey);
    const sent = await this.metaClient.sendMessage({
      recipientPsid: conversation.senderPsid,
      text: input.text,
      pageToken,
      tag,
    });

    return this.omniRepo.recordOutboundMessage({
      tenantId,
      shopId,
      conversationId,
      metaMid: sent.messageId,
      senderType: 'agent',
      sentByUserId: actorUserId,
      body: input.text,
    });
  }

  async updateConversationStatus(
    tenantId: string,
    shopId: string,
    conversationId: string,
    input: UpdateConversationStatusInput,
  ): Promise<FcConversationRecord> {
    const updated = await this.omniRepo.updateConversationStatus({
      tenantId,
      shopId,
      conversationId,
      status: input.status,
      assignedUserId: input.assignedUserId,
      clearUnread: true,
    });
    if (!updated) {
      throw new AppError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found');
    }
    return updated;
  }

  // --- Stage 3, 4 & 5: AI Extraction, Fraud Check & Guarded Auto-Green ---

  async runAiExtraction(
    tenantId: string,
    shop: FcShopRecord,
    actorUserId: string,
    actorRole: FcEffectiveRole,
    input: RunAiExtractInput,
  ): Promise<AiExtractionWithRiskResponse> {
    return this.runAiExtractionInternal({
      tenantId,
      shop,
      conversationId: input.conversationId ?? null,
      rawTextOverride: input.rawText ?? null,
      allowAutoPlanOrder: false,
      allowAutoGreenBooking: false,
      actorRole,
      actorUserId,
    });
  }

  async listExtractionsByConversation(
    tenantId: string,
    shopId: string,
    conversationId: string,
  ): Promise<FcAiExtractionRecord[]> {
    const convo = await this.omniRepo.findConversationById(tenantId, shopId, conversationId);
    if (!convo) {
      throw new AppError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found');
    }
    return this.omniRepo.listAiExtractionsByConversation(tenantId, shopId, conversationId);
  }

  private async runAiExtractionInternal(params: {
    tenantId: string;
    shop: FcShopRecord;
    conversationId: string | null;
    rawTextOverride: string | null;
    allowAutoPlanOrder: boolean;
    allowAutoGreenBooking: boolean;
    actorRole: FcEffectiveRole;
    actorUserId: string;
  }): Promise<AiExtractionWithRiskResponse> {
    let sourceText = params.rawTextOverride?.trim() ?? '';
    let conversation: FcConversationRecord | null = null;

    if (params.conversationId) {
      conversation = await this.omniRepo.findConversationById(
        params.tenantId,
        params.shop.id,
        params.conversationId,
      );
      if (!conversation) {
        throw new AppError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found');
      }
      if (!sourceText) {
        const msgs = await this.omniRepo.listMessages(
          params.tenantId,
          params.shop.id,
          params.conversationId,
        );
        const recentCustomerLines = msgs
          .filter((m) => m.direction === 'inbound' && Boolean(m.body))
          .slice(-10)
          .map((m) => m.body ?? '');
        sourceText = recentCustomerLines.join('\n').trim();
      }
    }

    if (!sourceText) {
      throw new AppError(400, 'EMPTY_AI_CONTEXT', 'No customer message text available to extract');
    }

    const catalogHints = await this.omniRepo.listActiveCatalogHints(
      params.tenantId,
      params.shop.id,
      params.shop.siteId,
    );

    const suggestion = await this.aiParser.parseOrderText(
      sourceText,
      {
        dhakaFeeBdt: params.shop.dhakaFeeBdt,
        outsideFeeBdt: params.shop.outsideFeeBdt,
      },
      catalogHints,
    );

    const extraction = await this.omniRepo.createAiExtraction({
      tenantId: params.tenantId,
      shopId: params.shop.id,
      conversationId: params.conversationId,
      sourceText,
      extractedName: suggestion.recipientName || null,
      extractedPhone: suggestion.recipientPhone || null,
      extractedEmail: suggestion.recipientEmail,
      extractedDistrict: suggestion.district,
      extractedAddress: suggestion.recipientAddress || null,
      extractedItems: suggestion.items,
      extractedNote: suggestion.note,
      buyerIntent: suggestion.buyerIntent,
      missingFields: suggestion.missingFields,
      aiConfidence: suggestion.confidence,
      modelUsed: suggestion.modelUsed,
      rawLlmJson: suggestion.rawLlmJson,
    });

    if (conversation) {
      const nextStatus: FcConversationStatus | undefined =
        conversation.status === 'open' && suggestion.missingFields.length === 0
          ? 'order_ready'
          : undefined;
      await this.omniRepo.setConversationLatestExtraction({
        tenantId: params.tenantId,
        shopId: params.shop.id,
        conversationId: conversation.id,
        extractionId: extraction.id,
        nextStatus,
      });
    }

    let risk: RiskEvaluationResult | null = null;
    if (suggestion.phoneValid && suggestion.recipientPhone && (params.shop.autoFraudCheck ?? true)) {
      risk = await this.riskEngine.evaluatePhone(
        params.tenantId,
        params.shop.id,
        suggestion.recipientPhone,
      );
    }

    let autoOrder: FcOrderRecord | null = null;
    const isAutoGreenEligible =
      params.allowAutoGreenBooking &&
      (params.shop.orderMode ?? 'assisted') === 'auto_green' &&
      conversation !== null &&
      conversation.status !== 'ordered' &&
      suggestion.isOrderData &&
      suggestion.missingFields.length === 0 &&
      suggestion.phoneValid &&
      suggestion.subtotalBdt > 0 &&
      suggestion.buyerIntent === 'confirming_order' &&
      suggestion.confidence >= 0.75 &&
      risk !== null &&
      risk.riskLevel === 'green' &&
      !risk.degraded;

    const shouldPlanOrder =
      params.allowAutoPlanOrder &&
      conversation !== null &&
      conversation.status !== 'ordered' &&
      suggestion.isOrderData &&
      suggestion.phoneValid &&
      Boolean(suggestion.recipientAddress) &&
      suggestion.subtotalBdt > 0;

    if ((isAutoGreenEligible || shouldPlanOrder) && conversation) {
      try {
        const existingOrder = await this.omniRepo.findActiveOrderByConversation(
          params.tenantId,
          params.shop.id,
          conversation.id,
        );
        if (existingOrder) {
          autoOrder = existingOrder;
        } else {
          const plannedStatus =
            risk?.riskLevel === 'red'
              ? 'hold_advance'
              : suggestion.missingFields.length === 0
                ? 'ready_to_book'
                : 'draft';

          const created = await this.fcommerceService.createOrder(
            params.tenantId,
            params.shop,
            params.actorUserId,
            {
              recipientName: suggestion.recipientName || conversation.customerName || 'Customer',
              recipientPhone: suggestion.recipientPhone,
              recipientEmail: suggestion.recipientEmail,
              district: suggestion.district,
              recipientAddress: suggestion.recipientAddress,
              deliveryZone: suggestion.deliveryZone,
              items: suggestion.items,
              deliveryChargeBdt: suggestion.deliveryChargeBdt,
              advancePaidBdt: suggestion.advancePaidBdt,
              advanceTrxId: null,
              advanceVerified: false,
              cogsBdt: suggestion.items.reduce((sum, i) => sum + i.qty * (i.cogsBdt ?? 0), 0),
              rawMessage: sourceText,
              sourceSubmissionId: null,
              conversationId: conversation.id,
              aiExtractionId: extraction.id,
              placedVia: isAutoGreenEligible ? 'ai_auto' : 'ai_assisted',
              aiConfidence: suggestion.confidence,
              fraudScoreSnapshot: risk?.score ?? null,
              riskLevelSnapshot: risk?.riskLevel ?? null,
              riskReasonsJson: risk?.reasons ?? null,
              status: plannedStatus,
            },
          );

          autoOrder = created.order;

          if (isAutoGreenEligible && risk && !created.duplicateWarning) {
            const booked = await this.fcommerceService.bookOrderToSteadfast(
              params.tenantId,
              { shop: params.shop, fcRole: params.actorRole },
              created.order.id,
              params.actorUserId,
              {},
            );
            autoOrder = booked.order;

            await this.omniRepo.updateConversationStatus({
              tenantId: params.tenantId,
              shopId: params.shop.id,
              conversationId: conversation.id,
              status: 'ordered',
            });

            const channel = await this.omniRepo.findChannelById(
              params.tenantId,
              params.shop.id,
              conversation.channelId,
            );
            if (channel && booked.order.trackingCode) {
              try {
                const masterKey = resolveFcVaultKey(this.env);
                const pageToken = decryptSecret(channel.pageTokenEnc, masterKey);
                const replyText = `Your order ${booked.order.invoiceCode} is confirmed! Tracking code: ${booked.order.trackingCode}`;
                const sent = await this.metaClient.sendMessage({
                  recipientPsid: conversation.senderPsid,
                  text: replyText,
                  pageToken,
                });
                await this.omniRepo.recordOutboundMessage({
                  tenantId: params.tenantId,
                  shopId: params.shop.id,
                  conversationId: conversation.id,
                  metaMid: sent.messageId,
                  senderType: 'ai',
                  sentByUserId: null,
                  body: replyText,
                });
              } catch (replyErr) {
                logger.warn({ err: replyErr }, 'Failed to send auto-green tracking reply');
              }
            }
          }
        }
      } catch (err) {
        logger.warn({ err, conversationId: conversation.id }, 'Auto order planning/booking fallback');
      }
    }

    return { extraction, suggestion, risk, autoOrder };
  }

  // --- Quick Replies & Catalog Products ---

  async listQuickReplies(tenantId: string, shopId: string): Promise<FcQuickReplyRecord[]> {
    return this.omniRepo.listQuickReplies(tenantId, shopId);
  }

  async upsertQuickReply(
    tenantId: string,
    shopId: string,
    input: CreateQuickReplyInput,
  ): Promise<FcQuickReplyRecord> {
    return this.omniRepo.upsertQuickReply({
      tenantId,
      shopId,
      shortcut: input.shortcut,
      title: input.title,
      body: input.body,
    });
  }

  async deleteQuickReply(
    tenantId: string,
    shopId: string,
    quickReplyId: string,
  ): Promise<void> {
    const deleted = await this.omniRepo.deleteQuickReply(tenantId, shopId, quickReplyId);
    if (!deleted) {
      throw new AppError(404, 'QUICK_REPLY_NOT_FOUND', 'Quick reply not found');
    }
  }

  async listProducts(tenantId: string, shopId: string): Promise<FcProductRecord[]> {
    return this.omniRepo.listProducts(tenantId, shopId);
  }

  async createProduct(
    tenantId: string,
    shopId: string,
    input: CreateProductInput,
  ): Promise<FcProductRecord> {
    return this.omniRepo.createProduct({
      tenantId,
      shopId,
      sku: input.sku ?? null,
      name: input.name,
      variant: input.variant ?? null,
      unitPriceBdt: input.unitPriceBdt,
      cogsBdt: input.cogsBdt,
      isActive: input.isActive,
    });
  }

  async updateProduct(
    tenantId: string,
    shopId: string,
    productId: string,
    input: UpdateProductInput,
  ): Promise<FcProductRecord> {
    const updated = await this.omniRepo.updateProduct({
      tenantId,
      shopId,
      productId,
      patch: input,
    });
    if (!updated) {
      throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
    }
    return updated;
  }

  async deleteProduct(tenantId: string, shopId: string, productId: string): Promise<void> {
    const deleted = await this.omniRepo.deleteProduct(tenantId, shopId, productId);
    if (!deleted) {
      throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
    }
  }
}

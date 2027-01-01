import { and, asc, desc, eq, ilike, lte, ne, or, sql } from 'drizzle-orm';
import { withDbRetry, type Database } from '../../db/client.js';
import {
  auditLogs,
  categories,
  fcAiExtractions,
  fcChannelConnections,
  fcConversations,
  fcInboundEvents,
  fcMessages,
  fcOrders,
  fcProducts,
  fcQuickReplies,
  fcShops,
} from '../../db/schema.js';
import { withTenantFilter, withTenantTransaction } from '../../db/tenant-scope.js';
import type {
  FcBuyerIntent,
  FcChannelPlatform,
  FcChannelTokenStatus,
  FcConversationStatus,
  FcInboundEventSource,
  FcInboundEventStatus,
  FcMessageDirection,
  FcMessageSenderType,
  FcMessageType,
  FcOrderItem,
} from '../../db/types.js';
import type { CatalogItemHint } from './cms-catalog.adapter.js';
import type { FcOrderRecord, FcShopRecord } from './fcommerce.repository.js';

export interface FcChannelConnectionRecord {
  id: string;
  tenantId: string;
  shopId: string;
  platform: FcChannelPlatform;
  pageId: string;
  pageName: string;
  igAccountId: string | null;
  igUsername: string | null;
  pageTokenEnc: string;
  webhookSubscribed: boolean;
  tokenStatus: FcChannelTokenStatus;
  lastWebhookAt: Date | null;
  lastError: string | null;
  connectedAt: Date;
  updatedAt: Date;
}

export interface FcInboundEventRecord {
  id: string;
  tenantId: string;
  shopId: string | null;
  source: FcInboundEventSource;
  dedupeKey: string;
  payload: Record<string, unknown>;
  status: FcInboundEventStatus;
  retryCount: number;
  nextRetryAt: Date;
  errorMsg: string | null;
  receivedAt: Date;
  processedAt: Date | null;
}

export interface FcConversationRecord {
  id: string;
  tenantId: string;
  shopId: string;
  channelId: string;
  platform: FcChannelPlatform;
  senderPsid: string;
  customerName: string | null;
  referralSourceJson: Record<string, unknown> | null;
  lastMessagePreview: string | null;
  lastMessageAt: Date;
  lastCustomerMsgAt: Date | null;
  windowExpiresAt: Date | null;
  unreadCount: number;
  assignedUserId: string | null;
  latestExtractionId: string | null;
  status: FcConversationStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface FcMessageRecord {
  id: string;
  tenantId: string;
  shopId: string;
  conversationId: string;
  metaMid: string;
  direction: FcMessageDirection;
  senderType: FcMessageSenderType;
  sentByUserId: string | null;
  messageType: FcMessageType;
  body: string | null;
  attachmentsJson: Array<Record<string, unknown>> | null;
  createdAt: Date;
}

export interface FcAiExtractionRecord {
  id: string;
  tenantId: string;
  shopId: string;
  conversationId: string | null;
  sourceText: string;
  extractedName: string | null;
  extractedPhone: string | null;
  extractedEmail: string | null;
  extractedDistrict: string | null;
  extractedAddress: string | null;
  extractedItems: FcOrderItem[] | null;
  extractedNote: string | null;
  buyerIntent: FcBuyerIntent | null;
  missingFields: string[] | null;
  aiConfidence: number | null;
  modelUsed: string | null;
  rawLlmJson: Record<string, unknown> | null;
  createdAt: Date;
}

export interface FcQuickReplyRecord {
  id: string;
  tenantId: string;
  shopId: string;
  shortcut: string;
  title: string;
  body: string;
  createdAt: Date;
}

export interface FcProductRecord {
  id: string;
  tenantId: string;
  shopId: string;
  sku: string | null;
  name: string;
  variant: string | null;
  unitPriceBdt: number;
  cogsBdt: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface FcOmnichannelRepository {
  listChannels(tenantId: string, shopId: string): Promise<FcChannelConnectionRecord[]>;
  findChannelById(
    tenantId: string,
    shopId: string,
    channelId: string,
  ): Promise<FcChannelConnectionRecord | null>;
  findChannelByPageIdForWebhook(pageId: string): Promise<FcChannelConnectionRecord | null>;
  upsertChannel(params: {
    tenantId: string;
    shopId: string;
    actorUserId: string;
    platform: FcChannelPlatform;
    pageId: string;
    pageName: string;
    igAccountId: string | null;
    igUsername: string | null;
    pageTokenEnc: string;
    webhookSubscribed: boolean;
    tokenStatus: FcChannelTokenStatus;
    lastError?: string | null;
  }): Promise<FcChannelConnectionRecord>;
  updateChannelHealth(params: {
    tenantId: string;
    shopId: string;
    channelId: string;
    tokenStatus: FcChannelTokenStatus;
    webhookSubscribed?: boolean;
    lastWebhookAt?: Date | null;
    lastError?: string | null;
  }): Promise<FcChannelConnectionRecord | null>;
  findShopByIdForWorker(tenantId: string, shopId: string): Promise<FcShopRecord | null>;
  findActiveOrderByConversation(
    tenantId: string,
    shopId: string,
    conversationId: string,
  ): Promise<FcOrderRecord | null>;
  anonymizeSenderData?(senderPsid: string): Promise<number>;
  enqueueInboundEvent(params: {
    tenantId: string;
    shopId: string | null;
    source: FcInboundEventSource;
    dedupeKey: string;
    payload: Record<string, unknown>;
  }): Promise<{ enqueued: boolean; duplicate: boolean; event: FcInboundEventRecord | null }>;
  claimPendingInboundEvents(limit: number): Promise<FcInboundEventRecord[]>;
  markInboundEventDone(tenantId: string, eventId: string): Promise<void>;
  markInboundEventFailed(params: {
    tenantId: string;
    eventId: string;
    retryCount: number;
    nextRetryAt: Date;
    terminal: boolean;
    errorMsg: string;
  }): Promise<void>;
  upsertConversationAndInboundMessage(params: {
    tenantId: string;
    shopId: string;
    channelId: string;
    platform: FcChannelPlatform;
    senderPsid: string;
    customerName?: string | null;
    referralSourceJson?: Record<string, unknown> | null;
    metaMid: string;
    messageType: FcMessageType;
    body: string | null;
    attachmentsJson: Array<Record<string, unknown>> | null;
    receivedAt: Date;
  }): Promise<{
    conversation: FcConversationRecord;
    message: FcMessageRecord;
    duplicateMessage: boolean;
  }>;
  listConversations(
    tenantId: string,
    shopId: string,
    filter: { status?: FcConversationStatus; platform?: FcChannelPlatform; q?: string; limit?: number },
  ): Promise<FcConversationRecord[]>;
  findConversationById(
    tenantId: string,
    shopId: string,
    conversationId: string,
  ): Promise<FcConversationRecord | null>;
  listMessages(
    tenantId: string,
    shopId: string,
    conversationId: string,
  ): Promise<FcMessageRecord[]>;
  recordOutboundMessage(params: {
    tenantId: string;
    shopId: string;
    conversationId: string;
    metaMid: string;
    senderType: FcMessageSenderType;
    sentByUserId: string | null;
    body: string;
  }): Promise<FcMessageRecord>;
  updateConversationStatus(params: {
    tenantId: string;
    shopId: string;
    conversationId: string;
    status: FcConversationStatus;
    assignedUserId?: string | null;
    clearUnread?: boolean;
  }): Promise<FcConversationRecord | null>;
  setConversationLatestExtraction(params: {
    tenantId: string;
    shopId: string;
    conversationId: string;
    extractionId: string;
    nextStatus?: FcConversationStatus;
  }): Promise<void>;
  createAiExtraction(params: {
    tenantId: string;
    shopId: string;
    conversationId: string | null;
    sourceText: string;
    extractedName: string | null;
    extractedPhone: string | null;
    extractedEmail: string | null;
    extractedDistrict: string | null;
    extractedAddress: string | null;
    extractedItems: FcOrderItem[];
    extractedNote: string | null;
    buyerIntent: FcBuyerIntent;
    missingFields: string[];
    aiConfidence: number;
    modelUsed: string;
    rawLlmJson: Record<string, unknown> | null;
  }): Promise<FcAiExtractionRecord>;
  listAiExtractionsByConversation(
    tenantId: string,
    shopId: string,
    conversationId: string,
  ): Promise<FcAiExtractionRecord[]>;
  listQuickReplies(tenantId: string, shopId: string): Promise<FcQuickReplyRecord[]>;
  upsertQuickReply(params: {
    tenantId: string;
    shopId: string;
    shortcut: string;
    title: string;
    body: string;
  }): Promise<FcQuickReplyRecord>;
  deleteQuickReply(tenantId: string, shopId: string, quickReplyId: string): Promise<boolean>;
  listProducts(tenantId: string, shopId: string): Promise<FcProductRecord[]>;
  createProduct(params: {
    tenantId: string;
    shopId: string;
    sku: string | null;
    name: string;
    variant: string | null;
    unitPriceBdt: number;
    cogsBdt: number;
    isActive: boolean;
  }): Promise<FcProductRecord>;
  updateProduct(params: {
    tenantId: string;
    shopId: string;
    productId: string;
    patch: {
      sku?: string | null;
      name?: string;
      variant?: string | null;
      unitPriceBdt?: number;
      cogsBdt?: number;
      isActive?: boolean;
    };
  }): Promise<FcProductRecord | null>;
  deleteProduct(tenantId: string, shopId: string, productId: string): Promise<boolean>;
  listActiveCatalogHints(
    tenantId: string,
    shopId: string,
    siteId: string | null,
  ): Promise<CatalogItemHint[]>;
}

/** Drizzle repository for F-Commerce Meta channels, inbound queue, inbox, AI extractions & catalog. */
export class DrizzleFcOmnichannelRepository implements FcOmnichannelRepository {
  constructor(private readonly db: Database) {}

  async listChannels(tenantId: string, shopId: string): Promise<FcChannelConnectionRecord[]> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const rows = await tx
          .select()
          .from(fcChannelConnections)
          .where(
            withTenantFilter(fcChannelConnections, tenantId, eq(fcChannelConnections.shopId, shopId)),
          )
          .orderBy(desc(fcChannelConnections.connectedAt));
        return rows as FcChannelConnectionRecord[];
      }),
    );
  }

  async findChannelById(
    tenantId: string,
    shopId: string,
    channelId: string,
  ): Promise<FcChannelConnectionRecord | null> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const rows = await tx
          .select()
          .from(fcChannelConnections)
          .where(
            withTenantFilter(
              fcChannelConnections,
              tenantId,
              and(eq(fcChannelConnections.shopId, shopId), eq(fcChannelConnections.id, channelId)),
            ),
          )
          .limit(1);
        return (rows[0] as FcChannelConnectionRecord | undefined) ?? null;
      }),
    );
  }

  async findChannelByPageIdForWebhook(pageId: string): Promise<FcChannelConnectionRecord | null> {
    return withDbRetry(async () => {
      const rows = await this.db
        .select()
        .from(fcChannelConnections)
        .where(eq(fcChannelConnections.pageId, pageId))
        .limit(1);
      return (rows[0] as FcChannelConnectionRecord | undefined) ?? null;
    });
  }

  async upsertChannel(params: {
    tenantId: string;
    shopId: string;
    actorUserId: string;
    platform: FcChannelPlatform;
    pageId: string;
    pageName: string;
    igAccountId: string | null;
    igUsername: string | null;
    pageTokenEnc: string;
    webhookSubscribed: boolean;
    tokenStatus: FcChannelTokenStatus;
    lastError?: string | null;
  }): Promise<FcChannelConnectionRecord> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, params.tenantId, async (tx) => {
        const now = new Date();
        const [saved] = await tx
          .insert(fcChannelConnections)
          .values({
            tenantId: params.tenantId,
            shopId: params.shopId,
            platform: params.platform,
            pageId: params.pageId,
            pageName: params.pageName,
            igAccountId: params.igAccountId,
            igUsername: params.igUsername,
            pageTokenEnc: params.pageTokenEnc,
            webhookSubscribed: params.webhookSubscribed,
            tokenStatus: params.tokenStatus,
            lastError: params.lastError ?? null,
            connectedAt: now,
            updatedAt: now,
          })
          .onConflictDoUpdate({
            target: [
              fcChannelConnections.shopId,
              fcChannelConnections.platform,
              fcChannelConnections.pageId,
            ],
            set: {
              pageName: params.pageName,
              igAccountId: params.igAccountId,
              igUsername: params.igUsername,
              pageTokenEnc: params.pageTokenEnc,
              webhookSubscribed: params.webhookSubscribed,
              tokenStatus: params.tokenStatus,
              lastError: params.lastError ?? null,
              updatedAt: now,
            },
          })
          .returning();
        if (!saved) {
          throw new Error('Failed to upsert fc_channel_connections');
        }

        await tx.insert(auditLogs).values({
          tenantId: params.tenantId,
          userId: params.actorUserId,
          action: 'fc_channel.upsert',
          entity: 'fc_channel_connection',
          entityId: saved.id,
          metadata: { platform: params.platform, pageId: params.pageId, pageName: params.pageName },
        });

        return saved as FcChannelConnectionRecord;
      }),
    );
  }

  async updateChannelHealth(params: {
    tenantId: string;
    shopId: string;
    channelId: string;
    tokenStatus: FcChannelTokenStatus;
    webhookSubscribed?: boolean;
    lastWebhookAt?: Date | null;
    lastError?: string | null;
  }): Promise<FcChannelConnectionRecord | null> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, params.tenantId, async (tx) => {
        const [updated] = await tx
          .update(fcChannelConnections)
          .set({
            tokenStatus: params.tokenStatus,
            ...(params.webhookSubscribed !== undefined
              ? { webhookSubscribed: params.webhookSubscribed }
              : {}),
            ...(params.lastWebhookAt !== undefined
              ? { lastWebhookAt: params.lastWebhookAt }
              : {}),
            lastError: params.lastError ?? null,
            updatedAt: new Date(),
          })
          .where(
            withTenantFilter(
              fcChannelConnections,
              params.tenantId,
              and(
                eq(fcChannelConnections.shopId, params.shopId),
                eq(fcChannelConnections.id, params.channelId),
              ),
            ),
          )
          .returning();
        return (updated as FcChannelConnectionRecord | undefined) ?? null;
      }),
    );
  }

  async findShopByIdForWorker(tenantId: string, shopId: string): Promise<FcShopRecord | null> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const rows = await tx
          .select()
          .from(fcShops)
          .where(withTenantFilter(fcShops, tenantId, eq(fcShops.id, shopId)))
          .limit(1);
        return (rows[0] as FcShopRecord | undefined) ?? null;
      }),
    );
  }

  async findActiveOrderByConversation(
    tenantId: string,
    shopId: string,
    conversationId: string,
  ): Promise<FcOrderRecord | null> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const rows = await tx
          .select()
          .from(fcOrders)
          .where(
            withTenantFilter(
              fcOrders,
              tenantId,
              and(
                eq(fcOrders.shopId, shopId),
                eq(fcOrders.conversationId, conversationId),
                ne(fcOrders.status, 'cancelled'),
              ),
            ),
          )
          .orderBy(desc(fcOrders.createdAt))
          .limit(1);
        return (rows[0] as FcOrderRecord | undefined) ?? null;
      }),
    );
  }

  async anonymizeSenderData(senderPsid: string): Promise<number> {
    return withDbRetry(async () => {
      const convos = await this.db
        .select({ id: fcConversations.id, tenantId: fcConversations.tenantId })
        .from(fcConversations)
        .where(eq(fcConversations.senderPsid, senderPsid));

      for (const c of convos) {
        await withTenantTransaction(this.db, c.tenantId, async (tx) => {
          await tx
            .update(fcMessages)
            .set({ body: '[deleted]', attachmentsJson: null })
            .where(
              withTenantFilter(fcMessages, c.tenantId, eq(fcMessages.conversationId, c.id)),
            );
          await tx
            .update(fcConversations)
            .set({
              customerName: 'Deleted User',
              lastMessagePreview: '[deleted]',
              referralSourceJson: null,
              updatedAt: new Date(),
            })
            .where(withTenantFilter(fcConversations, c.tenantId, eq(fcConversations.id, c.id)));
        });
      }
      return convos.length;
    });
  }

  async enqueueInboundEvent(params: {
    tenantId: string;
    shopId: string | null;
    source: FcInboundEventSource;
    dedupeKey: string;
    payload: Record<string, unknown>;
  }): Promise<{ enqueued: boolean; duplicate: boolean; event: FcInboundEventRecord | null }> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, params.tenantId, async (tx) => {
        const existing = await tx
          .select({ id: fcInboundEvents.id })
          .from(fcInboundEvents)
          .where(
            withTenantFilter(
              fcInboundEvents,
              params.tenantId,
              eq(fcInboundEvents.dedupeKey, params.dedupeKey),
            ),
          )
          .limit(1);
        if (existing.length > 0) {
          return { enqueued: false, duplicate: true, event: null };
        }

        const [created] = await tx
          .insert(fcInboundEvents)
          .values({
            tenantId: params.tenantId,
            shopId: params.shopId,
            source: params.source,
            dedupeKey: params.dedupeKey,
            payload: params.payload,
            status: 'pending',
          })
          .returning();
        return {
          enqueued: Boolean(created),
          duplicate: false,
          event: (created as FcInboundEventRecord | undefined) ?? null,
        };
      }),
    );
  }

  async claimPendingInboundEvents(limit: number): Promise<FcInboundEventRecord[]> {
    return withDbRetry(async () =>
      this.db.transaction(async (tx) => {
        const now = new Date();
        const due = await tx
          .select()
          .from(fcInboundEvents)
          .where(and(eq(fcInboundEvents.status, 'pending'), lte(fcInboundEvents.nextRetryAt, now)))
          .orderBy(asc(fcInboundEvents.nextRetryAt))
          .limit(limit)
          .for('update', { skipLocked: true });

        const claimed: FcInboundEventRecord[] = [];
        for (const row of due) {
          const [updated] = await tx
            .update(fcInboundEvents)
            .set({ status: 'processing' })
            .where(eq(fcInboundEvents.id, row.id))
            .returning();
          if (updated) {
            claimed.push(updated as FcInboundEventRecord);
          }
        }
        return claimed;
      }),
    );
  }

  async markInboundEventDone(tenantId: string, eventId: string): Promise<void> {
    await withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        await tx
          .update(fcInboundEvents)
          .set({ status: 'done', processedAt: new Date(), errorMsg: null })
          .where(withTenantFilter(fcInboundEvents, tenantId, eq(fcInboundEvents.id, eventId)));
      }),
    );
  }

  async markInboundEventFailed(params: {
    tenantId: string;
    eventId: string;
    retryCount: number;
    nextRetryAt: Date;
    terminal: boolean;
    errorMsg: string;
  }): Promise<void> {
    await withDbRetry(() =>
      withTenantTransaction(this.db, params.tenantId, async (tx) => {
        await tx
          .update(fcInboundEvents)
          .set({
            status: params.terminal ? 'failed' : 'pending',
            retryCount: params.retryCount,
            nextRetryAt: params.nextRetryAt,
            errorMsg: params.errorMsg.slice(0, 500),
          })
          .where(
            withTenantFilter(fcInboundEvents, params.tenantId, eq(fcInboundEvents.id, params.eventId)),
          );
      }),
    );
  }

  async upsertConversationAndInboundMessage(params: {
    tenantId: string;
    shopId: string;
    channelId: string;
    platform: FcChannelPlatform;
    senderPsid: string;
    customerName?: string | null;
    referralSourceJson?: Record<string, unknown> | null;
    metaMid: string;
    messageType: FcMessageType;
    body: string | null;
    attachmentsJson: Array<Record<string, unknown>> | null;
    receivedAt: Date;
  }): Promise<{
    conversation: FcConversationRecord;
    message: FcMessageRecord;
    duplicateMessage: boolean;
  }> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, params.tenantId, async (tx) => {
        const hasAdReferral = Boolean(params.referralSourceJson);
        const windowHours = hasAdReferral ? 24 * 7 : 24;
        const windowExpiresAt = new Date(params.receivedAt.getTime() + windowHours * 60 * 60 * 1000);
        const preview = (params.body ?? `[${params.messageType}]`).slice(0, 140);

        const existingConvoRows = await tx
          .select()
          .from(fcConversations)
          .where(
            withTenantFilter(
              fcConversations,
              params.tenantId,
              and(
                eq(fcConversations.channelId, params.channelId),
                eq(fcConversations.senderPsid, params.senderPsid),
              ),
            ),
          )
          .limit(1);

        let conversation: FcConversationRecord;
        if (existingConvoRows[0]) {
          const [updated] = await tx
            .update(fcConversations)
            .set({
              customerName: params.customerName ?? existingConvoRows[0].customerName,
              referralSourceJson:
                params.referralSourceJson ?? existingConvoRows[0].referralSourceJson,
              lastMessagePreview: preview,
              lastMessageAt: params.receivedAt,
              lastCustomerMsgAt: params.receivedAt,
              windowExpiresAt,
              unreadCount: sql`${fcConversations.unreadCount} + 1`,
              updatedAt: new Date(),
            })
            .where(
              withTenantFilter(
                fcConversations,
                params.tenantId,
                eq(fcConversations.id, existingConvoRows[0].id),
              ),
            )
            .returning();
          conversation = updated as FcConversationRecord;
        } else {
          const [created] = await tx
            .insert(fcConversations)
            .values({
              tenantId: params.tenantId,
              shopId: params.shopId,
              channelId: params.channelId,
              platform: params.platform,
              senderPsid: params.senderPsid,
              customerName: params.customerName ?? null,
              referralSourceJson: params.referralSourceJson ?? null,
              lastMessagePreview: preview,
              lastMessageAt: params.receivedAt,
              lastCustomerMsgAt: params.receivedAt,
              windowExpiresAt,
              unreadCount: 1,
              status: 'open',
            })
            .returning();
          conversation = created as FcConversationRecord;
        }

        const existingMsg = await tx
          .select()
          .from(fcMessages)
          .where(
            withTenantFilter(fcMessages, params.tenantId, eq(fcMessages.metaMid, params.metaMid)),
          )
          .limit(1);
        if (existingMsg[0]) {
          return {
            conversation,
            message: existingMsg[0] as FcMessageRecord,
            duplicateMessage: true,
          };
        }

        const [message] = await tx
          .insert(fcMessages)
          .values({
            tenantId: params.tenantId,
            shopId: params.shopId,
            conversationId: conversation.id,
            metaMid: params.metaMid,
            direction: 'inbound',
            senderType: 'customer',
            sentByUserId: null,
            messageType: params.messageType,
            body: params.body,
            attachmentsJson: params.attachmentsJson,
            createdAt: params.receivedAt,
          })
          .returning();

        await tx
          .update(fcChannelConnections)
          .set({ lastWebhookAt: params.receivedAt, updatedAt: new Date() })
          .where(
            withTenantFilter(
              fcChannelConnections,
              params.tenantId,
              eq(fcChannelConnections.id, params.channelId),
            ),
          );

        return {
          conversation,
          message: message as FcMessageRecord,
          duplicateMessage: false,
        };
      }),
    );
  }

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
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const conditions = [eq(fcConversations.shopId, shopId)];
        if (filter.status) {
          conditions.push(eq(fcConversations.status, filter.status));
        }
        if (filter.platform) {
          conditions.push(eq(fcConversations.platform, filter.platform));
        }
        const trimmedQ = filter.q?.trim();
        if (trimmedQ) {
          const pattern = `%${trimmedQ}%`;
          const searchCond = or(
            ilike(fcConversations.customerName, pattern),
            ilike(fcConversations.senderPsid, pattern),
            ilike(fcConversations.lastMessagePreview, pattern),
          );
          if (searchCond) conditions.push(searchCond);
        }
        const rows = await tx
          .select()
          .from(fcConversations)
          .where(withTenantFilter(fcConversations, tenantId, and(...conditions)))
          .orderBy(desc(fcConversations.lastMessageAt))
          .limit(filter.limit ?? 50);
        return rows as FcConversationRecord[];
      }),
    );
  }

  async findConversationById(
    tenantId: string,
    shopId: string,
    conversationId: string,
  ): Promise<FcConversationRecord | null> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const rows = await tx
          .select()
          .from(fcConversations)
          .where(
            withTenantFilter(
              fcConversations,
              tenantId,
              and(eq(fcConversations.shopId, shopId), eq(fcConversations.id, conversationId)),
            ),
          )
          .limit(1);
        return (rows[0] as FcConversationRecord | undefined) ?? null;
      }),
    );
  }

  async listMessages(
    tenantId: string,
    shopId: string,
    conversationId: string,
  ): Promise<FcMessageRecord[]> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const rows = await tx
          .select()
          .from(fcMessages)
          .where(
            withTenantFilter(
              fcMessages,
              tenantId,
              and(
                eq(fcMessages.shopId, shopId),
                eq(fcMessages.conversationId, conversationId),
              ),
            ),
          )
          .orderBy(asc(fcMessages.createdAt))
          .limit(200);
        return rows as FcMessageRecord[];
      }),
    );
  }

  async recordOutboundMessage(params: {
    tenantId: string;
    shopId: string;
    conversationId: string;
    metaMid: string;
    senderType: FcMessageSenderType;
    sentByUserId: string | null;
    body: string;
  }): Promise<FcMessageRecord> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, params.tenantId, async (tx) => {
        const now = new Date();
        const [message] = await tx
          .insert(fcMessages)
          .values({
            tenantId: params.tenantId,
            shopId: params.shopId,
            conversationId: params.conversationId,
            metaMid: params.metaMid,
            direction: 'outbound',
            senderType: params.senderType,
            sentByUserId: params.sentByUserId,
            messageType: 'text',
            body: params.body,
            createdAt: now,
          })
          .returning();

        await tx
          .update(fcConversations)
          .set({
            lastMessagePreview: params.body.slice(0, 140),
            lastMessageAt: now,
            unreadCount: 0,
            updatedAt: now,
          })
          .where(
            withTenantFilter(
              fcConversations,
              params.tenantId,
              and(
                eq(fcConversations.shopId, params.shopId),
                eq(fcConversations.id, params.conversationId),
              ),
            ),
          );

        return message as FcMessageRecord;
      }),
    );
  }

  async updateConversationStatus(params: {
    tenantId: string;
    shopId: string;
    conversationId: string;
    status: FcConversationStatus;
    assignedUserId?: string | null;
    clearUnread?: boolean;
  }): Promise<FcConversationRecord | null> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, params.tenantId, async (tx) => {
        const [updated] = await tx
          .update(fcConversations)
          .set({
            status: params.status,
            ...(params.assignedUserId !== undefined
              ? { assignedUserId: params.assignedUserId }
              : {}),
            ...(params.clearUnread ? { unreadCount: 0 } : {}),
            updatedAt: new Date(),
          })
          .where(
            withTenantFilter(
              fcConversations,
              params.tenantId,
              and(
                eq(fcConversations.shopId, params.shopId),
                eq(fcConversations.id, params.conversationId),
              ),
            ),
          )
          .returning();
        return (updated as FcConversationRecord | undefined) ?? null;
      }),
    );
  }

  async setConversationLatestExtraction(params: {
    tenantId: string;
    shopId: string;
    conversationId: string;
    extractionId: string;
    nextStatus?: FcConversationStatus;
  }): Promise<void> {
    await withDbRetry(() =>
      withTenantTransaction(this.db, params.tenantId, async (tx) => {
        await tx
          .update(fcConversations)
          .set({
            latestExtractionId: params.extractionId,
            ...(params.nextStatus ? { status: params.nextStatus } : {}),
            updatedAt: new Date(),
          })
          .where(
            withTenantFilter(
              fcConversations,
              params.tenantId,
              and(
                eq(fcConversations.shopId, params.shopId),
                eq(fcConversations.id, params.conversationId),
              ),
            ),
          );
      }),
    );
  }

  async createAiExtraction(params: {
    tenantId: string;
    shopId: string;
    conversationId: string | null;
    sourceText: string;
    extractedName: string | null;
    extractedPhone: string | null;
    extractedEmail: string | null;
    extractedDistrict: string | null;
    extractedAddress: string | null;
    extractedItems: FcOrderItem[];
    extractedNote: string | null;
    buyerIntent: FcBuyerIntent;
    missingFields: string[];
    aiConfidence: number;
    modelUsed: string;
    rawLlmJson: Record<string, unknown> | null;
  }): Promise<FcAiExtractionRecord> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, params.tenantId, async (tx) => {
        const [created] = await tx
          .insert(fcAiExtractions)
          .values({
            tenantId: params.tenantId,
            shopId: params.shopId,
            conversationId: params.conversationId,
            sourceText: params.sourceText,
            extractedName: params.extractedName,
            extractedPhone: params.extractedPhone,
            extractedEmail: params.extractedEmail,
            extractedDistrict: params.extractedDistrict,
            extractedAddress: params.extractedAddress,
            extractedItems: params.extractedItems,
            extractedNote: params.extractedNote,
            buyerIntent: params.buyerIntent,
            missingFields: params.missingFields,
            aiConfidence: params.aiConfidence,
            modelUsed: params.modelUsed,
            rawLlmJson: params.rawLlmJson,
          })
          .returning();
        if (!created) {
          throw new Error('Failed to insert fc_ai_extractions');
        }
        return created as FcAiExtractionRecord;
      }),
    );
  }

  async listAiExtractionsByConversation(
    tenantId: string,
    shopId: string,
    conversationId: string,
  ): Promise<FcAiExtractionRecord[]> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const rows = await tx
          .select()
          .from(fcAiExtractions)
          .where(
            withTenantFilter(
              fcAiExtractions,
              tenantId,
              and(
                eq(fcAiExtractions.shopId, shopId),
                eq(fcAiExtractions.conversationId, conversationId),
              ),
            ),
          )
          .orderBy(desc(fcAiExtractions.createdAt))
          .limit(20);
        return rows as FcAiExtractionRecord[];
      }),
    );
  }

  async listQuickReplies(tenantId: string, shopId: string): Promise<FcQuickReplyRecord[]> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const rows = await tx
          .select()
          .from(fcQuickReplies)
          .where(withTenantFilter(fcQuickReplies, tenantId, eq(fcQuickReplies.shopId, shopId)))
          .orderBy(asc(fcQuickReplies.shortcut));
        return rows as FcQuickReplyRecord[];
      }),
    );
  }

  async upsertQuickReply(params: {
    tenantId: string;
    shopId: string;
    shortcut: string;
    title: string;
    body: string;
  }): Promise<FcQuickReplyRecord> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, params.tenantId, async (tx) => {
        const [saved] = await tx
          .insert(fcQuickReplies)
          .values({
            tenantId: params.tenantId,
            shopId: params.shopId,
            shortcut: params.shortcut.toLowerCase(),
            title: params.title,
            body: params.body,
          })
          .onConflictDoUpdate({
            target: [fcQuickReplies.shopId, fcQuickReplies.shortcut],
            set: { title: params.title, body: params.body },
          })
          .returning();
        if (!saved) {
          throw new Error('Failed to upsert fc_quick_replies');
        }
        return saved as FcQuickReplyRecord;
      }),
    );
  }

  async deleteQuickReply(
    tenantId: string,
    shopId: string,
    quickReplyId: string,
  ): Promise<boolean> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const deleted = await tx
          .delete(fcQuickReplies)
          .where(
            withTenantFilter(
              fcQuickReplies,
              tenantId,
              and(eq(fcQuickReplies.shopId, shopId), eq(fcQuickReplies.id, quickReplyId)),
            ),
          )
          .returning({ id: fcQuickReplies.id });
        return deleted.length > 0;
      }),
    );
  }

  async listProducts(tenantId: string, shopId: string): Promise<FcProductRecord[]> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const rows = await tx
          .select()
          .from(fcProducts)
          .where(withTenantFilter(fcProducts, tenantId, eq(fcProducts.shopId, shopId)))
          .orderBy(asc(fcProducts.name));
        return rows as FcProductRecord[];
      }),
    );
  }

  async createProduct(params: {
    tenantId: string;
    shopId: string;
    sku: string | null;
    name: string;
    variant: string | null;
    unitPriceBdt: number;
    cogsBdt: number;
    isActive: boolean;
  }): Promise<FcProductRecord> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, params.tenantId, async (tx) => {
        const [created] = await tx
          .insert(fcProducts)
          .values({
            tenantId: params.tenantId,
            shopId: params.shopId,
            sku: params.sku,
            name: params.name,
            variant: params.variant,
            unitPriceBdt: params.unitPriceBdt,
            cogsBdt: params.cogsBdt,
            isActive: params.isActive,
          })
          .returning();
        if (!created) {
          throw new Error('Failed to create fc_products');
        }
        return created as FcProductRecord;
      }),
    );
  }

  async updateProduct(params: {
    tenantId: string;
    shopId: string;
    productId: string;
    patch: {
      sku?: string | null;
      name?: string;
      variant?: string | null;
      unitPriceBdt?: number;
      cogsBdt?: number;
      isActive?: boolean;
    };
  }): Promise<FcProductRecord | null> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, params.tenantId, async (tx) => {
        const [updated] = await tx
          .update(fcProducts)
          .set({ ...params.patch, updatedAt: new Date() })
          .where(
            withTenantFilter(
              fcProducts,
              params.tenantId,
              and(eq(fcProducts.shopId, params.shopId), eq(fcProducts.id, params.productId)),
            ),
          )
          .returning();
        return (updated as FcProductRecord | undefined) ?? null;
      }),
    );
  }

  async deleteProduct(tenantId: string, shopId: string, productId: string): Promise<boolean> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const deleted = await tx
          .delete(fcProducts)
          .where(
            withTenantFilter(
              fcProducts,
              tenantId,
              and(eq(fcProducts.shopId, shopId), eq(fcProducts.id, productId)),
            ),
          )
          .returning({ id: fcProducts.id });
        return deleted.length > 0;
      }),
    );
  }

  async listActiveCatalogHints(
    tenantId: string,
    shopId: string,
    siteId: string | null,
  ): Promise<CatalogItemHint[]> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const productRows = await tx
          .select()
          .from(fcProducts)
          .where(
            withTenantFilter(
              fcProducts,
              tenantId,
              and(eq(fcProducts.shopId, shopId), eq(fcProducts.isActive, true)),
            ),
          )
          .orderBy(asc(fcProducts.name))
          .limit(50);

        const hints: CatalogItemHint[] = productRows.map((p) => ({
          id: p.id,
          sku: p.sku,
          name: p.name,
          variant: p.variant,
          unitPriceBdt: p.unitPriceBdt,
          cogsBdt: p.cogsBdt,
          source: 'fc_product',
        }));

        if (siteId) {
          const catRows = await tx
            .select({ id: categories.id, name: categories.name })
            .from(categories)
            .where(withTenantFilter(categories, tenantId, eq(categories.siteId, siteId)))
            .orderBy(asc(categories.sortOrder))
            .limit(30);
          for (const cat of catRows) {
            hints.push({
              id: cat.id,
              sku: null,
              name: cat.name,
              variant: null,
              unitPriceBdt: 0,
              cogsBdt: 0,
              source: 'cms_category',
            });
          }
        }

        return hints;
      }),
    );
  }
}

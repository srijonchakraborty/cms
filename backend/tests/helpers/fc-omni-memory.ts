import crypto from 'node:crypto';
import type {
  FcChannelPlatform,
  FcConversationStatus,
  FcInboundEventSource,
  FcMessageDirection,
  FcMessageSenderType,
  FcMessageType,
  FcOrderStatus,
} from '../../src/db/types.js';
import type { CatalogItemHint } from '../../src/modules/fcommerce/cms-catalog.adapter.js';
import type {
  FcAiExtractionRecord,
  FcChannelConnectionRecord,
  FcConversationRecord,
  FcInboundEventRecord,
  FcMessageRecord,
  FcOmnichannelRepository,
  FcProductRecord,
  FcQuickReplyRecord,
} from '../../src/modules/fcommerce/fc-omnichannel.repository.js';
import type {
  FcCourierAccountRecord,
  FcCustomerRecord,
  FcFraudScoreCacheRecord,
  FcOrderRecord,
  FcPayoutRecord,
  FcShopMemberRecord,
  FcShopRecord,
  FcSubscriptionRecord,
  FcTenantUserSummary,
  FcWebsiteSubmissionItem,
  FcommerceRepository,
} from '../../src/modules/fcommerce/fcommerce.repository.js';

export class MemoryOmniFcBaseStore implements FcommerceRepository {
  shops = new Map<string, FcShopRecord>();
  members = new Map<string, FcShopMemberRecord>();
  couriers = new Map<string, FcCourierAccountRecord>();
  customers = new Map<string, FcCustomerRecord>();
  fraudCache = new Map<string, FcFraudScoreCacheRecord>();
  orders = new Map<string, FcOrderRecord>();

  async siteExistsForTenant(): Promise<boolean> {
    return true;
  }
  async findTenantUserById(): Promise<FcTenantUserSummary | null> {
    return null;
  }
  async findShopByTenant(tenantId: string): Promise<FcShopRecord | null> {
    for (const s of this.shops.values()) {
      if (s.tenantId === tenantId) return { ...s };
    }
    return null;
  }
  async createShop(
    params: Parameters<FcommerceRepository['createShop']>[0],
  ): Promise<FcShopRecord> {
    const now = new Date();
    const s: FcShopRecord = {
      id: crypto.randomUUID(),
      tenantId: params.tenantId,
      siteId: params.siteId,
      ownerCmsUserId: params.ownerCmsUserId,
      name: params.name,
      dhakaFeeBdt: params.dhakaFeeBdt,
      outsideFeeBdt: params.outsideFeeBdt,
      dupWindowHours: params.dupWindowHours,
      orderMode: params.orderMode ?? 'assisted',
      autoFraudCheck: params.autoFraudCheck ?? true,
      plan: 'trial',
      trialEndsAt: params.trialEndsAt,
      subscriptionEnds: null,
      createdAt: now,
      updatedAt: now,
    };
    this.shops.set(s.id, s);
    return { ...s };
  }
  async updateShop(
    tenantId: string,
    shopId: string,
    _actorUserId: string,
    patch: Parameters<FcommerceRepository['updateShop']>[3],
  ): Promise<FcShopRecord | null> {
    const s = this.shops.get(shopId);
    if (!s || s.tenantId !== tenantId) return null;
    const updated: FcShopRecord = { ...s, ...patch, updatedAt: new Date() };
    this.shops.set(shopId, updated);
    return { ...updated };
  }
  async findShopMember(): Promise<FcShopMemberRecord | null> {
    return null;
  }
  async listShopMembers(): Promise<FcShopMemberRecord[]> {
    return [];
  }
  async upsertShopMember(): Promise<FcShopMemberRecord> {
    throw new Error('Unused');
  }
  async findCourierAccount(
    tenantId: string,
    shopId: string,
    provider: string,
  ): Promise<FcCourierAccountRecord | null> {
    const c = this.couriers.get(`${shopId}:${provider}`);
    return c && c.tenantId === tenantId ? { ...c } : null;
  }
  async upsertCourierKeys(
    params: Parameters<FcommerceRepository['upsertCourierKeys']>[0],
  ): Promise<FcCourierAccountRecord> {
    const key = `${params.shopId}:${params.provider}`;
    const c: FcCourierAccountRecord = {
      id: crypto.randomUUID(),
      tenantId: params.tenantId,
      shopId: params.shopId,
      provider: params.provider,
      apiKeyEnc: params.apiKeyEnc,
      secretKeyEnc: params.secretKeyEnc,
      webhookTokenHash: null,
      authErrorCount: 0,
      lastAuthErrorAt: null,
      isValid: true,
      updatedAt: new Date(),
    };
    this.couriers.set(key, c);
    return { ...c };
  }
  async updateWebhookTokenHash(): Promise<FcCourierAccountRecord | null> {
    return null;
  }
  async upsertCustomerForOrder(
    params: Parameters<FcommerceRepository['upsertCustomerForOrder']>[0],
  ): Promise<FcCustomerRecord> {
    const key = `${params.shopId}:${params.phoneNormalized}`;
    const existing = this.customers.get(key);
    const now = new Date();
    const rec: FcCustomerRecord = existing
      ? {
          ...existing,
          name: params.name,
          email: params.email ?? existing.email ?? null,
          ownTotalOrders: existing.ownTotalOrders + 1,
          updatedAt: now,
        }
      : {
          id: crypto.randomUUID(),
          tenantId: params.tenantId,
          shopId: params.shopId,
          phoneNormalized: params.phoneNormalized,
          name: params.name,
          email: params.email ?? null,
          defaultDistrict: params.district,
          defaultAddress: params.address,
          ownTotalOrders: 1,
          ownDelivered: 0,
          ownReturned: 0,
          createdAt: now,
          updatedAt: now,
        };
    this.customers.set(key, rec);
    return { ...rec };
  }
  async findRecentOrderByPhone(
    tenantId: string,
    shopId: string,
    phoneNormalized: string,
    sinceDate: Date,
  ): Promise<FcOrderRecord | null> {
    for (const o of this.orders.values()) {
      if (
        o.tenantId === tenantId &&
        o.shopId === shopId &&
        o.recipientPhone === phoneNormalized &&
        o.createdAt >= sinceDate
      ) {
        return { ...o };
      }
    }
    return null;
  }
  async createOrder(
    params: Parameters<FcommerceRepository['createOrder']>[0],
  ): Promise<FcOrderRecord> {
    const now = new Date();
    const o: FcOrderRecord = {
      id: crypto.randomUUID(),
      tenantId: params.tenantId,
      shopId: params.shopId,
      sourceSubmissionId: params.sourceSubmissionId,
      conversationId: params.conversationId ?? null,
      aiExtractionId: params.aiExtractionId ?? null,
      invoiceCode: params.invoiceCode,
      customerId: params.customerId,
      placedVia: params.placedVia ?? 'manual',
      createdByUserId: params.createdByUserId,
      approvedByUserId: null,
      rawMessage: params.rawMessage,
      recipientName: params.recipientName,
      recipientPhone: params.recipientPhone,
      recipientEmail: params.recipientEmail ?? null,
      district: params.district,
      recipientAddress: params.recipientAddress,
      deliveryZone: params.deliveryZone,
      itemsJson: params.itemsJson,
      subtotalBdt: params.subtotalBdt,
      deliveryChargeBdt: params.deliveryChargeBdt,
      advancePaidBdt: params.advancePaidBdt,
      advanceTrxId: params.advanceTrxId,
      advanceVerified: params.advanceVerified,
      codAmountBdt: params.codAmountBdt,
      cogsBdt: params.cogsBdt,
      aiConfidence: params.aiConfidence ?? null,
      fraudScoreSnapshot: params.fraudScoreSnapshot ?? null,
      riskLevelSnapshot: params.riskLevelSnapshot ?? null,
      riskReasonsJson: params.riskReasonsJson ?? null,
      riskOverrideNote: null,
      status: params.status ?? 'draft',
      consignmentId: null,
      trackingCode: null,
      courierStatus: null,
      courierFeeBdt: 0,
      returnFeeBdt: 0,
      codFeeBdt: 0,
      bookedAt: null,
      deliveredAt: null,
      returnedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.orders.set(o.id, o);
    return { ...o };
  }
  async listOrders(tenantId: string, shopId: string): Promise<FcOrderRecord[]> {
    return [...this.orders.values()].filter((o) => o.tenantId === tenantId && o.shopId === shopId);
  }
  async findOrderById(
    tenantId: string,
    shopId: string,
    orderId: string,
  ): Promise<FcOrderRecord | null> {
    const o = this.orders.get(orderId);
    return o && o.tenantId === tenantId && o.shopId === shopId ? { ...o } : null;
  }
  async updateOrderAdvance(): Promise<FcOrderRecord | null> {
    return null;
  }
  async listWebsiteOrderSubmissions(): Promise<FcWebsiteSubmissionItem[]> {
    return [];
  }
  async findCustomerByPhone(
    tenantId: string,
    shopId: string,
    phoneNormalized: string,
  ): Promise<FcCustomerRecord | null> {
    const c = this.customers.get(`${shopId}:${phoneNormalized}`);
    return c && c.tenantId === tenantId ? { ...c } : null;
  }
  async findFraudCache(
    tenantId: string,
    shopId: string,
    phoneNormalized: string,
  ): Promise<FcFraudScoreCacheRecord | null> {
    const f = this.fraudCache.get(`${shopId}:${phoneNormalized}`);
    return f && f.tenantId === tenantId ? { ...f } : null;
  }
  async upsertFraudCache(
    params: Parameters<FcommerceRepository['upsertFraudCache']>[0],
  ): Promise<FcFraudScoreCacheRecord> {
    const rec: FcFraudScoreCacheRecord = { id: crypto.randomUUID(), ...params };
    this.fraudCache.set(`${params.shopId}:${params.phoneNormalized}`, rec);
    return { ...rec };
  }
  async recordCourierAuthError(): Promise<FcCourierAccountRecord | null> {
    return null;
  }
  async resetCourierAuthErrors(): Promise<void> {}
  async markOrderBooked(
    params: Parameters<FcommerceRepository['markOrderBooked']>[0],
  ): Promise<FcOrderRecord | null> {
    const o = this.orders.get(params.orderId);
    if (!o || o.tenantId !== params.tenantId || o.shopId !== params.shopId) return null;
    const updated: FcOrderRecord = {
      ...o,
      status: 'booked',
      consignmentId: params.consignmentId,
      trackingCode: params.trackingCode,
      courierStatus: params.courierStatus,
      fraudScoreSnapshot: params.fraudScoreSnapshot ?? null,
      riskLevelSnapshot: params.riskLevelSnapshot,
      riskReasonsJson: params.riskReasonsJson ?? null,
      riskOverrideNote: params.riskOverrideNote,
      approvedByUserId: params.actorUserId,
      bookedAt: new Date(),
      updatedAt: new Date(),
    };
    this.orders.set(o.id, updated);
    return { ...updated };
  }
  async syncOrderCourierStatus(params: {
    tenantId: string;
    shopId: string;
    orderId: string;
    consignmentId: string | null;
    trackingCode: string | null;
    courierStatus: string;
    mappedStatus: FcOrderStatus | null;
  }): Promise<FcOrderRecord | null> {
    const o = this.orders.get(params.orderId);
    if (!o || o.tenantId !== params.tenantId || o.shopId !== params.shopId) return null;
    const updated: FcOrderRecord = {
      ...o,
      status: params.mappedStatus ?? o.status,
      consignmentId: params.consignmentId ?? o.consignmentId,
      trackingCode: params.trackingCode ?? o.trackingCode,
      courierStatus: params.courierStatus,
      updatedAt: new Date(),
    };
    this.orders.set(o.id, updated);
    return { ...updated };
  }
  async findCourierAccountByShopForWebhook(): Promise<FcCourierAccountRecord | null> {
    return null;
  }
  async recordAndApplyWebhookEvent(): Promise<{
    duplicate: boolean;
    updatedOrderId: string | null;
  }> {
    return { duplicate: false, updatedOrderId: null };
  }
  async listPayouts(): Promise<FcPayoutRecord[]> {
    return [];
  }
  async upsertPayout(): Promise<FcPayoutRecord> {
    throw new Error('Unused');
  }
  async createSubscriptionRequest(): Promise<FcSubscriptionRecord> {
    throw new Error('Unused');
  }
  async listSubscriptionsByShop(): Promise<FcSubscriptionRecord[]> {
    return [];
  }
  async listAllSubscriptionsForAdmin(): Promise<FcSubscriptionRecord[]> {
    return [];
  }
  async reviewSubscriptionForAdmin(): Promise<FcSubscriptionRecord | null> {
    return null;
  }
  async findPublicOrderByInvoice(): Promise<null> {
    return null;
  }
}

export class MemoryOmnichannelStore implements FcOmnichannelRepository {
  channels = new Map<string, FcChannelConnectionRecord>();
  inboundEvents = new Map<string, FcInboundEventRecord>();
  conversations = new Map<string, FcConversationRecord>();
  messages = new Map<string, FcMessageRecord>();
  extractions = new Map<string, FcAiExtractionRecord>();
  quickReplies = new Map<string, FcQuickReplyRecord>();
  products = new Map<string, FcProductRecord>();

  constructor(private readonly fcStore: MemoryOmniFcBaseStore) {}

  async listChannels(tenantId: string, shopId: string): Promise<FcChannelConnectionRecord[]> {
    return [...this.channels.values()].filter(
      (c) => c.tenantId === tenantId && c.shopId === shopId,
    );
  }
  async findChannelById(
    tenantId: string,
    shopId: string,
    channelId: string,
  ): Promise<FcChannelConnectionRecord | null> {
    const c = this.channels.get(channelId);
    return c && c.tenantId === tenantId && c.shopId === shopId ? { ...c } : null;
  }
  async findChannelByPageIdForWebhook(pageId: string): Promise<FcChannelConnectionRecord | null> {
    for (const c of this.channels.values()) {
      if (c.pageId === pageId) return { ...c };
    }
    return null;
  }
  async upsertChannel(
    params: Parameters<FcOmnichannelRepository['upsertChannel']>[0],
  ): Promise<FcChannelConnectionRecord> {
    const now = new Date();
    const existing = [...this.channels.values()].find(
      (c) =>
        c.shopId === params.shopId &&
        c.platform === params.platform &&
        c.pageId === params.pageId,
    );
    const rec: FcChannelConnectionRecord = existing
      ? { ...existing, ...params, updatedAt: now }
      : {
          id: crypto.randomUUID(),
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
          lastWebhookAt: null,
          lastError: params.lastError ?? null,
          connectedAt: now,
          updatedAt: now,
        };
    this.channels.set(rec.id, rec);
    return { ...rec };
  }
  async updateChannelHealth(
    params: Parameters<FcOmnichannelRepository['updateChannelHealth']>[0],
  ): Promise<FcChannelConnectionRecord | null> {
    const c = this.channels.get(params.channelId);
    if (!c || c.tenantId !== params.tenantId || c.shopId !== params.shopId) return null;
    const updated: FcChannelConnectionRecord = {
      ...c,
      tokenStatus: params.tokenStatus,
      lastError: params.lastError ?? null,
      updatedAt: new Date(),
    };
    this.channels.set(c.id, updated);
    return { ...updated };
  }
  async findShopByIdForWorker(tenantId: string, shopId: string): Promise<FcShopRecord | null> {
    const s = this.fcStore.shops.get(shopId);
    return s && s.tenantId === tenantId ? { ...s } : null;
  }
  async findActiveOrderByConversation(
    tenantId: string,
    shopId: string,
    conversationId: string,
  ): Promise<FcOrderRecord | null> {
    for (const o of this.fcStore.orders.values()) {
      if (
        o.tenantId === tenantId &&
        o.shopId === shopId &&
        o.conversationId === conversationId &&
        o.status !== 'cancelled'
      ) {
        return { ...o };
      }
    }
    return null;
  }
  async anonymizeSenderData(senderPsid: string): Promise<number> {
    let count = 0;
    for (const [id, c] of this.conversations.entries()) {
      if (c.senderPsid === senderPsid) {
        count += 1;
        this.conversations.set(id, { ...c, customerName: 'Deleted User', lastMessagePreview: '[deleted]' });
        for (const [mid, m] of this.messages.entries()) {
          if (m.conversationId === id) {
            this.messages.set(mid, { ...m, body: '[deleted]', attachmentsJson: null });
          }
        }
      }
    }
    return count;
  }
  async enqueueInboundEvent(params: {
    tenantId: string;
    shopId: string | null;
    source: FcInboundEventSource;
    dedupeKey: string;
    payload: Record<string, unknown>;
  }): Promise<{ enqueued: boolean; duplicate: boolean; event: FcInboundEventRecord | null }> {
    for (const e of this.inboundEvents.values()) {
      if (e.dedupeKey === params.dedupeKey) {
        return { enqueued: false, duplicate: true, event: null };
      }
    }
    const rec: FcInboundEventRecord = {
      id: crypto.randomUUID(),
      tenantId: params.tenantId,
      shopId: params.shopId,
      source: params.source,
      dedupeKey: params.dedupeKey,
      payload: params.payload,
      status: 'pending',
      retryCount: 0,
      nextRetryAt: new Date(),
      errorMsg: null,
      receivedAt: new Date(),
      processedAt: null,
    };
    this.inboundEvents.set(rec.id, rec);
    return { enqueued: true, duplicate: false, event: { ...rec } };
  }
  async claimPendingInboundEvents(limit: number): Promise<FcInboundEventRecord[]> {
    const now = new Date();
    const list: FcInboundEventRecord[] = [];
    for (const e of this.inboundEvents.values()) {
      if (e.status === 'pending' && e.nextRetryAt <= now) {
        const updated: FcInboundEventRecord = { ...e, status: 'processing' };
        this.inboundEvents.set(e.id, updated);
        list.push({ ...updated });
        if (list.length >= limit) break;
      }
    }
    return list;
  }
  async markInboundEventDone(_tenantId: string, eventId: string): Promise<void> {
    const e = this.inboundEvents.get(eventId);
    if (e) {
      this.inboundEvents.set(eventId, { ...e, status: 'done', processedAt: new Date() });
    }
  }
  async markInboundEventFailed(
    params: Parameters<FcOmnichannelRepository['markInboundEventFailed']>[0],
  ): Promise<void> {
    const e = this.inboundEvents.get(params.eventId);
    if (e) {
      this.inboundEvents.set(params.eventId, {
        ...e,
        status: params.terminal ? 'failed' : 'pending',
        retryCount: params.retryCount,
        nextRetryAt: params.nextRetryAt,
        errorMsg: params.errorMsg,
      });
    }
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
    const windowExpiresAt = new Date(
      params.receivedAt.getTime() + (params.referralSourceJson ? 7 : 1) * 24 * 60 * 60 * 1000,
    );
    let convo = [...this.conversations.values()].find(
      (c) => c.channelId === params.channelId && c.senderPsid === params.senderPsid,
    );
    if (convo) {
      convo = {
        ...convo,
        lastMessagePreview: (params.body ?? '').slice(0, 140),
        lastMessageAt: params.receivedAt,
        lastCustomerMsgAt: params.receivedAt,
        windowExpiresAt,
        unreadCount: convo.unreadCount + 1,
        updatedAt: new Date(),
      };
      this.conversations.set(convo.id, convo);
    } else {
      convo = {
        id: crypto.randomUUID(),
        tenantId: params.tenantId,
        shopId: params.shopId,
        channelId: params.channelId,
        platform: params.platform,
        senderPsid: params.senderPsid,
        customerName: params.customerName ?? null,
        referralSourceJson: params.referralSourceJson ?? null,
        lastMessagePreview: (params.body ?? '').slice(0, 140),
        lastMessageAt: params.receivedAt,
        lastCustomerMsgAt: params.receivedAt,
        windowExpiresAt,
        unreadCount: 1,
        assignedUserId: null,
        latestExtractionId: null,
        status: 'open',
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      this.conversations.set(convo.id, convo);
    }

    const dup = [...this.messages.values()].find((m) => m.metaMid === params.metaMid);
    if (dup) {
      return { conversation: { ...convo }, message: { ...dup }, duplicateMessage: true };
    }

    const msg: FcMessageRecord = {
      id: crypto.randomUUID(),
      tenantId: params.tenantId,
      shopId: params.shopId,
      conversationId: convo.id,
      metaMid: params.metaMid,
      direction: 'inbound' as FcMessageDirection,
      senderType: 'customer' as FcMessageSenderType,
      sentByUserId: null,
      messageType: params.messageType,
      body: params.body,
      attachmentsJson: params.attachmentsJson,
      createdAt: params.receivedAt,
    };
    this.messages.set(msg.id, msg);
    return { conversation: { ...convo }, message: { ...msg }, duplicateMessage: false };
  }
  async listConversations(tenantId: string, shopId: string): Promise<FcConversationRecord[]> {
    return [...this.conversations.values()].filter(
      (c) => c.tenantId === tenantId && c.shopId === shopId,
    );
  }
  async findConversationById(
    tenantId: string,
    shopId: string,
    conversationId: string,
  ): Promise<FcConversationRecord | null> {
    const c = this.conversations.get(conversationId);
    return c && c.tenantId === tenantId && c.shopId === shopId ? { ...c } : null;
  }
  async listMessages(
    tenantId: string,
    shopId: string,
    conversationId: string,
  ): Promise<FcMessageRecord[]> {
    return [...this.messages.values()].filter(
      (m) => m.tenantId === tenantId && m.shopId === shopId && m.conversationId === conversationId,
    );
  }
  async recordOutboundMessage(
    params: Parameters<FcOmnichannelRepository['recordOutboundMessage']>[0],
  ): Promise<FcMessageRecord> {
    const msg: FcMessageRecord = {
      id: crypto.randomUUID(),
      tenantId: params.tenantId,
      shopId: params.shopId,
      conversationId: params.conversationId,
      metaMid: params.metaMid,
      direction: 'outbound',
      senderType: params.senderType,
      sentByUserId: params.sentByUserId,
      messageType: 'text',
      body: params.body,
      attachmentsJson: null,
      createdAt: new Date(),
    };
    this.messages.set(msg.id, msg);
    return { ...msg };
  }
  async updateConversationStatus(params: {
    tenantId: string;
    shopId: string;
    conversationId: string;
    status: FcConversationStatus;
    assignedUserId?: string | null;
  }): Promise<FcConversationRecord | null> {
    const c = this.conversations.get(params.conversationId);
    if (!c || c.tenantId !== params.tenantId || c.shopId !== params.shopId) return null;
    const updated: FcConversationRecord = {
      ...c,
      status: params.status,
      ...(params.assignedUserId !== undefined ? { assignedUserId: params.assignedUserId } : {}),
      updatedAt: new Date(),
    };
    this.conversations.set(c.id, updated);
    return { ...updated };
  }
  async setConversationLatestExtraction(
    params: Parameters<FcOmnichannelRepository['setConversationLatestExtraction']>[0],
  ): Promise<void> {
    const c = this.conversations.get(params.conversationId);
    if (c && c.tenantId === params.tenantId && c.shopId === params.shopId) {
      this.conversations.set(c.id, {
        ...c,
        latestExtractionId: params.extractionId,
        ...(params.nextStatus ? { status: params.nextStatus } : {}),
      });
    }
  }
  async createAiExtraction(
    params: Parameters<FcOmnichannelRepository['createAiExtraction']>[0],
  ): Promise<FcAiExtractionRecord> {
    const rec: FcAiExtractionRecord = {
      id: crypto.randomUUID(),
      ...params,
      createdAt: new Date(),
    };
    this.extractions.set(rec.id, rec);
    return { ...rec };
  }
  async listAiExtractionsByConversation(
    tenantId: string,
    shopId: string,
    conversationId: string,
  ): Promise<FcAiExtractionRecord[]> {
    return [...this.extractions.values()].filter(
      (e) =>
        e.tenantId === tenantId && e.shopId === shopId && e.conversationId === conversationId,
    );
  }
  async listQuickReplies(tenantId: string, shopId: string): Promise<FcQuickReplyRecord[]> {
    return [...this.quickReplies.values()].filter(
      (q) => q.tenantId === tenantId && q.shopId === shopId,
    );
  }
  async upsertQuickReply(
    params: Parameters<FcOmnichannelRepository['upsertQuickReply']>[0],
  ): Promise<FcQuickReplyRecord> {
    const rec: FcQuickReplyRecord = {
      id: crypto.randomUUID(),
      tenantId: params.tenantId,
      shopId: params.shopId,
      shortcut: params.shortcut.toLowerCase(),
      title: params.title,
      body: params.body,
      createdAt: new Date(),
    };
    this.quickReplies.set(rec.id, rec);
    return { ...rec };
  }
  async deleteQuickReply(
    tenantId: string,
    shopId: string,
    quickReplyId: string,
  ): Promise<boolean> {
    const q = this.quickReplies.get(quickReplyId);
    if (!q || q.tenantId !== tenantId || q.shopId !== shopId) return false;
    this.quickReplies.delete(quickReplyId);
    return true;
  }
  async listProducts(tenantId: string, shopId: string): Promise<FcProductRecord[]> {
    return [...this.products.values()].filter(
      (p) => p.tenantId === tenantId && p.shopId === shopId,
    );
  }
  async createProduct(
    params: Parameters<FcOmnichannelRepository['createProduct']>[0],
  ): Promise<FcProductRecord> {
    const now = new Date();
    const rec: FcProductRecord = {
      id: crypto.randomUUID(),
      ...params,
      createdAt: now,
      updatedAt: now,
    };
    this.products.set(rec.id, rec);
    return { ...rec };
  }
  async updateProduct(
    params: Parameters<FcOmnichannelRepository['updateProduct']>[0],
  ): Promise<FcProductRecord | null> {
    const p = this.products.get(params.productId);
    if (!p || p.tenantId !== params.tenantId || p.shopId !== params.shopId) return null;
    const updated: FcProductRecord = { ...p, ...params.patch, updatedAt: new Date() };
    this.products.set(p.id, updated);
    return { ...updated };
  }
  async deleteProduct(tenantId: string, shopId: string, productId: string): Promise<boolean> {
    const p = this.products.get(productId);
    if (!p || p.tenantId !== tenantId || p.shopId !== shopId) return false;
    this.products.delete(productId);
    return true;
  }
  async listActiveCatalogHints(tenantId: string, shopId: string): Promise<CatalogItemHint[]> {
    return [...this.products.values()]
      .filter((p) => p.tenantId === tenantId && p.shopId === shopId && p.isActive)
      .map((p) => ({
        id: p.id,
        sku: p.sku,
        name: p.name,
        variant: p.variant,
        unitPriceBdt: p.unitPriceBdt,
        cogsBdt: p.cogsBdt,
        source: 'fc_product' as const,
      }));
  }
}

import { and, asc, desc, eq, gte, ilike, isNull, or, sql } from 'drizzle-orm';
import { withDbRetry, type Database } from '../../db/client.js';
import {
  auditLogs,
  fcCourierAccounts,
  fcCustomers,
  fcFraudScoreCache,
  fcOrders,
  fcPayouts,
  fcShopMembers,
  fcShops,
  fcSubscriptions,
  fcWebhookEvents,
  formSubmissions,
  sites,
  tenants,
  users,
} from '../../db/schema.js';
import { withTenantFilter, withTenantTransaction } from '../../db/tenant-scope.js';
import type {
  FcDeliveryZone,
  FcMemberRole,
  FcOrderItem,
  FcOrderMode,
  FcOrderPlacedVia,
  FcOrderStatus,
  FcRiskLevel,
  FcShopPlan,
  FcSubscriptionStatus,
} from '../../db/types.js';

export interface FcShopRecord {
  id: string;
  tenantId: string;
  siteId: string | null;
  ownerCmsUserId: string;
  name: string;
  dhakaFeeBdt: number;
  outsideFeeBdt: number;
  dupWindowHours: number;
  orderMode?: FcOrderMode;
  autoFraudCheck?: boolean;
  plan: FcShopPlan;
  trialEndsAt: Date;
  subscriptionEnds: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface FcShopMemberRecord {
  id: string;
  tenantId: string;
  shopId: string;
  cmsUserId: string;
  displayName: string;
  role: FcMemberRole;
  isActive: boolean;
  createdAt: Date;
}

export interface FcCourierAccountRecord {
  id: string;
  tenantId: string;
  shopId: string;
  provider: string;
  apiKeyEnc: string;
  secretKeyEnc: string;
  webhookTokenHash: string | null;
  authErrorCount: number;
  lastAuthErrorAt: Date | null;
  isValid: boolean;
  updatedAt: Date;
}

export interface FcTenantUserSummary {
  id: string;
  email: string;
  role: string;
  isActive: boolean;
}

export interface FcCustomerRecord {
  id: string;
  tenantId: string;
  shopId: string;
  phoneNormalized: string;
  name: string | null;
  email?: string | null;
  defaultDistrict: string | null;
  defaultAddress: string | null;
  ownTotalOrders: number;
  ownDelivered: number;
  ownReturned: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface FcOrderRecord {
  id: string;
  tenantId: string;
  shopId: string;
  sourceSubmissionId: string | null;
  conversationId?: string | null;
  aiExtractionId?: string | null;
  invoiceCode: string;
  customerId: string;
  placedVia?: FcOrderPlacedVia;
  createdByUserId: string | null;
  approvedByUserId: string | null;
  rawMessage: string | null;
  recipientName: string;
  recipientPhone: string;
  recipientEmail?: string | null;
  district: string | null;
  recipientAddress: string;
  deliveryZone: FcDeliveryZone;
  itemsJson: FcOrderItem[];
  subtotalBdt: number;
  deliveryChargeBdt: number;
  advancePaidBdt: number;
  advanceTrxId: string | null;
  advanceVerified: boolean;
  codAmountBdt: number;
  cogsBdt: number;
  aiConfidence?: number | null;
  fraudScoreSnapshot?: number | null;
  riskLevelSnapshot: FcRiskLevel | null;
  riskReasonsJson?: string[] | null;
  riskOverrideNote: string | null;
  status: FcOrderStatus;
  consignmentId: string | null;
  trackingCode: string | null;
  courierStatus: string | null;
  courierFeeBdt: number;
  returnFeeBdt: number;
  codFeeBdt: number;
  bookedAt: Date | null;
  deliveredAt: Date | null;
  returnedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface FcWebsiteSubmissionItem {
  id: string;
  siteId: string;
  formKey: string;
  data: Record<string, unknown>;
  createdAt: Date;
  alreadyImportedOrderId: string | null;
}

export interface FcFraudScoreCacheRecord {
  id: string;
  tenantId: string;
  shopId: string;
  phoneNormalized: string;
  score: number | null;
  riskLevel: FcRiskLevel;
  deliveryRatio: number | null;
  returnRatio: number | null;
  cancellationRatio: number | null;
  volumeBand: string | null;
  rawResponse: Record<string, unknown> | null;
  checkedAt: Date;
  expiresAt: Date;
}

export interface FcPayoutRecord {
  id: string;
  tenantId: string;
  shopId: string;
  provider: string;
  externalPaymentId: string;
  payoutDate: string | null;
  expectedBdt: number;
  receivedBdt: number;
  discrepancyBdt: number;
  status: string;
  rawPayload: Record<string, unknown> | null;
  syncedAt: Date;
}

export interface FcSubscriptionRecord {
  id: string;
  tenantId: string;
  shopId: string;
  plan: FcShopPlan;
  amountBdt: number;
  method: 'bkash' | 'nagad';
  trxId: string;
  status: FcSubscriptionStatus;
  reviewedByUserId: string | null;
  periodEnd: Date | null;
  createdAt: Date;
}

export interface FcommerceRepository {
  siteExistsForTenant(tenantId: string, siteId: string): Promise<boolean>;
  findTenantUserById(tenantId: string, userId: string): Promise<FcTenantUserSummary | null>;
  findShopByTenant(tenantId: string): Promise<FcShopRecord | null>;
  createShop(params: {
    tenantId: string;
    siteId: string | null;
    ownerCmsUserId: string;
    name: string;
    dhakaFeeBdt: number;
    outsideFeeBdt: number;
    dupWindowHours: number;
    orderMode?: FcOrderMode;
    autoFraudCheck?: boolean;
    trialEndsAt: Date;
  }): Promise<FcShopRecord>;
  updateShop(
    tenantId: string,
    shopId: string,
    actorUserId: string,
    patch: {
      name?: string;
      siteId?: string | null;
      dhakaFeeBdt?: number;
      outsideFeeBdt?: number;
      dupWindowHours?: number;
      orderMode?: FcOrderMode;
      autoFraudCheck?: boolean;
    },
  ): Promise<FcShopRecord | null>;
  findShopMember(
    tenantId: string,
    shopId: string,
    cmsUserId: string,
  ): Promise<FcShopMemberRecord | null>;
  listShopMembers(tenantId: string, shopId: string): Promise<FcShopMemberRecord[]>;
  upsertShopMember(params: {
    tenantId: string;
    shopId: string;
    actorUserId: string;
    cmsUserId: string;
    displayName: string;
    role: FcMemberRole;
    isActive: boolean;
  }): Promise<FcShopMemberRecord>;
  findCourierAccount(
    tenantId: string,
    shopId: string,
    provider: string,
  ): Promise<FcCourierAccountRecord | null>;
  upsertCourierKeys(params: {
    tenantId: string;
    shopId: string;
    actorUserId: string;
    provider: string;
    apiKeyEnc: string;
    secretKeyEnc: string;
  }): Promise<FcCourierAccountRecord>;
  updateWebhookTokenHash(params: {
    tenantId: string;
    shopId: string;
    actorUserId: string;
    provider: string;
    webhookTokenHash: string;
  }): Promise<FcCourierAccountRecord | null>;
  upsertCustomerForOrder(params: {
    tenantId: string;
    shopId: string;
    phoneNormalized: string;
    name: string;
    email?: string | null;
    district: string | null;
    address: string;
  }): Promise<FcCustomerRecord>;
  findRecentOrderByPhone(
    tenantId: string,
    shopId: string,
    phoneNormalized: string,
    sinceDate: Date,
  ): Promise<FcOrderRecord | null>;
  createOrder(params: {
    tenantId: string;
    shopId: string;
    sourceSubmissionId: string | null;
    conversationId?: string | null;
    aiExtractionId?: string | null;
    invoiceCode: string;
    customerId: string;
    placedVia?: FcOrderPlacedVia;
    createdByUserId: string | null;
    rawMessage: string | null;
    recipientName: string;
    recipientPhone: string;
    recipientEmail?: string | null;
    district: string | null;
    recipientAddress: string;
    deliveryZone: FcDeliveryZone;
    itemsJson: FcOrderItem[];
    subtotalBdt: number;
    deliveryChargeBdt: number;
    advancePaidBdt: number;
    advanceTrxId: string | null;
    advanceVerified: boolean;
    codAmountBdt: number;
    cogsBdt: number;
    aiConfidence?: number | null;
    fraudScoreSnapshot?: number | null;
    riskLevelSnapshot?: FcRiskLevel | null;
    riskReasonsJson?: string[] | null;
    status?: FcOrderStatus;
  }): Promise<FcOrderRecord>;
  listOrders(
    tenantId: string,
    shopId: string,
    filter: { status?: string; q?: string; limit?: number },
  ): Promise<FcOrderRecord[]>;
  findOrderById(tenantId: string, shopId: string, orderId: string): Promise<FcOrderRecord | null>;
  updateOrderAdvance(params: {
    tenantId: string;
    shopId: string;
    orderId: string;
    actorUserId: string;
    advancePaidBdt: number;
    advanceTrxId: string;
    advanceVerified: boolean;
    codAmountBdt: number;
  }): Promise<FcOrderRecord | null>;
  listWebsiteOrderSubmissions(
    tenantId: string,
    shopId: string,
    siteId: string | null,
  ): Promise<FcWebsiteSubmissionItem[]>;
  findCustomerByPhone(
    tenantId: string,
    shopId: string,
    phoneNormalized: string,
  ): Promise<FcCustomerRecord | null>;
  findFraudCache(
    tenantId: string,
    shopId: string,
    phoneNormalized: string,
  ): Promise<FcFraudScoreCacheRecord | null>;
  upsertFraudCache(params: {
    tenantId: string;
    shopId: string;
    phoneNormalized: string;
    score: number | null;
    riskLevel: FcRiskLevel;
    deliveryRatio: number | null;
    returnRatio: number | null;
    cancellationRatio: number | null;
    volumeBand: string | null;
    rawResponse: Record<string, unknown>;
    checkedAt: Date;
    expiresAt: Date;
  }): Promise<FcFraudScoreCacheRecord>;
  recordCourierAuthError(
    tenantId: string,
    accountId: string,
    strikeLimit: number,
  ): Promise<FcCourierAccountRecord | null>;
  resetCourierAuthErrors(tenantId: string, accountId: string): Promise<void>;
  markOrderBooked(params: {
    tenantId: string;
    shopId: string;
    orderId: string;
    actorUserId: string | null;
    consignmentId: string;
    trackingCode: string;
    courierStatus: string;
    fraudScoreSnapshot?: number | null;
    riskLevelSnapshot: FcRiskLevel;
    riskReasonsJson?: string[] | null;
    riskOverrideNote: string | null;
  }): Promise<FcOrderRecord | null>;
  syncOrderCourierStatus?(params: {
    tenantId: string;
    shopId: string;
    orderId: string;
    consignmentId: string | null;
    trackingCode: string | null;
    courierStatus: string;
    mappedStatus: FcOrderStatus | null;
  }): Promise<FcOrderRecord | null>;
  findCourierAccountByShopForWebhook(
    shopId: string,
    provider: string,
  ): Promise<FcCourierAccountRecord | null>;
  recordAndApplyWebhookEvent(params: {
    tenantId: string;
    shopId: string;
    dedupeKey: string;
    payload: Record<string, unknown>;
    consignmentId: string | null;
    invoiceCode: string | null;
    mappedStatus: FcOrderStatus | null;
    courierStatus: string;
    courierFeeBdt: number | null;
    returnFeeBdt: number | null;
    codFeeBdt: number | null;
  }): Promise<{ duplicate: boolean; updatedOrderId: string | null }>;
  listPayouts(tenantId: string, shopId: string): Promise<FcPayoutRecord[]>;
  upsertPayout(params: {
    tenantId: string;
    shopId: string;
    provider: string;
    externalPaymentId: string;
    payoutDate: string | null;
    expectedBdt: number;
    receivedBdt: number;
    discrepancyBdt: number;
    status: string;
    rawPayload: Record<string, unknown>;
  }): Promise<FcPayoutRecord>;
  createSubscriptionRequest(params: {
    tenantId: string;
    shopId: string;
    actorUserId: string;
    plan: 'starter' | 'growth';
    amountBdt: number;
    method: 'bkash' | 'nagad';
    trxId: string;
  }): Promise<FcSubscriptionRecord>;
  listSubscriptionsByShop(tenantId: string, shopId: string): Promise<FcSubscriptionRecord[]>;
  listAllSubscriptionsForAdmin(): Promise<FcSubscriptionRecord[]>;
  reviewSubscriptionForAdmin(params: {
    subscriptionId: string;
    adminUserId: string;
    status: 'active' | 'rejected';
    periodDays: number;
  }): Promise<FcSubscriptionRecord | null>;
  findPublicOrderByInvoice(invoiceCode: string): Promise<{
    invoiceCode: string;
    recipientPhone: string;
    status: FcOrderStatus;
    courierStatus: string | null;
    trackingCode: string | null;
    deliveryZone: FcDeliveryZone;
    updatedAt: Date;
  } | null>;
  isFcMenuEnabledForUser?(tenantId: string, userId: string): Promise<boolean>;
}

/** Drizzle implementation of F-Commerce shop, courier vault, and team persistence. */
export class DrizzleFcommerceRepository implements FcommerceRepository {
  constructor(private readonly db: Database) {}

  async siteExistsForTenant(tenantId: string, siteId: string): Promise<boolean> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const rows = await tx
          .select({ id: sites.id })
          .from(sites)
          .where(withTenantFilter(sites, tenantId, and(eq(sites.id, siteId), isNull(sites.deletedAt))))
          .limit(1);
        return rows.length > 0;
      }),
    );
  }

  async findTenantUserById(tenantId: string, userId: string): Promise<FcTenantUserSummary | null> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const rows = await tx
          .select({
            id: users.id,
            email: users.email,
            role: users.role,
            isActive: users.isActive,
          })
          .from(users)
          .where(withTenantFilter(users, tenantId, eq(users.id, userId)))
          .limit(1);
        return rows[0] ?? null;
      }),
    );
  }

  async findShopByTenant(tenantId: string): Promise<FcShopRecord | null> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const rows = await tx
          .select()
          .from(fcShops)
          .where(withTenantFilter(fcShops, tenantId))
          .limit(1);
        return (rows[0] as FcShopRecord | undefined) ?? null;
      }),
    );
  }

  async createShop(params: {
    tenantId: string;
    siteId: string | null;
    ownerCmsUserId: string;
    name: string;
    dhakaFeeBdt: number;
    outsideFeeBdt: number;
    dupWindowHours: number;
    orderMode?: FcOrderMode;
    autoFraudCheck?: boolean;
    trialEndsAt: Date;
  }): Promise<FcShopRecord> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, params.tenantId, async (tx) => {
        const [created] = await tx
          .insert(fcShops)
          .values({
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
          })
          .returning();
        if (!created) {
          throw new Error('Failed to insert fc_shops record');
        }

        await tx.insert(fcShopMembers).values({
          tenantId: params.tenantId,
          shopId: created.id,
          cmsUserId: params.ownerCmsUserId,
          displayName: 'Shop Owner',
          role: 'owner',
          isActive: true,
        });

        await tx.insert(auditLogs).values({
          tenantId: params.tenantId,
          userId: params.ownerCmsUserId,
          action: 'fc_shop.create',
          entity: 'fc_shop',
          entityId: created.id,
          metadata: { name: created.name, siteId: created.siteId },
        });

        return created as FcShopRecord;
      }),
    );
  }

  async updateShop(
    tenantId: string,
    shopId: string,
    actorUserId: string,
    patch: {
      name?: string;
      siteId?: string | null;
      dhakaFeeBdt?: number;
      outsideFeeBdt?: number;
      dupWindowHours?: number;
      orderMode?: FcOrderMode;
      autoFraudCheck?: boolean;
    },
  ): Promise<FcShopRecord | null> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const [updated] = await tx
          .update(fcShops)
          .set({ ...patch, updatedAt: new Date() })
          .where(withTenantFilter(fcShops, tenantId, eq(fcShops.id, shopId)))
          .returning();
        if (!updated) {
          return null;
        }

        await tx.insert(auditLogs).values({
          tenantId,
          userId: actorUserId,
          action: 'fc_shop.update',
          entity: 'fc_shop',
          entityId: shopId,
          metadata: patch,
        });

        return updated as FcShopRecord;
      }),
    );
  }

  async findShopMember(
    tenantId: string,
    shopId: string,
    cmsUserId: string,
  ): Promise<FcShopMemberRecord | null> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const rows = await tx
          .select()
          .from(fcShopMembers)
          .where(
            withTenantFilter(
              fcShopMembers,
              tenantId,
              and(eq(fcShopMembers.shopId, shopId), eq(fcShopMembers.cmsUserId, cmsUserId)),
            ),
          )
          .limit(1);
        return (rows[0] as FcShopMemberRecord | undefined) ?? null;
      }),
    );
  }

  async listShopMembers(tenantId: string, shopId: string): Promise<FcShopMemberRecord[]> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const rows = await tx
          .select()
          .from(fcShopMembers)
          .where(withTenantFilter(fcShopMembers, tenantId, eq(fcShopMembers.shopId, shopId)))
          .orderBy(asc(fcShopMembers.role), asc(fcShopMembers.displayName));
        return rows as FcShopMemberRecord[];
      }),
    );
  }

  async upsertShopMember(params: {
    tenantId: string;
    shopId: string;
    actorUserId: string;
    cmsUserId: string;
    displayName: string;
    role: FcMemberRole;
    isActive: boolean;
  }): Promise<FcShopMemberRecord> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, params.tenantId, async (tx) => {
        const [member] = await tx
          .insert(fcShopMembers)
          .values({
            tenantId: params.tenantId,
            shopId: params.shopId,
            cmsUserId: params.cmsUserId,
            displayName: params.displayName,
            role: params.role,
            isActive: params.isActive,
          })
          .onConflictDoUpdate({
            target: [fcShopMembers.shopId, fcShopMembers.cmsUserId],
            set: {
              displayName: params.displayName,
              role: params.role,
              isActive: params.isActive,
            },
          })
          .returning();
        if (!member) {
          throw new Error('Failed to upsert fc_shop_members record');
        }

        await tx.insert(auditLogs).values({
          tenantId: params.tenantId,
          userId: params.actorUserId,
          action: 'fc_team.upsert',
          entity: 'fc_shop_member',
          entityId: member.id,
          metadata: { cmsUserId: params.cmsUserId, role: params.role, isActive: params.isActive },
        });

        return member as FcShopMemberRecord;
      }),
    );
  }

  async findCourierAccount(
    tenantId: string,
    shopId: string,
    provider: string,
  ): Promise<FcCourierAccountRecord | null> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const rows = await tx
          .select()
          .from(fcCourierAccounts)
          .where(
            withTenantFilter(
              fcCourierAccounts,
              tenantId,
              and(
                eq(fcCourierAccounts.shopId, shopId),
                eq(fcCourierAccounts.provider, provider),
              ),
            ),
          )
          .limit(1);
        return rows[0] ?? null;
      }),
    );
  }

  async upsertCourierKeys(params: {
    tenantId: string;
    shopId: string;
    actorUserId: string;
    provider: string;
    apiKeyEnc: string;
    secretKeyEnc: string;
  }): Promise<FcCourierAccountRecord> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, params.tenantId, async (tx) => {
        const now = new Date();
        const [account] = await tx
          .insert(fcCourierAccounts)
          .values({
            tenantId: params.tenantId,
            shopId: params.shopId,
            provider: params.provider,
            apiKeyEnc: params.apiKeyEnc,
            secretKeyEnc: params.secretKeyEnc,
            authErrorCount: 0,
            lastAuthErrorAt: null,
            isValid: true,
            updatedAt: now,
          })
          .onConflictDoUpdate({
            target: [fcCourierAccounts.shopId, fcCourierAccounts.provider],
            set: {
              apiKeyEnc: params.apiKeyEnc,
              secretKeyEnc: params.secretKeyEnc,
              authErrorCount: 0,
              lastAuthErrorAt: null,
              isValid: true,
              updatedAt: now,
            },
          })
          .returning();
        if (!account) {
          throw new Error('Failed to upsert fc_courier_accounts record');
        }

        await tx.insert(auditLogs).values({
          tenantId: params.tenantId,
          userId: params.actorUserId,
          action: 'fc_courier.update_keys',
          entity: 'fc_courier_account',
          entityId: account.id,
          metadata: { provider: params.provider },
        });

        return account;
      }),
    );
  }

  async updateWebhookTokenHash(params: {
    tenantId: string;
    shopId: string;
    actorUserId: string;
    provider: string;
    webhookTokenHash: string;
  }): Promise<FcCourierAccountRecord | null> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, params.tenantId, async (tx) => {
        const [updated] = await tx
          .update(fcCourierAccounts)
          .set({
            webhookTokenHash: params.webhookTokenHash,
            updatedAt: new Date(),
          })
          .where(
            withTenantFilter(
              fcCourierAccounts,
              params.tenantId,
              and(
                eq(fcCourierAccounts.shopId, params.shopId),
                eq(fcCourierAccounts.provider, params.provider),
              ),
            ),
          )
          .returning();

        if (!updated) {
          return null;
        }

        await tx.insert(auditLogs).values({
          tenantId: params.tenantId,
          userId: params.actorUserId,
          action: 'fc_courier.rotate_webhook_token',
          entity: 'fc_courier_account',
          entityId: updated.id,
          metadata: { provider: params.provider },
        });

        return updated;
      }),
    );
  }

  async upsertCustomerForOrder(params: {
    tenantId: string;
    shopId: string;
    phoneNormalized: string;
    name: string;
    email?: string | null;
    district: string | null;
    address: string;
  }): Promise<FcCustomerRecord> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, params.tenantId, async (tx) => {
        const now = new Date();
        const existing = await tx
          .select()
          .from(fcCustomers)
          .where(
            withTenantFilter(
              fcCustomers,
              params.tenantId,
              and(
                eq(fcCustomers.shopId, params.shopId),
                eq(fcCustomers.phoneNormalized, params.phoneNormalized),
              ),
            ),
          )
          .limit(1);

        if (existing[0]) {
          const [updated] = await tx
            .update(fcCustomers)
            .set({
              name: params.name,
              email: params.email ?? existing[0].email,
              defaultDistrict: params.district ?? existing[0].defaultDistrict,
              defaultAddress: params.address,
              ownTotalOrders: existing[0].ownTotalOrders + 1,
              updatedAt: now,
            })
            .where(withTenantFilter(fcCustomers, params.tenantId, eq(fcCustomers.id, existing[0].id)))
            .returning();
          if (!updated) {
            throw new Error('Failed to update fc_customers record');
          }
          return updated;
        }

        const [created] = await tx
          .insert(fcCustomers)
          .values({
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
          })
          .returning();
        if (!created) {
          throw new Error('Failed to insert fc_customers record');
        }
        return created;
      }),
    );
  }

  async findRecentOrderByPhone(
    tenantId: string,
    shopId: string,
    phoneNormalized: string,
    sinceDate: Date,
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
                eq(fcOrders.recipientPhone, phoneNormalized),
                gte(fcOrders.createdAt, sinceDate),
              ),
            ),
          )
          .orderBy(desc(fcOrders.createdAt))
          .limit(1);
        return (rows[0] as FcOrderRecord | undefined) ?? null;
      }),
    );
  }

  async createOrder(params: {
    tenantId: string;
    shopId: string;
    sourceSubmissionId: string | null;
    conversationId?: string | null;
    aiExtractionId?: string | null;
    invoiceCode: string;
    customerId: string;
    placedVia?: FcOrderPlacedVia;
    createdByUserId: string | null;
    rawMessage: string | null;
    recipientName: string;
    recipientPhone: string;
    recipientEmail?: string | null;
    district: string | null;
    recipientAddress: string;
    deliveryZone: FcDeliveryZone;
    itemsJson: FcOrderItem[];
    subtotalBdt: number;
    deliveryChargeBdt: number;
    advancePaidBdt: number;
    advanceTrxId: string | null;
    advanceVerified: boolean;
    codAmountBdt: number;
    cogsBdt: number;
    aiConfidence?: number | null;
    fraudScoreSnapshot?: number | null;
    riskLevelSnapshot?: FcRiskLevel | null;
    riskReasonsJson?: string[] | null;
    status?: FcOrderStatus;
  }): Promise<FcOrderRecord> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, params.tenantId, async (tx) => {
        const [created] = await tx
          .insert(fcOrders)
          .values({
            tenantId: params.tenantId,
            shopId: params.shopId,
            sourceSubmissionId: params.sourceSubmissionId,
            conversationId: params.conversationId ?? null,
            aiExtractionId: params.aiExtractionId ?? null,
            invoiceCode: params.invoiceCode,
            customerId: params.customerId,
            placedVia: params.placedVia ?? 'manual',
            createdByUserId: params.createdByUserId,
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
            status: params.status ?? 'draft',
          })
          .returning();
        if (!created) {
          throw new Error('Failed to insert fc_orders record');
        }

        await tx.insert(auditLogs).values({
          tenantId: params.tenantId,
          userId: params.createdByUserId,
          action: 'fc_order.create',
          entity: 'fc_order',
          entityId: created.id,
          metadata: {
            invoiceCode: created.invoiceCode,
            codAmountBdt: created.codAmountBdt,
            sourceSubmissionId: params.sourceSubmissionId,
          },
        });

        return created as FcOrderRecord;
      }),
    );
  }

  async listOrders(
    tenantId: string,
    shopId: string,
    filter: { status?: string; q?: string; limit?: number },
  ): Promise<FcOrderRecord[]> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const conditions = [eq(fcOrders.shopId, shopId)];
        if (filter.status && filter.status !== 'all') {
          conditions.push(eq(fcOrders.status, filter.status));
        }
        const trimmedQ = filter.q?.trim();
        if (trimmedQ) {
          const likePattern = `%${trimmedQ}%`;
          const searchCond = or(
            ilike(fcOrders.invoiceCode, likePattern),
            ilike(fcOrders.recipientPhone, likePattern),
            ilike(fcOrders.recipientName, likePattern),
          );
          if (searchCond) {
            conditions.push(searchCond);
          }
        }
        const rows = await tx
          .select()
          .from(fcOrders)
          .where(withTenantFilter(fcOrders, tenantId, and(...conditions)))
          .orderBy(desc(fcOrders.createdAt))
          .limit(filter.limit ?? 100);
        return rows as FcOrderRecord[];
      }),
    );
  }

  async findOrderById(
    tenantId: string,
    shopId: string,
    orderId: string,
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
              and(eq(fcOrders.shopId, shopId), eq(fcOrders.id, orderId)),
            ),
          )
          .limit(1);
        return (rows[0] as FcOrderRecord | undefined) ?? null;
      }),
    );
  }

  async updateOrderAdvance(params: {
    tenantId: string;
    shopId: string;
    orderId: string;
    actorUserId: string;
    advancePaidBdt: number;
    advanceTrxId: string;
    advanceVerified: boolean;
    codAmountBdt: number;
  }): Promise<FcOrderRecord | null> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, params.tenantId, async (tx) => {
        const [updated] = await tx
          .update(fcOrders)
          .set({
            advancePaidBdt: params.advancePaidBdt,
            advanceTrxId: params.advanceTrxId,
            advanceVerified: params.advanceVerified,
            codAmountBdt: params.codAmountBdt,
            updatedAt: new Date(),
          })
          .where(
            withTenantFilter(
              fcOrders,
              params.tenantId,
              and(eq(fcOrders.shopId, params.shopId), eq(fcOrders.id, params.orderId)),
            ),
          )
          .returning();
        if (!updated) {
          return null;
        }

        await tx.insert(auditLogs).values({
          tenantId: params.tenantId,
          userId: params.actorUserId,
          action: 'fc_order.advance_update',
          entity: 'fc_order',
          entityId: updated.id,
          metadata: {
            advancePaidBdt: params.advancePaidBdt,
            advanceVerified: params.advanceVerified,
            codAmountBdt: params.codAmountBdt,
          },
        });

        return updated as FcOrderRecord;
      }),
    );
  }

  async listWebsiteOrderSubmissions(
    tenantId: string,
    shopId: string,
    siteId: string | null,
  ): Promise<FcWebsiteSubmissionItem[]> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const subCondition = siteId ? eq(formSubmissions.siteId, siteId) : undefined;
        const subs = await tx
          .select()
          .from(formSubmissions)
          .where(withTenantFilter(formSubmissions, tenantId, subCondition))
          .orderBy(desc(formSubmissions.createdAt))
          .limit(50);

        const linkedOrders = await tx
          .select({
            id: fcOrders.id,
            sourceSubmissionId: fcOrders.sourceSubmissionId,
          })
          .from(fcOrders)
          .where(withTenantFilter(fcOrders, tenantId, eq(fcOrders.shopId, shopId)));

        const importedMap = new Map<string, string>();
        for (const o of linkedOrders) {
          if (o.sourceSubmissionId) {
            importedMap.set(o.sourceSubmissionId, o.id);
          }
        }

        return subs.map((s) => ({
          id: s.id,
          siteId: s.siteId,
          formKey: s.formKey,
          data: s.data,
          createdAt: s.createdAt,
          alreadyImportedOrderId: importedMap.get(s.id) ?? null,
        }));
      }),
    );
  }

  async findCustomerByPhone(
    tenantId: string,
    shopId: string,
    phoneNormalized: string,
  ): Promise<FcCustomerRecord | null> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const rows = await tx
          .select()
          .from(fcCustomers)
          .where(
            withTenantFilter(
              fcCustomers,
              tenantId,
              and(
                eq(fcCustomers.shopId, shopId),
                eq(fcCustomers.phoneNormalized, phoneNormalized),
              ),
            ),
          )
          .limit(1);
        return rows[0] ?? null;
      }),
    );
  }

  async findFraudCache(
    tenantId: string,
    shopId: string,
    phoneNormalized: string,
  ): Promise<FcFraudScoreCacheRecord | null> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const rows = await tx
          .select()
          .from(fcFraudScoreCache)
          .where(
            withTenantFilter(
              fcFraudScoreCache,
              tenantId,
              and(
                eq(fcFraudScoreCache.shopId, shopId),
                eq(fcFraudScoreCache.phoneNormalized, phoneNormalized),
              ),
            ),
          )
          .limit(1);
        return (rows[0] as FcFraudScoreCacheRecord | undefined) ?? null;
      }),
    );
  }

  async upsertFraudCache(params: {
    tenantId: string;
    shopId: string;
    phoneNormalized: string;
    score: number | null;
    riskLevel: FcRiskLevel;
    deliveryRatio: number | null;
    returnRatio: number | null;
    cancellationRatio: number | null;
    volumeBand: string | null;
    rawResponse: Record<string, unknown>;
    checkedAt: Date;
    expiresAt: Date;
  }): Promise<FcFraudScoreCacheRecord> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, params.tenantId, async (tx) => {
        const [saved] = await tx
          .insert(fcFraudScoreCache)
          .values({
            tenantId: params.tenantId,
            shopId: params.shopId,
            phoneNormalized: params.phoneNormalized,
            score: params.score,
            riskLevel: params.riskLevel,
            deliveryRatio: params.deliveryRatio,
            returnRatio: params.returnRatio,
            cancellationRatio: params.cancellationRatio,
            volumeBand: params.volumeBand,
            rawResponse: params.rawResponse,
            checkedAt: params.checkedAt,
            expiresAt: params.expiresAt,
          })
          .onConflictDoUpdate({
            target: [fcFraudScoreCache.shopId, fcFraudScoreCache.phoneNormalized],
            set: {
              score: params.score,
              riskLevel: params.riskLevel,
              deliveryRatio: params.deliveryRatio,
              returnRatio: params.returnRatio,
              cancellationRatio: params.cancellationRatio,
              volumeBand: params.volumeBand,
              rawResponse: params.rawResponse,
              checkedAt: params.checkedAt,
              expiresAt: params.expiresAt,
            },
          })
          .returning();
        if (!saved) {
          throw new Error('Failed to upsert fc_fraud_score_cache record');
        }
        return saved as FcFraudScoreCacheRecord;
      }),
    );
  }

  async recordCourierAuthError(
    tenantId: string,
    accountId: string,
    strikeLimit: number,
  ): Promise<FcCourierAccountRecord | null> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const rows = await tx
          .select()
          .from(fcCourierAccounts)
          .where(withTenantFilter(fcCourierAccounts, tenantId, eq(fcCourierAccounts.id, accountId)))
          .limit(1);
        const existing = rows[0];
        if (!existing) {
          return null;
        }
        const nextCount = existing.authErrorCount + 1;
        const [updated] = await tx
          .update(fcCourierAccounts)
          .set({
            authErrorCount: nextCount,
            lastAuthErrorAt: new Date(),
            isValid: nextCount < strikeLimit,
            updatedAt: new Date(),
          })
          .where(withTenantFilter(fcCourierAccounts, tenantId, eq(fcCourierAccounts.id, accountId)))
          .returning();
        return updated ?? null;
      }),
    );
  }

  async resetCourierAuthErrors(tenantId: string, accountId: string): Promise<void> {
    await withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        await tx
          .update(fcCourierAccounts)
          .set({
            authErrorCount: 0,
            lastAuthErrorAt: null,
            isValid: true,
            updatedAt: new Date(),
          })
          .where(withTenantFilter(fcCourierAccounts, tenantId, eq(fcCourierAccounts.id, accountId)));
      }),
    );
  }

  async markOrderBooked(params: {
    tenantId: string;
    shopId: string;
    orderId: string;
    actorUserId: string | null;
    consignmentId: string;
    trackingCode: string;
    courierStatus: string;
    fraudScoreSnapshot?: number | null;
    riskLevelSnapshot: FcRiskLevel;
    riskReasonsJson?: string[] | null;
    riskOverrideNote: string | null;
  }): Promise<FcOrderRecord | null> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, params.tenantId, async (tx) => {
        const now = new Date();
        const [updated] = await tx
          .update(fcOrders)
          .set({
            status: 'booked',
            consignmentId: params.consignmentId,
            trackingCode: params.trackingCode,
            courierStatus: params.courierStatus,
            fraudScoreSnapshot: params.fraudScoreSnapshot ?? null,
            riskLevelSnapshot: params.riskLevelSnapshot,
            riskReasonsJson: params.riskReasonsJson ?? null,
            riskOverrideNote: params.riskOverrideNote,
            approvedByUserId: params.actorUserId,
            bookedAt: now,
            updatedAt: now,
          })
          .where(
            withTenantFilter(
              fcOrders,
              params.tenantId,
              and(eq(fcOrders.shopId, params.shopId), eq(fcOrders.id, params.orderId)),
            ),
          )
          .returning();
        if (!updated) {
          return null;
        }

        await tx.insert(auditLogs).values({
          tenantId: params.tenantId,
          userId: params.actorUserId,
          action: 'fc_order.book_steadfast',
          entity: 'fc_order',
          entityId: updated.id,
          metadata: {
            consignmentId: params.consignmentId,
            trackingCode: params.trackingCode,
            riskLevelSnapshot: params.riskLevelSnapshot,
          },
        });

        return updated as FcOrderRecord;
      }),
    );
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
    return withDbRetry(() =>
      withTenantTransaction(this.db, params.tenantId, async (tx) => {
        const rows = await tx
          .select()
          .from(fcOrders)
          .where(
            withTenantFilter(
              fcOrders,
              params.tenantId,
              and(eq(fcOrders.shopId, params.shopId), eq(fcOrders.id, params.orderId)),
            ),
          )
          .limit(1);
        const existing = rows[0] as FcOrderRecord | undefined;
        if (!existing) {
          return null;
        }

        const now = new Date();
        const nextStatus = params.mappedStatus ?? existing.status;
        const [updated] = await tx
          .update(fcOrders)
          .set({
            status: nextStatus,
            consignmentId: params.consignmentId || existing.consignmentId,
            trackingCode: params.trackingCode || existing.trackingCode,
            courierStatus: params.courierStatus,
            deliveredAt:
              nextStatus === 'delivered' && !existing.deliveredAt ? now : existing.deliveredAt,
            returnedAt:
              nextStatus === 'returned' && !existing.returnedAt ? now : existing.returnedAt,
            updatedAt: now,
          })
          .where(withTenantFilter(fcOrders, params.tenantId, eq(fcOrders.id, existing.id)))
          .returning();

        if (existing.status !== nextStatus) {
          if (nextStatus === 'delivered') {
            await tx
              .update(fcCustomers)
              .set({ ownDelivered: sql`${fcCustomers.ownDelivered} + 1`, updatedAt: now })
              .where(
                withTenantFilter(fcCustomers, params.tenantId, eq(fcCustomers.id, existing.customerId)),
              );
          } else if (nextStatus === 'returned') {
            await tx
              .update(fcCustomers)
              .set({ ownReturned: sql`${fcCustomers.ownReturned} + 1`, updatedAt: now })
              .where(
                withTenantFilter(fcCustomers, params.tenantId, eq(fcCustomers.id, existing.customerId)),
              );
          }
        }

        return (updated as FcOrderRecord | undefined) ?? null;
      }),
    );
  }

  async findCourierAccountByShopForWebhook(
    shopId: string,
    provider: string,
  ): Promise<FcCourierAccountRecord | null> {
    return withDbRetry(async () => {
      const rows = await this.db
        .select()
        .from(fcCourierAccounts)
        .where(
          and(
            eq(fcCourierAccounts.shopId, shopId),
            eq(fcCourierAccounts.provider, provider),
          ),
        )
        .limit(1);
      return rows[0] ?? null;
    });
  }

  async recordAndApplyWebhookEvent(params: {
    tenantId: string;
    shopId: string;
    dedupeKey: string;
    payload: Record<string, unknown>;
    consignmentId: string | null;
    invoiceCode: string | null;
    mappedStatus: FcOrderStatus | null;
    courierStatus: string;
    courierFeeBdt: number | null;
    returnFeeBdt: number | null;
    codFeeBdt: number | null;
  }): Promise<{ duplicate: boolean; updatedOrderId: string | null }> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, params.tenantId, async (tx) => {
        const existingEvent = await tx
          .select({ id: fcWebhookEvents.id })
          .from(fcWebhookEvents)
          .where(
            withTenantFilter(
              fcWebhookEvents,
              params.tenantId,
              eq(fcWebhookEvents.dedupeKey, params.dedupeKey),
            ),
          )
          .limit(1);

        if (existingEvent.length > 0) {
          return { duplicate: true, updatedOrderId: null };
        }

        const [insertedEvent] = await tx
          .insert(fcWebhookEvents)
          .values({
            tenantId: params.tenantId,
            shopId: params.shopId,
            dedupeKey: params.dedupeKey,
            payload: params.payload,
            processed: false,
          })
          .returning();

        let targetOrder: FcOrderRecord | undefined;
        if (params.consignmentId) {
          const rows = await tx
            .select()
            .from(fcOrders)
            .where(
              withTenantFilter(
                fcOrders,
                params.tenantId,
                and(
                  eq(fcOrders.shopId, params.shopId),
                  eq(fcOrders.consignmentId, params.consignmentId),
                ),
              ),
            )
            .limit(1);
          targetOrder = rows[0] as FcOrderRecord | undefined;
        }
        if (!targetOrder && params.invoiceCode) {
          const rows = await tx
            .select()
            .from(fcOrders)
            .where(
              withTenantFilter(
                fcOrders,
                params.tenantId,
                and(
                  eq(fcOrders.shopId, params.shopId),
                  eq(fcOrders.invoiceCode, params.invoiceCode),
                ),
              ),
            )
            .limit(1);
          targetOrder = rows[0] as FcOrderRecord | undefined;
        }

        if (targetOrder) {
          const nextStatus = params.mappedStatus ?? targetOrder.status;
          const now = new Date();
          await tx
            .update(fcOrders)
            .set({
              status: nextStatus,
              courierStatus: params.courierStatus,
              courierFeeBdt: params.courierFeeBdt ?? targetOrder.courierFeeBdt,
              returnFeeBdt: params.returnFeeBdt ?? targetOrder.returnFeeBdt,
              codFeeBdt: params.codFeeBdt ?? targetOrder.codFeeBdt,
              deliveredAt:
                nextStatus === 'delivered' && !targetOrder.deliveredAt
                  ? now
                  : targetOrder.deliveredAt,
              updatedAt: now,
            })
            .where(withTenantFilter(fcOrders, params.tenantId, eq(fcOrders.id, targetOrder.id)));

          if (targetOrder.status !== nextStatus) {
            if (nextStatus === 'delivered') {
              await tx
                .update(fcCustomers)
                .set({
                  ownDelivered: sql`${fcCustomers.ownDelivered} + 1`,
                  updatedAt: now,
                })
                .where(
                  withTenantFilter(
                    fcCustomers,
                    params.tenantId,
                    eq(fcCustomers.id, targetOrder.customerId),
                  ),
                );
            } else if (nextStatus === 'returned') {
              await tx
                .update(fcCustomers)
                .set({
                  ownReturned: sql`${fcCustomers.ownReturned} + 1`,
                  updatedAt: now,
                })
                .where(
                  withTenantFilter(
                    fcCustomers,
                    params.tenantId,
                    eq(fcCustomers.id, targetOrder.customerId),
                  ),
                );
            }
          }
        }

        if (insertedEvent) {
          await tx
            .update(fcWebhookEvents)
            .set({ processed: true })
            .where(
              withTenantFilter(
                fcWebhookEvents,
                params.tenantId,
                eq(fcWebhookEvents.id, insertedEvent.id),
              ),
            );
        }

        return { duplicate: false, updatedOrderId: targetOrder?.id ?? null };
      }),
    );
  }

  async listPayouts(tenantId: string, shopId: string): Promise<FcPayoutRecord[]> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const rows = await tx
          .select()
          .from(fcPayouts)
          .where(withTenantFilter(fcPayouts, tenantId, eq(fcPayouts.shopId, shopId)))
          .orderBy(desc(fcPayouts.syncedAt));
        return rows as FcPayoutRecord[];
      }),
    );
  }

  async upsertPayout(params: {
    tenantId: string;
    shopId: string;
    provider: string;
    externalPaymentId: string;
    payoutDate: string | null;
    expectedBdt: number;
    receivedBdt: number;
    discrepancyBdt: number;
    status: string;
    rawPayload: Record<string, unknown>;
  }): Promise<FcPayoutRecord> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, params.tenantId, async (tx) => {
        const now = new Date();
        const [saved] = await tx
          .insert(fcPayouts)
          .values({
            tenantId: params.tenantId,
            shopId: params.shopId,
            provider: params.provider,
            externalPaymentId: params.externalPaymentId,
            payoutDate: params.payoutDate,
            expectedBdt: params.expectedBdt,
            receivedBdt: params.receivedBdt,
            discrepancyBdt: params.discrepancyBdt,
            status: params.status,
            rawPayload: params.rawPayload,
            syncedAt: now,
          })
          .onConflictDoUpdate({
            target: [fcPayouts.shopId, fcPayouts.provider, fcPayouts.externalPaymentId],
            set: {
              payoutDate: params.payoutDate,
              expectedBdt: params.expectedBdt,
              receivedBdt: params.receivedBdt,
              discrepancyBdt: params.discrepancyBdt,
              status: params.status,
              rawPayload: params.rawPayload,
              syncedAt: now,
            },
          })
          .returning();
        if (!saved) {
          throw new Error('Failed to upsert fc_payouts record');
        }
        return saved as FcPayoutRecord;
      }),
    );
  }

  async createSubscriptionRequest(params: {
    tenantId: string;
    shopId: string;
    actorUserId: string;
    plan: 'starter' | 'growth';
    amountBdt: number;
    method: 'bkash' | 'nagad';
    trxId: string;
  }): Promise<FcSubscriptionRecord> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, params.tenantId, async (tx) => {
        const [created] = await tx
          .insert(fcSubscriptions)
          .values({
            tenantId: params.tenantId,
            shopId: params.shopId,
            plan: params.plan,
            amountBdt: params.amountBdt,
            method: params.method,
            trxId: params.trxId,
            status: 'pending',
          })
          .returning();
        if (!created) {
          throw new Error('Failed to insert fc_subscriptions record');
        }

        await tx.insert(auditLogs).values({
          tenantId: params.tenantId,
          userId: params.actorUserId,
          action: 'fc_subscription.request',
          entity: 'fc_subscription',
          entityId: created.id,
          metadata: { plan: params.plan, amountBdt: params.amountBdt, method: params.method },
        });

        return created as FcSubscriptionRecord;
      }),
    );
  }

  async listSubscriptionsByShop(
    tenantId: string,
    shopId: string,
  ): Promise<FcSubscriptionRecord[]> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const rows = await tx
          .select()
          .from(fcSubscriptions)
          .where(withTenantFilter(fcSubscriptions, tenantId, eq(fcSubscriptions.shopId, shopId)))
          .orderBy(desc(fcSubscriptions.createdAt));
        return rows as FcSubscriptionRecord[];
      }),
    );
  }

  async listAllSubscriptionsForAdmin(): Promise<FcSubscriptionRecord[]> {
    return withDbRetry(async () => {
      const rows = await this.db
        .select()
        .from(fcSubscriptions)
        .orderBy(desc(fcSubscriptions.createdAt))
        .limit(100);
      return rows as FcSubscriptionRecord[];
    });
  }

  async reviewSubscriptionForAdmin(params: {
    subscriptionId: string;
    adminUserId: string;
    status: 'active' | 'rejected';
    periodDays: number;
  }): Promise<FcSubscriptionRecord | null> {
    return withDbRetry(async () => {
      const foundRows = await this.db
        .select()
        .from(fcSubscriptions)
        .where(eq(fcSubscriptions.id, params.subscriptionId))
        .limit(1);
      const existing = foundRows[0] as FcSubscriptionRecord | undefined;
      if (!existing) {
        return null;
      }

      return withTenantTransaction(this.db, existing.tenantId, async (tx) => {
        const periodEnd =
          params.status === 'active'
            ? new Date(Date.now() + params.periodDays * 24 * 60 * 60 * 1000)
            : null;
        const [updated] = await tx
          .update(fcSubscriptions)
          .set({
            status: params.status,
            reviewedByUserId: params.adminUserId,
            periodEnd,
          })
          .where(
            withTenantFilter(
              fcSubscriptions,
              existing.tenantId,
              eq(fcSubscriptions.id, existing.id),
            ),
          )
          .returning();
        if (!updated) {
          return null;
        }

        if (params.status === 'active' && periodEnd) {
          await tx
            .update(fcShops)
            .set({
              plan: existing.plan,
              subscriptionEnds: periodEnd,
              updatedAt: new Date(),
            })
            .where(withTenantFilter(fcShops, existing.tenantId, eq(fcShops.id, existing.shopId)));
        }

        await tx.insert(auditLogs).values({
          tenantId: existing.tenantId,
          userId: params.adminUserId,
          action: 'fc_subscription.review',
          entity: 'fc_subscription',
          entityId: existing.id,
          metadata: { status: params.status, plan: existing.plan },
        });

        return updated as FcSubscriptionRecord;
      });
    });
  }

  async findPublicOrderByInvoice(invoiceCode: string): Promise<{
    invoiceCode: string;
    recipientPhone: string;
    status: FcOrderStatus;
    courierStatus: string | null;
    trackingCode: string | null;
    deliveryZone: FcDeliveryZone;
    updatedAt: Date;
  } | null> {
    return withDbRetry(async () => {
      const rows = await this.db
        .select({
          invoiceCode: fcOrders.invoiceCode,
          recipientPhone: fcOrders.recipientPhone,
          status: fcOrders.status,
          courierStatus: fcOrders.courierStatus,
          trackingCode: fcOrders.trackingCode,
          deliveryZone: fcOrders.deliveryZone,
          updatedAt: fcOrders.updatedAt,
        })
        .from(fcOrders)
        .where(eq(fcOrders.invoiceCode, invoiceCode))
        .limit(1);
      const row = rows[0];
      if (!row) return null;
      return {
        ...row,
        status: row.status as FcOrderStatus,
        deliveryZone: row.deliveryZone as FcDeliveryZone,
      };
    });
  }

  async isFcMenuEnabledForUser(tenantId: string, userId: string): Promise<boolean> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const [userRow, tenantRow] = await Promise.all([
          tx
            .select({ fcMenuEnabled: users.fcMenuEnabled })
            .from(users)
            .where(withTenantFilter(users, tenantId, eq(users.id, userId)))
            .limit(1),
          tx
            .select({ fcMenuEnabled: tenants.fcMenuEnabled })
            .from(tenants)
            .where(eq(tenants.id, tenantId))
            .limit(1),
        ]);
        const userOverride = userRow[0]?.fcMenuEnabled;
        const tenantDefault = tenantRow[0]?.fcMenuEnabled ?? false;
        return Boolean(userOverride ?? tenantDefault);
      }),
    );
  }
}

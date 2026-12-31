import { and, asc, desc, eq, gte, ilike, isNull, or } from 'drizzle-orm';
import { withDbRetry, type Database } from '../../db/client.js';
import {
  auditLogs,
  fcCourierAccounts,
  fcCustomers,
  fcOrders,
  fcShopMembers,
  fcShops,
  formSubmissions,
  sites,
  users,
} from '../../db/schema.js';
import { withTenantFilter, withTenantTransaction } from '../../db/tenant-scope.js';
import type {
  FcDeliveryZone,
  FcMemberRole,
  FcOrderItem,
  FcOrderStatus,
  FcRiskLevel,
  FcShopPlan,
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
  invoiceCode: string;
  customerId: string;
  createdByUserId: string | null;
  approvedByUserId: string | null;
  rawMessage: string | null;
  recipientName: string;
  recipientPhone: string;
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
  riskLevelSnapshot: FcRiskLevel | null;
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
    invoiceCode: string;
    customerId: string;
    createdByUserId: string;
    rawMessage: string | null;
    recipientName: string;
    recipientPhone: string;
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
    invoiceCode: string;
    customerId: string;
    createdByUserId: string;
    rawMessage: string | null;
    recipientName: string;
    recipientPhone: string;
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
  }): Promise<FcOrderRecord> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, params.tenantId, async (tx) => {
        const [created] = await tx
          .insert(fcOrders)
          .values({
            tenantId: params.tenantId,
            shopId: params.shopId,
            sourceSubmissionId: params.sourceSubmissionId,
            invoiceCode: params.invoiceCode,
            customerId: params.customerId,
            createdByUserId: params.createdByUserId,
            rawMessage: params.rawMessage,
            recipientName: params.recipientName,
            recipientPhone: params.recipientPhone,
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
            status: 'draft',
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
}

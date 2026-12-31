import { and, asc, eq, isNull } from 'drizzle-orm';
import { withDbRetry, type Database } from '../../db/client.js';
import {
  auditLogs,
  fcCourierAccounts,
  fcShopMembers,
  fcShops,
  sites,
  users,
} from '../../db/schema.js';
import { withTenantFilter, withTenantTransaction } from '../../db/tenant-scope.js';
import type { FcMemberRole, FcShopPlan } from '../../db/types.js';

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
}

import { and, count, desc, eq, inArray, isNull } from 'drizzle-orm';
import { withDbRetry, type Database } from '../../db/client.js';
import {
  auditLogs,
  categories,
  localizationEntries,
  media,
  menus,
  pages,
  sites,
  tenants,
  userInvites,
  users,
} from '../../db/schema.js';
import { withTenantFilter, withTenantTransaction } from '../../db/tenant-scope.js';

export interface TenantRecord {
  id: string;
  name: string;
  slug: string;
  fcMenuEnabled?: boolean;
  storageUsedBytes: number;
  maxSites: number;
  maxPagesPerSite: number;
  maxUsers: number;
  maxStorageBytes: number;
  createdAt: Date;
  updatedAt: Date;
  memberCount?: number;
  ownerEmails?: string[];
  siteCount?: number;
}

export interface TenantInviteSummary {
  id: string;
  email: string;
  role: 'owner';
  expiresAt: Date;
}

export interface TenantExportPayload {
  exportedAt: string;
  tenant: {
    id: string;
    name: string;
    slug: string;
  };
  sites: Array<Record<string, unknown>>;
  pages: Array<Record<string, unknown>>;
  menus: Array<Record<string, unknown>>;
  categories?: Array<Record<string, unknown>>;
  localizationEntries?: Array<Record<string, unknown>>;
  media: Array<Record<string, unknown>>;
}

export interface TenantOwnerSummary {
  id: string;
  email: string;
  role: 'owner';
}

export interface TenantsRepository {
  findById(tenantId: string): Promise<TenantRecord | null>;
  findBySlug(slug: string): Promise<TenantRecord | null>;
  findUserByEmail?(email: string): Promise<{ id: string } | null>;
  list(limit: number, offset: number): Promise<{ items: TenantRecord[]; total: number }>;
  exportTenantData(tenantId: string): Promise<TenantExportPayload | null>;
  createTenantWithOwnerInvite(params: {
    name: string;
    slug: string;
    ownerEmail: string;
    inviteTokenHash: string;
    inviteExpiresAt: Date;
    invitedByUserId: string;
    fcMenuEnabled?: boolean;
    maxSites?: number;
    maxPagesPerSite?: number;
    maxUsers?: number;
    maxStorageBytes?: number;
  }): Promise<{ tenant: TenantRecord; invite: TenantInviteSummary }>;
  createTenantWithOwnerUser?(params: {
    name: string;
    slug: string;
    ownerEmail: string;
    ownerPasswordHash: string;
    invitedByUserId: string;
    fcMenuEnabled?: boolean;
    maxSites?: number;
    maxPagesPerSite?: number;
    maxUsers?: number;
    maxStorageBytes?: number;
  }): Promise<{ tenant: TenantRecord; owner: TenantOwnerSummary }>;
  updateTenant?(
    tenantId: string,
    patch: {
      name?: string;
      fcMenuEnabled?: boolean;
      maxSites?: number;
      maxPagesPerSite?: number;
      maxUsers?: number;
      maxStorageBytes?: number;
    },
  ): Promise<TenantRecord | null>;
}

export class DrizzleTenantsRepository implements TenantsRepository {
  constructor(private readonly db: Database) {}

  async findById(tenantId: string): Promise<TenantRecord | null> {
    return withDbRetry(async () => {
      const rows = await this.db
        .select()
        .from(tenants)
        .where(eq(tenants.id, tenantId))
        .limit(1);
      return rows[0] ?? null;
    });
  }

  async findBySlug(slug: string): Promise<TenantRecord | null> {
    return withDbRetry(async () => {
      const rows = await this.db
        .select()
        .from(tenants)
        .where(eq(tenants.slug, slug))
        .limit(1);
      return rows[0] ?? null;
    });
  }

  async findUserByEmail(email: string): Promise<{ id: string } | null> {
    return withDbRetry(async () => {
      const rows = await this.db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, email.trim().toLowerCase()))
        .limit(1);
      return rows[0] ?? null;
    });
  }

  async list(limit: number, offset: number): Promise<{ items: TenantRecord[]; total: number }> {
    return withDbRetry(async () => {
      const [rows, totalRows] = await Promise.all([
        this.db.select().from(tenants).orderBy(desc(tenants.createdAt)).limit(limit).offset(offset),
        this.db.select({ total: count() }).from(tenants),
      ]);

      const tenantIds = rows.map((t) => t.id);
      if (tenantIds.length === 0) {
        return { items: [], total: totalRows[0]?.total ?? 0 };
      }

      const [tenantUsers, tenantSites] = await Promise.all([
        this.db
          .select({
            tenantId: users.tenantId,
            email: users.email,
            role: users.role,
          })
          .from(users)
          .where(inArray(users.tenantId, tenantIds)),
        this.db
          .select({
            tenantId: sites.tenantId,
            id: sites.id,
          })
          .from(sites)
          .where(and(inArray(sites.tenantId, tenantIds), isNull(sites.deletedAt))),
      ]);

      const userStats = new Map<string, { memberCount: number; ownerEmails: string[] }>();
      for (const u of tenantUsers) {
        const entry = userStats.get(u.tenantId) ?? { memberCount: 0, ownerEmails: [] };
        entry.memberCount += 1;
        if (u.role === 'owner' || u.role === 'platform_admin') {
          entry.ownerEmails.push(u.email);
        }
        userStats.set(u.tenantId, entry);
      }

      const siteCounts = new Map<string, number>();
      for (const s of tenantSites) {
        siteCounts.set(s.tenantId, (siteCounts.get(s.tenantId) ?? 0) + 1);
      }

      const items: TenantRecord[] = rows.map((t) => {
        const u = userStats.get(t.id);
        return {
          ...t,
          memberCount: u?.memberCount ?? 0,
          ownerEmails: u?.ownerEmails ?? [],
          siteCount: siteCounts.get(t.id) ?? 0,
        };
      });

      return { items, total: totalRows[0]?.total ?? 0 };
    });
  }

  async exportTenantData(tenantId: string): Promise<TenantExportPayload | null> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const tenantRows = await tx
          .select({ id: tenants.id, name: tenants.name, slug: tenants.slug })
          .from(tenants)
          .where(eq(tenants.id, tenantId))
          .limit(1);
        const tenant = tenantRows[0];
        if (!tenant) {
          return null;
        }

        const [
          tenantSites,
          tenantPages,
          tenantMenus,
          tenantCategories,
          tenantLocalization,
          tenantMedia,
        ] = await Promise.all([
          tx
            .select()
            .from(sites)
            .where(withTenantFilter(sites, tenantId, isNull(sites.deletedAt))),
          tx
            .select()
            .from(pages)
            .where(withTenantFilter(pages, tenantId, isNull(pages.deletedAt))),
          tx.select().from(menus).where(withTenantFilter(menus, tenantId)),
          tx.select().from(categories).where(withTenantFilter(categories, tenantId)),
          tx
            .select()
            .from(localizationEntries)
            .where(withTenantFilter(localizationEntries, tenantId)),
          tx.select().from(media).where(withTenantFilter(media, tenantId)),
        ]);

        return {
          exportedAt: new Date().toISOString(),
          tenant,
          sites: tenantSites,
          pages: tenantPages,
          menus: tenantMenus,
          categories: tenantCategories,
          localizationEntries: tenantLocalization,
          media: tenantMedia,
        };
      }),
    );
  }

  async createTenantWithOwnerInvite(params: {
    name: string;
    slug: string;
    ownerEmail: string;
    inviteTokenHash: string;
    inviteExpiresAt: Date;
    invitedByUserId: string;
    fcMenuEnabled?: boolean;
    maxSites?: number;
    maxPagesPerSite?: number;
    maxUsers?: number;
    maxStorageBytes?: number;
  }): Promise<{ tenant: TenantRecord; invite: TenantInviteSummary }> {
    return withDbRetry(() =>
      this.db.transaction(async (tx) => {
        const insertedTenants = await tx
          .insert(tenants)
          .values({
            name: params.name,
            slug: params.slug,
            ...(params.fcMenuEnabled !== undefined ? { fcMenuEnabled: params.fcMenuEnabled } : {}),
            ...(params.maxSites !== undefined ? { maxSites: params.maxSites } : {}),
            ...(params.maxPagesPerSite !== undefined
              ? { maxPagesPerSite: params.maxPagesPerSite }
              : {}),
            ...(params.maxUsers !== undefined ? { maxUsers: params.maxUsers } : {}),
            ...(params.maxStorageBytes !== undefined
              ? { maxStorageBytes: params.maxStorageBytes }
              : {}),
          })
          .returning();

        const tenant = insertedTenants[0];
        if (!tenant) {
          throw new Error('Failed to create tenant');
        }

        const insertedInvites = await tx
          .insert(userInvites)
          .values({
            tenantId: tenant.id,
            email: params.ownerEmail.toLowerCase(),
            role: 'owner',
            tokenHash: params.inviteTokenHash,
            invitedBy: null,
            expiresAt: params.inviteExpiresAt,
          })
          .returning({
            id: userInvites.id,
            email: userInvites.email,
            expiresAt: userInvites.expiresAt,
          });

        const invite = insertedInvites[0];
        if (!invite) {
          throw new Error('Failed to create tenant owner invite');
        }

        await tx.insert(auditLogs).values({
          tenantId: tenant.id,
          userId: null,
          action: 'tenant.created',
          entity: 'tenant',
          entityId: tenant.id,
          metadata: {
            slug: tenant.slug,
            provisionedBy: params.invitedByUserId,
          },
        });

        return {
          tenant,
          invite: {
            id: invite.id,
            email: invite.email,
            role: 'owner',
            expiresAt: invite.expiresAt,
          },
        };
      }),
    );
  }

  async createTenantWithOwnerUser(params: {
    name: string;
    slug: string;
    ownerEmail: string;
    ownerPasswordHash: string;
    invitedByUserId: string;
    fcMenuEnabled?: boolean;
    maxSites?: number;
    maxPagesPerSite?: number;
    maxUsers?: number;
    maxStorageBytes?: number;
  }): Promise<{ tenant: TenantRecord; owner: TenantOwnerSummary }> {
    return withDbRetry(() =>
      this.db.transaction(async (tx) => {
        const insertedTenants = await tx
          .insert(tenants)
          .values({
            name: params.name,
            slug: params.slug,
            ...(params.fcMenuEnabled !== undefined ? { fcMenuEnabled: params.fcMenuEnabled } : {}),
            ...(params.maxSites !== undefined ? { maxSites: params.maxSites } : {}),
            ...(params.maxPagesPerSite !== undefined
              ? { maxPagesPerSite: params.maxPagesPerSite }
              : {}),
            ...(params.maxUsers !== undefined ? { maxUsers: params.maxUsers } : {}),
            ...(params.maxStorageBytes !== undefined
              ? { maxStorageBytes: params.maxStorageBytes }
              : {}),
          })
          .returning();

        const tenant = insertedTenants[0];
        if (!tenant) {
          throw new Error('Failed to create tenant');
        }

        const insertedUsers = await tx
          .insert(users)
          .values({
            tenantId: tenant.id,
            email: params.ownerEmail.trim().toLowerCase(),
            passwordHash: params.ownerPasswordHash,
            role: 'owner',
            isActive: true,
          })
          .returning({
            id: users.id,
            email: users.email,
          });

        const owner = insertedUsers[0];
        if (!owner) {
          throw new Error('Failed to create tenant owner user');
        }

        await tx.insert(auditLogs).values({
          tenantId: tenant.id,
          userId: null,
          action: 'tenant.created',
          entity: 'tenant',
          entityId: tenant.id,
          metadata: {
            slug: tenant.slug,
            provisionedBy: params.invitedByUserId,
            directOwnerUserId: owner.id,
          },
        });

        return {
          tenant,
          owner: {
            id: owner.id,
            email: owner.email,
            role: 'owner',
          },
        };
      }),
    );
  }

  async updateTenant(
    tenantId: string,
    patch: {
      name?: string;
      fcMenuEnabled?: boolean;
      maxSites?: number;
      maxPagesPerSite?: number;
      maxUsers?: number;
      maxStorageBytes?: number;
    },
  ): Promise<TenantRecord | null> {
    return withDbRetry(async () => {
      const updated = await this.db
        .update(tenants)
        .set({
          ...patch,
          updatedAt: new Date(),
        })
        .where(eq(tenants.id, tenantId))
        .returning();
      return updated[0] ?? null;
    });
  }
}

export { withTenantTransaction };

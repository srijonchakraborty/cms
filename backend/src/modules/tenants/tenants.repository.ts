import { count, desc, eq } from 'drizzle-orm';
import { withDbRetry, type Database } from '../../db/client.js';
import { auditLogs, tenants, userInvites } from '../../db/schema.js';
import { withTenantTransaction } from '../../db/tenant-scope.js';

export interface TenantRecord {
  id: string;
  name: string;
  slug: string;
  storageUsedBytes: number;
  maxSites: number;
  maxPagesPerSite: number;
  maxUsers: number;
  maxStorageBytes: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface TenantInviteSummary {
  id: string;
  email: string;
  role: 'owner';
  expiresAt: Date;
}

export interface TenantsRepository {
  findById(tenantId: string): Promise<TenantRecord | null>;
  findBySlug(slug: string): Promise<TenantRecord | null>;
  list(limit: number, offset: number): Promise<{ items: TenantRecord[]; total: number }>;
  createTenantWithOwnerInvite(params: {
    name: string;
    slug: string;
    ownerEmail: string;
    inviteTokenHash: string;
    inviteExpiresAt: Date;
    invitedByUserId: string;
    maxSites?: number;
    maxPagesPerSite?: number;
    maxUsers?: number;
    maxStorageBytes?: number;
  }): Promise<{ tenant: TenantRecord; invite: TenantInviteSummary }>;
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

  async list(limit: number, offset: number): Promise<{ items: TenantRecord[]; total: number }> {
    return withDbRetry(async () => {
      const [items, totalRows] = await Promise.all([
        this.db.select().from(tenants).orderBy(desc(tenants.createdAt)).limit(limit).offset(offset),
        this.db.select({ total: count() }).from(tenants),
      ]);
      return { items, total: totalRows[0]?.total ?? 0 };
    });
  }

  async createTenantWithOwnerInvite(params: {
    name: string;
    slug: string;
    ownerEmail: string;
    inviteTokenHash: string;
    inviteExpiresAt: Date;
    invitedByUserId: string;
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
}

export { withTenantTransaction };

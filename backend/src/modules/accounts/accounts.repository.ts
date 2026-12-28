import { and, count, desc, eq, isNull } from 'drizzle-orm';
import { withDbRetry, type Database } from '../../db/client.js';
import { auditLogs, refreshTokens, tenants, userInvites, users } from '../../db/schema.js';
import { withTenantFilter, withTenantTransaction } from '../../db/tenant-scope.js';
import type { UserRole } from '../../db/types.js';

export interface TenantUserSummary {
  id: string;
  tenantId: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  totpEnabled: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
}

export interface CreatedInviteSummary {
  id: string;
  tenantId: string;
  email: string;
  role: UserRole;
  expiresAt: Date;
  tenantName: string;
}

export interface AccountsRepository {
  listTenantUsers(
    tenantId: string,
    limit: number,
    offset: number,
  ): Promise<{ items: TenantUserSummary[]; total: number }>;
  findTenantUserByEmail(tenantId: string, email: string): Promise<TenantUserSummary | null>;
  findAnyUserByEmail(email: string): Promise<{ id: string } | null>;
  findTenantUserById(tenantId: string, userId: string): Promise<TenantUserSummary | null>;
  createUserInvite(params: {
    tenantId: string;
    email: string;
    role: 'owner' | 'editor' | 'viewer';
    tokenHash: string;
    invitedBy: string;
    expiresAt: Date;
  }): Promise<CreatedInviteSummary>;
  updateUserActiveStatus(
    tenantId: string,
    userId: string,
    isActive: boolean,
    actorUserId: string,
  ): Promise<TenantUserSummary | null>;
  deleteTenantUser(tenantId: string, userId: string, actorUserId: string): Promise<boolean>;
}

const safeUserColumns = {
  id: users.id,
  tenantId: users.tenantId,
  email: users.email,
  role: users.role,
  isActive: users.isActive,
  totpEnabled: users.totpEnabled,
  lastLoginAt: users.lastLoginAt,
  createdAt: users.createdAt,
};

export class DrizzleAccountsRepository implements AccountsRepository {
  constructor(private readonly db: Database) {}

  async listTenantUsers(
    tenantId: string,
    limit: number,
    offset: number,
  ): Promise<{ items: TenantUserSummary[]; total: number }> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const [items, totalRows] = await Promise.all([
          tx
            .select(safeUserColumns)
            .from(users)
            .where(withTenantFilter(users, tenantId))
            .orderBy(desc(users.createdAt))
            .limit(limit)
            .offset(offset),
          tx
            .select({ total: count() })
            .from(users)
            .where(withTenantFilter(users, tenantId)),
        ]);
        return { items, total: totalRows[0]?.total ?? 0 };
      }),
    );
  }

  async findTenantUserByEmail(tenantId: string, email: string): Promise<TenantUserSummary | null> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const rows = await tx
          .select(safeUserColumns)
          .from(users)
          .where(withTenantFilter(users, tenantId, eq(users.email, email.toLowerCase())))
          .limit(1);
        return rows[0] ?? null;
      }),
    );
  }

  async findAnyUserByEmail(email: string): Promise<{ id: string } | null> {
    return withDbRetry(async () => {
      const rows = await this.db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, email.toLowerCase()))
        .limit(1);
      return rows[0] ?? null;
    });
  }

  async findTenantUserById(tenantId: string, userId: string): Promise<TenantUserSummary | null> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const rows = await tx
          .select(safeUserColumns)
          .from(users)
          .where(withTenantFilter(users, tenantId, eq(users.id, userId)))
          .limit(1);
        return rows[0] ?? null;
      }),
    );
  }

  async createUserInvite(params: {
    tenantId: string;
    email: string;
    role: 'owner' | 'editor' | 'viewer';
    tokenHash: string;
    invitedBy: string;
    expiresAt: Date;
  }): Promise<CreatedInviteSummary> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, params.tenantId, async (tx) => {
        const tenantRows = await tx
          .select({ name: tenants.name, maxUsers: tenants.maxUsers })
          .from(tenants)
          .where(eq(tenants.id, params.tenantId))
          .limit(1);
        const tenant = tenantRows[0];
        if (!tenant) {
          throw new Error('TENANT_NOT_FOUND');
        }

        const userCountRows = await tx
          .select({ total: count() })
          .from(users)
          .where(withTenantFilter(users, params.tenantId));
        if ((userCountRows[0]?.total ?? 0) >= tenant.maxUsers) {
          throw new Error('TENANT_USER_LIMIT_REACHED');
        }

        const inserted = await tx
          .insert(userInvites)
          .values({
            tenantId: params.tenantId,
            email: params.email.toLowerCase(),
            role: params.role,
            tokenHash: params.tokenHash,
            invitedBy: params.invitedBy,
            expiresAt: params.expiresAt,
          })
          .returning({
            id: userInvites.id,
            tenantId: userInvites.tenantId,
            email: userInvites.email,
            role: userInvites.role,
            expiresAt: userInvites.expiresAt,
          });

        const invite = inserted[0];
        if (!invite) {
          throw new Error('Failed to create user invite');
        }

        await tx.insert(auditLogs).values({
          tenantId: params.tenantId,
          userId: params.invitedBy,
          action: 'user.invited',
          entity: 'user_invite',
          entityId: invite.id,
          metadata: { role: params.role },
        });

        return {
          ...invite,
          tenantName: tenant.name,
        };
      }),
    );
  }

  async updateUserActiveStatus(
    tenantId: string,
    userId: string,
    isActive: boolean,
    actorUserId: string,
  ): Promise<TenantUserSummary | null> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const updated = await tx
          .update(users)
          .set({ isActive, updatedAt: new Date() })
          .where(withTenantFilter(users, tenantId, eq(users.id, userId)))
          .returning(safeUserColumns);

        const user = updated[0] ?? null;
        if (!user) {
          return null;
        }

        if (!isActive) {
          await tx
            .update(refreshTokens)
            .set({ revokedAt: new Date() })
            .where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)));
        }

        await tx.insert(auditLogs).values({
          tenantId,
          userId: actorUserId,
          action: isActive ? 'user.activated' : 'user.deactivated',
          entity: 'user',
          entityId: userId,
        });

        return user;
      }),
    );
  }

  async deleteTenantUser(
    tenantId: string,
    userId: string,
    actorUserId: string,
  ): Promise<boolean> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const deleted = await tx
          .delete(users)
          .where(withTenantFilter(users, tenantId, eq(users.id, userId)))
          .returning({ id: users.id });

        if (deleted.length === 0) {
          return false;
        }

        await tx.insert(auditLogs).values({
          tenantId,
          userId: actorUserId,
          action: 'user.deleted',
          entity: 'user',
          entityId: userId,
        });

        return true;
      }),
    );
  }
}

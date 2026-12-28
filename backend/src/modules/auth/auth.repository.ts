import { and, count, eq, isNull } from 'drizzle-orm';
import { withDbRetry, type Database } from '../../db/client.js';
import { auditLogs, refreshTokens, tenants, userInvites, users } from '../../db/schema.js';
import { withTenantFilter, withTenantTransaction } from '../../db/tenant-scope.js';
import type { UserRole } from '../../db/types.js';

export interface AuthUserRecord {
  id: string;
  tenantId: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  isActive: boolean;
  totpEnabled: boolean;
  failedLoginAttempts: number;
  lockedUntil: Date | null;
  lastLoginAt: Date | null;
}

export interface RefreshTokenRecord {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
}

export interface UserInviteRecord {
  id: string;
  tenantId: string;
  email: string;
  role: UserRole;
  tokenHash: string;
  expiresAt: Date;
  acceptedAt: Date | null;
}

export interface AuthRepository {
  findUserByEmail(email: string): Promise<AuthUserRecord | null>;
  findUserByIdAndTenant(userId: string, tenantId: string): Promise<AuthUserRecord | null>;
  findUserById(userId: string): Promise<AuthUserRecord | null>;
  recordFailedLogin(userId: string, tenantId: string, attempts: number, lockedUntil: Date | null): Promise<void>;
  recordSuccessfulLogin(userId: string, tenantId: string, now: Date): Promise<void>;
  createRefreshToken(userId: string, tokenHash: string, expiresAt: Date): Promise<void>;
  findRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenRecord | null>;
  revokeRefreshTokenById(id: string, revokedAt: Date): Promise<void>;
  revokeAllUserRefreshTokens(userId: string, revokedAt: Date): Promise<void>;
  findInviteByTokenHash(tokenHash: string): Promise<UserInviteRecord | null>;
  acceptInviteCreateUser(params: {
    inviteId: string;
    tenantId: string;
    email: string;
    passwordHash: string;
    role: UserRole;
    now: Date;
  }): Promise<AuthUserRecord>;
  writeAuditLog(params: {
    tenantId: string;
    userId: string | null;
    action: string;
    entity: string;
    entityId: string | null;
    metadata?: Record<string, unknown>;
  }): Promise<void>;
}

export class DrizzleAuthRepository implements AuthRepository {
  constructor(private readonly db: Database) {}

  async findUserByEmail(email: string): Promise<AuthUserRecord | null> {
    return withDbRetry(async () => {
      const rows = await this.db
        .select({
          id: users.id,
          tenantId: users.tenantId,
          email: users.email,
          passwordHash: users.passwordHash,
          role: users.role,
          isActive: users.isActive,
          totpEnabled: users.totpEnabled,
          failedLoginAttempts: users.failedLoginAttempts,
          lockedUntil: users.lockedUntil,
          lastLoginAt: users.lastLoginAt,
        })
        .from(users)
        .where(eq(users.email, email))
        .limit(1);
      return rows[0] ?? null;
    });
  }

  async findUserByIdAndTenant(userId: string, tenantId: string): Promise<AuthUserRecord | null> {
    return withDbRetry(async () =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const rows = await tx
          .select({
            id: users.id,
            tenantId: users.tenantId,
            email: users.email,
            passwordHash: users.passwordHash,
            role: users.role,
            isActive: users.isActive,
            totpEnabled: users.totpEnabled,
            failedLoginAttempts: users.failedLoginAttempts,
            lockedUntil: users.lockedUntil,
            lastLoginAt: users.lastLoginAt,
          })
          .from(users)
          .where(withTenantFilter(users, tenantId, eq(users.id, userId)))
          .limit(1);
        return rows[0] ?? null;
      }),
    );
  }

  async findUserById(userId: string): Promise<AuthUserRecord | null> {
    return withDbRetry(async () => {
      const rows = await this.db
        .select({
          id: users.id,
          tenantId: users.tenantId,
          email: users.email,
          passwordHash: users.passwordHash,
          role: users.role,
          isActive: users.isActive,
          totpEnabled: users.totpEnabled,
          failedLoginAttempts: users.failedLoginAttempts,
          lockedUntil: users.lockedUntil,
          lastLoginAt: users.lastLoginAt,
        })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);
      return rows[0] ?? null;
    });
  }

  async recordFailedLogin(
    userId: string,
    tenantId: string,
    attempts: number,
    lockedUntil: Date | null,
  ): Promise<void> {
    await withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        await tx
          .update(users)
          .set({
            failedLoginAttempts: attempts,
            lockedUntil,
            updatedAt: new Date(),
          })
          .where(withTenantFilter(users, tenantId, eq(users.id, userId)));
      }),
    );
  }

  async recordSuccessfulLogin(userId: string, tenantId: string, now: Date): Promise<void> {
    await withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        await tx
          .update(users)
          .set({
            failedLoginAttempts: 0,
            lockedUntil: null,
            lastLoginAt: now,
            updatedAt: now,
          })
          .where(withTenantFilter(users, tenantId, eq(users.id, userId)));
      }),
    );
  }

  async createRefreshToken(userId: string, tokenHash: string, expiresAt: Date): Promise<void> {
    await withDbRetry(async () => {
      await this.db.insert(refreshTokens).values({
        userId,
        tokenHash,
        expiresAt,
      });
    });
  }

  async findRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenRecord | null> {
    return withDbRetry(async () => {
      const rows = await this.db
        .select({
          id: refreshTokens.id,
          userId: refreshTokens.userId,
          tokenHash: refreshTokens.tokenHash,
          expiresAt: refreshTokens.expiresAt,
          revokedAt: refreshTokens.revokedAt,
        })
        .from(refreshTokens)
        .where(eq(refreshTokens.tokenHash, tokenHash))
        .limit(1);
      return rows[0] ?? null;
    });
  }

  async revokeRefreshTokenById(id: string, revokedAt: Date): Promise<void> {
    await withDbRetry(async () => {
      await this.db
        .update(refreshTokens)
        .set({ revokedAt })
        .where(eq(refreshTokens.id, id));
    });
  }

  async revokeAllUserRefreshTokens(userId: string, revokedAt: Date): Promise<void> {
    await withDbRetry(async () => {
      await this.db
        .update(refreshTokens)
        .set({ revokedAt })
        .where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)));
    });
  }

  async findInviteByTokenHash(tokenHash: string): Promise<UserInviteRecord | null> {
    return withDbRetry(async () => {
      const rows = await this.db
        .select({
          id: userInvites.id,
          tenantId: userInvites.tenantId,
          email: userInvites.email,
          role: userInvites.role,
          tokenHash: userInvites.tokenHash,
          expiresAt: userInvites.expiresAt,
          acceptedAt: userInvites.acceptedAt,
        })
        .from(userInvites)
        .where(eq(userInvites.tokenHash, tokenHash))
        .limit(1);
      return rows[0] ?? null;
    });
  }

  async acceptInviteCreateUser(params: {
    inviteId: string;
    tenantId: string;
    email: string;
    passwordHash: string;
    role: UserRole;
    now: Date;
  }): Promise<AuthUserRecord> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, params.tenantId, async (tx) => {
        const tenantRows = await tx
          .select({ maxUsers: tenants.maxUsers })
          .from(tenants)
          .where(eq(tenants.id, params.tenantId))
          .limit(1);
        const maxUsers = tenantRows[0]?.maxUsers ?? 10;

        const userCountRows = await tx
          .select({ total: count() })
          .from(users)
          .where(withTenantFilter(users, params.tenantId));
        const currentCount = userCountRows[0]?.total ?? 0;

        if (currentCount >= maxUsers) {
          throw new Error('TENANT_USER_LIMIT_REACHED');
        }

        const insertedUsers = await tx
          .insert(users)
          .values({
            tenantId: params.tenantId,
            email: params.email,
            passwordHash: params.passwordHash,
            role: params.role,
            isActive: true,
            lastLoginAt: params.now,
          })
          .returning({
            id: users.id,
            tenantId: users.tenantId,
            email: users.email,
            passwordHash: users.passwordHash,
            role: users.role,
            isActive: users.isActive,
            totpEnabled: users.totpEnabled,
            failedLoginAttempts: users.failedLoginAttempts,
            lockedUntil: users.lockedUntil,
            lastLoginAt: users.lastLoginAt,
          });

        const created = insertedUsers[0];
        if (!created) {
          throw new Error('Failed to create invited user');
        }

        await tx
          .update(userInvites)
          .set({ acceptedAt: params.now })
          .where(withTenantFilter(userInvites, params.tenantId, eq(userInvites.id, params.inviteId)));

        return created;
      }),
    );
  }

  async writeAuditLog(params: {
    tenantId: string;
    userId: string | null;
    action: string;
    entity: string;
    entityId: string | null;
    metadata?: Record<string, unknown>;
  }): Promise<void> {
    await withDbRetry(() =>
      withTenantTransaction(this.db, params.tenantId, async (tx) => {
        await tx.insert(auditLogs).values({
          tenantId: params.tenantId,
          userId: params.userId,
          action: params.action,
          entity: params.entity,
          entityId: params.entityId,
          metadata: params.metadata ?? {},
        });
      }),
    );
  }
}

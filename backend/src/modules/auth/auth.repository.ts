import { and, count, eq, isNull } from 'drizzle-orm';
import { withDbRetry, type Database } from '../../db/client.js';
import {
  auditLogs,
  passwordResets,
  refreshTokens,
  tenants,
  userInvites,
  users,
} from '../../db/schema.js';
import { withTenantFilter, withTenantTransaction } from '../../db/tenant-scope.js';
import type { UserRole } from '../../db/types.js';

export interface AuthUserRecord {
  id: string;
  tenantId: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  isActive: boolean;
  fcMenuEnabled?: boolean | null;
  tenantFcMenuEnabled?: boolean;
  totpSecret: string | null;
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

export interface PasswordResetRecord {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  usedAt: Date | null;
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
  recordFailedLogin(
    userId: string,
    tenantId: string,
    attempts: number,
    lockedUntil: Date | null,
  ): Promise<void>;
  recordSuccessfulLogin(userId: string, tenantId: string, now: Date): Promise<void>;
  updatePasswordHash(userId: string, tenantId: string, passwordHash: string): Promise<void>;
  updateUserEmail?(userId: string, tenantId: string, email: string): Promise<AuthUserRecord | null>;
  setTotpSecret(userId: string, tenantId: string, totpSecret: string | null, enabled: boolean): Promise<void>;
  createRefreshToken(userId: string, tokenHash: string, expiresAt: Date): Promise<void>;
  findRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenRecord | null>;
  revokeRefreshTokenById(id: string, revokedAt: Date): Promise<void>;
  revokeAllUserRefreshTokens(userId: string, revokedAt: Date): Promise<void>;
  createPasswordReset(userId: string, tokenHash: string, expiresAt: Date): Promise<void>;
  findPasswordResetByHash(tokenHash: string): Promise<PasswordResetRecord | null>;
  markPasswordResetUsed(id: string, usedAt: Date): Promise<void>;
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

const authUserColumns = {
  id: users.id,
  tenantId: users.tenantId,
  email: users.email,
  passwordHash: users.passwordHash,
  role: users.role,
  isActive: users.isActive,
  fcMenuEnabled: users.fcMenuEnabled,
  tenantFcMenuEnabled: tenants.fcMenuEnabled,
  totpSecret: users.totpSecret,
  totpEnabled: users.totpEnabled,
  failedLoginAttempts: users.failedLoginAttempts,
  lockedUntil: users.lockedUntil,
  lastLoginAt: users.lastLoginAt,
};

export class DrizzleAuthRepository implements AuthRepository {
  constructor(private readonly db: Database) {}

  async findUserByEmail(email: string): Promise<AuthUserRecord | null> {
    return withDbRetry(async () => {
      const rows = await this.db
        .select(authUserColumns)
        .from(users)
        .leftJoin(tenants, eq(users.tenantId, tenants.id))
        .where(eq(users.email, email.toLowerCase()))
        .limit(1);
      const row = rows[0];
      if (!row) return null;
      return { ...row, tenantFcMenuEnabled: row.tenantFcMenuEnabled ?? false };
    });
  }

  async findUserByIdAndTenant(userId: string, tenantId: string): Promise<AuthUserRecord | null> {
    return withDbRetry(async () =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const rows = await tx
          .select(authUserColumns)
          .from(users)
          .leftJoin(tenants, eq(users.tenantId, tenants.id))
          .where(withTenantFilter(users, tenantId, eq(users.id, userId)))
          .limit(1);
        const row = rows[0];
        if (!row) return null;
        return { ...row, tenantFcMenuEnabled: row.tenantFcMenuEnabled ?? false };
      }),
    );
  }

  async findUserById(userId: string): Promise<AuthUserRecord | null> {
    return withDbRetry(async () => {
      const rows = await this.db
        .select(authUserColumns)
        .from(users)
        .leftJoin(tenants, eq(users.tenantId, tenants.id))
        .where(eq(users.id, userId))
        .limit(1);
      const row = rows[0];
      if (!row) return null;
      return { ...row, tenantFcMenuEnabled: row.tenantFcMenuEnabled ?? false };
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

  async updatePasswordHash(userId: string, tenantId: string, passwordHash: string): Promise<void> {
    const now = new Date();
    await withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        await tx
          .update(users)
          .set({
            passwordHash,
            failedLoginAttempts: 0,
            lockedUntil: null,
            updatedAt: now,
          })
          .where(withTenantFilter(users, tenantId, eq(users.id, userId)));
      }),
    );
  }

  async updateUserEmail(
    userId: string,
    tenantId: string,
    email: string,
  ): Promise<AuthUserRecord | null> {
    const now = new Date();
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const updated = await tx
          .update(users)
          .set({
            email: email.trim().toLowerCase(),
            updatedAt: now,
          })
          .where(withTenantFilter(users, tenantId, eq(users.id, userId)))
          .returning(authUserColumns);
        return updated[0] ?? null;
      }),
    );
  }

  async setTotpSecret(
    userId: string,
    tenantId: string,
    totpSecret: string | null,
    enabled: boolean,
  ): Promise<void> {
    await withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        await tx
          .update(users)
          .set({
            totpSecret,
            totpEnabled: enabled,
            updatedAt: new Date(),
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
      await this.db.update(refreshTokens).set({ revokedAt }).where(eq(refreshTokens.id, id));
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

  async createPasswordReset(userId: string, tokenHash: string, expiresAt: Date): Promise<void> {
    await withDbRetry(async () => {
      await this.db.insert(passwordResets).values({
        userId,
        tokenHash,
        expiresAt,
      });
    });
  }

  async findPasswordResetByHash(tokenHash: string): Promise<PasswordResetRecord | null> {
    return withDbRetry(async () => {
      const rows = await this.db
        .select({
          id: passwordResets.id,
          userId: passwordResets.userId,
          tokenHash: passwordResets.tokenHash,
          expiresAt: passwordResets.expiresAt,
          usedAt: passwordResets.usedAt,
        })
        .from(passwordResets)
        .where(eq(passwordResets.tokenHash, tokenHash))
        .limit(1);
      return rows[0] ?? null;
    });
  }

  async markPasswordResetUsed(id: string, usedAt: Date): Promise<void> {
    await withDbRetry(async () => {
      await this.db.update(passwordResets).set({ usedAt }).where(eq(passwordResets.id, id));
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
            email: params.email.toLowerCase(),
            passwordHash: params.passwordHash,
            role: params.role,
            isActive: true,
            lastLoginAt: params.now,
          })
          .returning(authUserColumns);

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

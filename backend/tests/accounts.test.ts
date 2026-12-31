import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { Env } from '../src/config/env.js';
import type { UserRole } from '../src/db/types.js';
import type {
  AccountsRepository,
  CreatedInviteSummary,
  TenantUserSummary,
} from '../src/modules/accounts/accounts.repository.js';
import type {
  AuthRepository,
  AuthUserRecord,
  PasswordResetRecord,
  RefreshTokenRecord,
  UserInviteRecord,
} from '../src/modules/auth/auth.repository.js';
import type {
  TenantInviteSummary,
  TenantRecord,
  TenantsRepository,
} from '../src/modules/tenants/tenants.repository.js';
import type { EmailSender, InviteEmailPayload, PasswordResetEmailPayload } from '../src/utils/email.js';
import { hashPassword } from '../src/utils/password.js';
import {
  ACCESS_COOKIE_NAME,
  CSRF_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
} from '../src/utils/tokens.js';
import { generateTotpCode } from '../src/utils/totp.js';

const testEnv: Env = {
  NODE_ENV: 'test',
  PORT: 3000,
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/cms_test',
  JWT_SECRET: 'd'.repeat(48),
  JWT_EXPIRES_IN: '15m',
  REFRESH_TOKEN_EXPIRES_IN: '7d',
  FRONTEND_URL: 'http://localhost:4200',
};

const TENANT_A = '11111111-1111-4111-8111-111111111111';
const TENANT_B = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ADMIN_ID = '00000000-0000-4000-8000-000000000001';
const OWNER_A_ID = '22222222-2222-4222-8222-222222222222';
const EDITOR_A_ID = '33333333-3333-4333-8333-333333333333';
const USER_B_ID = '44444444-4444-4444-8444-444444444444';

class MemoryStore implements AuthRepository, TenantsRepository, AccountsRepository {
  tenants = new Map<string, TenantRecord>();
  users = new Map<string, AuthUserRecord & { createdAt: Date }>();
  refreshTokens: RefreshTokenRecord[] = [];
  passwordResets: PasswordResetRecord[] = [];
  invites: UserInviteRecord[] = [];

  async findUserByEmail(email: string): Promise<AuthUserRecord | null> {
    for (const u of this.users.values()) {
      if (u.email === email.toLowerCase()) return { ...u };
    }
    return null;
  }

  async findUserByIdAndTenant(userId: string, tenantId: string): Promise<AuthUserRecord | null> {
    const u = this.users.get(userId);
    return u && u.tenantId === tenantId ? { ...u } : null;
  }

  async findUserById(userId: string): Promise<AuthUserRecord | null> {
    const u = this.users.get(userId);
    return u ? { ...u } : null;
  }

  async recordFailedLogin(
    userId: string,
    tenantId: string,
    attempts: number,
    lockedUntil: Date | null,
  ): Promise<void> {
    const u = this.users.get(userId);
    if (u && u.tenantId === tenantId) {
      u.failedLoginAttempts = attempts;
      u.lockedUntil = lockedUntil;
    }
  }

  async recordSuccessfulLogin(userId: string, tenantId: string, now: Date): Promise<void> {
    const u = this.users.get(userId);
    if (u && u.tenantId === tenantId) {
      u.failedLoginAttempts = 0;
      u.lockedUntil = null;
      u.lastLoginAt = now;
    }
  }

  async updatePasswordHash(userId: string, tenantId: string, passwordHash: string): Promise<void> {
    const u = this.users.get(userId);
    if (u && u.tenantId === tenantId) {
      u.passwordHash = passwordHash;
      u.failedLoginAttempts = 0;
      u.lockedUntil = null;
    }
  }

  async updateUserEmail(
    userId: string,
    tenantId: string,
    email: string,
  ): Promise<AuthUserRecord | null> {
    const u = this.users.get(userId);
    if (!u || u.tenantId !== tenantId) return null;
    u.email = email.trim().toLowerCase();
    return { ...u };
  }

  async setTotpSecret(
    userId: string,
    tenantId: string,
    totpSecret: string | null,
    enabled: boolean,
  ): Promise<void> {
    const u = this.users.get(userId);
    if (u && u.tenantId === tenantId) {
      u.totpSecret = totpSecret;
      u.totpEnabled = enabled;
    }
  }

  async createRefreshToken(userId: string, tokenHash: string, expiresAt: Date): Promise<void> {
    this.refreshTokens.push({
      id: crypto.randomUUID(),
      userId,
      tokenHash,
      expiresAt,
      revokedAt: null,
    });
  }

  async findRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenRecord | null> {
    return this.refreshTokens.find((t) => t.tokenHash === tokenHash) ?? null;
  }

  async revokeRefreshTokenById(id: string, revokedAt: Date): Promise<void> {
    const token = this.refreshTokens.find((t) => t.id === id);
    if (token) token.revokedAt = revokedAt;
  }

  async revokeAllUserRefreshTokens(userId: string, revokedAt: Date): Promise<void> {
    for (const t of this.refreshTokens) {
      if (t.userId === userId && t.revokedAt === null) t.revokedAt = revokedAt;
    }
  }

  async createPasswordReset(userId: string, tokenHash: string, expiresAt: Date): Promise<void> {
    this.passwordResets.push({
      id: crypto.randomUUID(),
      userId,
      tokenHash,
      expiresAt,
      usedAt: null,
    });
  }

  async findPasswordResetByHash(tokenHash: string): Promise<PasswordResetRecord | null> {
    return this.passwordResets.find((r) => r.tokenHash === tokenHash) ?? null;
  }

  async markPasswordResetUsed(id: string, usedAt: Date): Promise<void> {
    const r = this.passwordResets.find((x) => x.id === id);
    if (r) r.usedAt = usedAt;
  }

  async findInviteByTokenHash(tokenHash: string): Promise<UserInviteRecord | null> {
    return this.invites.find((i) => i.tokenHash === tokenHash) ?? null;
  }

  async acceptInviteCreateUser(params: {
    inviteId: string;
    tenantId: string;
    email: string;
    passwordHash: string;
    role: UserRole;
    now: Date;
  }): Promise<AuthUserRecord> {
    const tenant = this.tenants.get(params.tenantId);
    const tenantUsers = [...this.users.values()].filter((u) => u.tenantId === params.tenantId);
    if (tenant && tenantUsers.length >= tenant.maxUsers) {
      throw new Error('TENANT_USER_LIMIT_REACHED');
    }

    const created = {
      id: crypto.randomUUID(),
      tenantId: params.tenantId,
      email: params.email.toLowerCase(),
      passwordHash: params.passwordHash,
      role: params.role,
      isActive: true,
      totpSecret: null,
      totpEnabled: false,
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: params.now,
      createdAt: params.now,
    };
    this.users.set(created.id, created);
    const inv = this.invites.find((i) => i.id === params.inviteId);
    if (inv) inv.acceptedAt = params.now;
    return { ...created };
  }

  async writeAuditLog(): Promise<void> {}

  // TenantsRepository
  async findById(tenantId: string): Promise<TenantRecord | null> {
    return this.tenants.get(tenantId) ?? null;
  }

  async findBySlug(slug: string): Promise<TenantRecord | null> {
    for (const t of this.tenants.values()) {
      if (t.slug === slug) return t;
    }
    return null;
  }

  async list(limit: number, offset: number): Promise<{ items: TenantRecord[]; total: number }> {
    const all = [...this.tenants.values()];
    return { items: all.slice(offset, offset + limit), total: all.length };
  }

  async exportTenantData(tenantId: string) {
    const t = this.tenants.get(tenantId);
    if (!t) return null;
    return {
      exportedAt: new Date().toISOString(),
      tenant: { id: t.id, name: t.name, slug: t.slug },
      sites: [],
      pages: [],
      menus: [],
      media: [],
    };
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
    const now = new Date();
    const tenant: TenantRecord = {
      id: crypto.randomUUID(),
      name: params.name,
      slug: params.slug,
      storageUsedBytes: 0,
      maxSites: params.maxSites ?? 3,
      maxPagesPerSite: params.maxPagesPerSite ?? 50,
      maxUsers: params.maxUsers ?? 10,
      maxStorageBytes: params.maxStorageBytes ?? 100 * 1024 * 1024,
      createdAt: now,
      updatedAt: now,
    };
    this.tenants.set(tenant.id, tenant);

    const inviteId = crypto.randomUUID();
    this.invites.push({
      id: inviteId,
      tenantId: tenant.id,
      email: params.ownerEmail.toLowerCase(),
      role: 'owner',
      tokenHash: params.inviteTokenHash,
      expiresAt: params.inviteExpiresAt,
      acceptedAt: null,
    });

    return {
      tenant,
      invite: {
        id: inviteId,
        email: params.ownerEmail.toLowerCase(),
        role: 'owner',
        expiresAt: params.inviteExpiresAt,
      },
    };
  }

  async createTenantWithOwnerUser(params: {
    name: string;
    slug: string;
    ownerEmail: string;
    ownerPasswordHash: string;
    invitedByUserId: string;
    maxSites?: number;
    maxPagesPerSite?: number;
    maxUsers?: number;
    maxStorageBytes?: number;
  }) {
    const now = new Date();
    const tenant: TenantRecord = {
      id: crypto.randomUUID(),
      name: params.name,
      slug: params.slug,
      storageUsedBytes: 0,
      maxSites: params.maxSites ?? 3,
      maxPagesPerSite: params.maxPagesPerSite ?? 50,
      maxUsers: params.maxUsers ?? 10,
      maxStorageBytes: params.maxStorageBytes ?? 100 * 1024 * 1024,
      createdAt: now,
      updatedAt: now,
    };
    this.tenants.set(tenant.id, tenant);

    const ownerId = crypto.randomUUID();
    this.users.set(ownerId, {
      id: ownerId,
      tenantId: tenant.id,
      email: params.ownerEmail.toLowerCase(),
      passwordHash: params.ownerPasswordHash,
      role: 'owner',
      isActive: true,
      totpSecret: null,
      totpEnabled: false,
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: null,
      createdAt: now,
    });

    return {
      tenant,
      owner: {
        id: ownerId,
        email: params.ownerEmail.toLowerCase(),
        role: 'owner' as const,
      },
    };
  }

  async updateTenant(
    tenantId: string,
    patch: {
      name?: string;
      maxSites?: number;
      maxPagesPerSite?: number;
      maxUsers?: number;
      maxStorageBytes?: number;
    },
  ): Promise<TenantRecord | null> {
    const existing = this.tenants.get(tenantId);
    if (!existing) return null;
    const updated: TenantRecord = {
      ...existing,
      ...patch,
      updatedAt: new Date(),
    };
    this.tenants.set(tenantId, updated);
    return updated;
  }

  // AccountsRepository
  async listTenantUsers(
    tenantId: string,
    limit: number,
    offset: number,
  ): Promise<{ items: TenantUserSummary[]; total: number }> {
    const matching = [...this.users.values()]
      .filter((u) => u.tenantId === tenantId)
      .map((u) => ({
        id: u.id,
        tenantId: u.tenantId,
        email: u.email,
        role: u.role,
        isActive: u.isActive,
        totpEnabled: u.totpEnabled,
        lastLoginAt: u.lastLoginAt,
        createdAt: u.createdAt,
      }));
    return { items: matching.slice(offset, offset + limit), total: matching.length };
  }

  async findTenantUserByEmail(tenantId: string, email: string): Promise<TenantUserSummary | null> {
    const u = [...this.users.values()].find(
      (x) => x.tenantId === tenantId && x.email === email.toLowerCase(),
    );
    return u
      ? {
          id: u.id,
          tenantId: u.tenantId,
          email: u.email,
          role: u.role,
          isActive: u.isActive,
          totpEnabled: u.totpEnabled,
          lastLoginAt: u.lastLoginAt,
          createdAt: u.createdAt,
        }
      : null;
  }

  async findAnyUserByEmail(email: string): Promise<{ id: string } | null> {
    const u = [...this.users.values()].find((x) => x.email === email.toLowerCase());
    return u ? { id: u.id } : null;
  }

  async findTenantUserById(tenantId: string, userId: string): Promise<TenantUserSummary | null> {
    const u = this.users.get(userId);
    if (!u || u.tenantId !== tenantId) return null;
    return {
      id: u.id,
      tenantId: u.tenantId,
      email: u.email,
      role: u.role,
      isActive: u.isActive,
      totpEnabled: u.totpEnabled,
      lastLoginAt: u.lastLoginAt,
      createdAt: u.createdAt,
    };
  }

  async createUserInvite(params: {
    tenantId: string;
    email: string;
    role: 'owner' | 'editor' | 'viewer';
    tokenHash: string;
    invitedBy: string;
    expiresAt: Date;
  }): Promise<CreatedInviteSummary> {
    const tenant = this.tenants.get(params.tenantId);
    if (!tenant) throw new Error('TENANT_NOT_FOUND');
    const tenantUsers = [...this.users.values()].filter((u) => u.tenantId === params.tenantId);
    if (tenantUsers.length >= tenant.maxUsers) throw new Error('TENANT_USER_LIMIT_REACHED');

    const id = crypto.randomUUID();
    this.invites.push({
      id,
      tenantId: params.tenantId,
      email: params.email.toLowerCase(),
      role: params.role,
      tokenHash: params.tokenHash,
      expiresAt: params.expiresAt,
      acceptedAt: null,
    });
    return {
      id,
      tenantId: params.tenantId,
      email: params.email.toLowerCase(),
      role: params.role,
      expiresAt: params.expiresAt,
      tenantName: tenant.name,
    };
  }

  async updateUserActiveStatus(
    tenantId: string,
    userId: string,
    isActive: boolean,
  ): Promise<TenantUserSummary | null> {
    const u = this.users.get(userId);
    if (!u || u.tenantId !== tenantId) return null;
    u.isActive = isActive;
    if (!isActive) {
      await this.revokeAllUserRefreshTokens(userId, new Date());
    }
    return {
      id: u.id,
      tenantId: u.tenantId,
      email: u.email,
      role: u.role,
      isActive: u.isActive,
      totpEnabled: u.totpEnabled,
      lastLoginAt: u.lastLoginAt,
      createdAt: u.createdAt,
    };
  }

  async createTenantUser(params: {
    tenantId: string;
    email: string;
    passwordHash: string;
    role: UserRole;
    isActive: boolean;
    actorUserId: string;
  }): Promise<TenantUserSummary> {
    const tenant = this.tenants.get(params.tenantId);
    if (!tenant) throw new Error('TENANT_NOT_FOUND');
    const tenantUsers = [...this.users.values()].filter((u) => u.tenantId === params.tenantId);
    if (tenantUsers.length >= tenant.maxUsers) throw new Error('TENANT_USER_LIMIT_REACHED');

    const now = new Date();
    const id = crypto.randomUUID();
    const created = {
      id,
      tenantId: params.tenantId,
      email: params.email.toLowerCase(),
      passwordHash: params.passwordHash,
      role: params.role,
      isActive: params.isActive,
      totpSecret: null,
      totpEnabled: false,
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: null,
      createdAt: now,
    };
    this.users.set(id, created);
    return {
      id: created.id,
      tenantId: created.tenantId,
      email: created.email,
      role: created.role,
      isActive: created.isActive,
      totpEnabled: created.totpEnabled,
      lastLoginAt: created.lastLoginAt,
      createdAt: created.createdAt,
    };
  }

  async updateTenantUser(params: {
    tenantId: string;
    userId: string;
    actorUserId: string;
    email?: string;
    role?: UserRole;
    isActive?: boolean;
    passwordHash?: string;
  }): Promise<TenantUserSummary | null> {
    const u = this.users.get(params.userId);
    if (!u || u.tenantId !== params.tenantId) return null;
    if (params.email !== undefined) u.email = params.email.toLowerCase();
    if (params.role !== undefined) u.role = params.role;
    if (params.isActive !== undefined) u.isActive = params.isActive;
    if (params.passwordHash !== undefined) {
      u.passwordHash = params.passwordHash;
      u.failedLoginAttempts = 0;
      u.lockedUntil = null;
    }
    if (params.isActive === false || params.passwordHash !== undefined) {
      await this.revokeAllUserRefreshTokens(params.userId, new Date());
    }
    return {
      id: u.id,
      tenantId: u.tenantId,
      email: u.email,
      role: u.role,
      isActive: u.isActive,
      totpEnabled: u.totpEnabled,
      lastLoginAt: u.lastLoginAt,
      createdAt: u.createdAt,
    };
  }

  async deleteTenantUser(tenantId: string, userId: string): Promise<boolean> {
    const u = this.users.get(userId);
    if (!u || u.tenantId !== tenantId) return false;
    if (u.role === 'platform_admin' || u.email.toLowerCase() === 'admin@platform.local') {
      return false;
    }
    return this.users.delete(userId);
  }
}

class SpyEmailSender implements EmailSender {
  invites: InviteEmailPayload[] = [];
  resets: PasswordResetEmailPayload[] = [];

  async sendInvite(payload: InviteEmailPayload): Promise<void> {
    this.invites.push(payload);
  }

  async sendPasswordReset(payload: PasswordResetEmailPayload): Promise<void> {
    this.resets.push(payload);
  }
}

function parseCookies(setCookieHeader: unknown): Map<string, string> {
  const map = new Map<string, string>();
  const lines = Array.isArray(setCookieHeader) ? setCookieHeader : [];
  for (const raw of lines) {
    if (typeof raw !== 'string') continue;
    const [pair] = raw.split(';');
    if (!pair) continue;
    const idx = pair.indexOf('=');
    if (idx > 0) {
      map.set(pair.slice(0, idx).trim(), decodeURIComponent(pair.slice(idx + 1).trim()));
    }
  }
  return map;
}

async function createHarness() {
  const store = new MemoryStore();
  const emailSender = new SpyEmailSender();
  const now = new Date();
  const passwordHash = await hashPassword('StrongPass!1234');

  store.tenants.set(TENANT_A, {
    id: TENANT_A,
    name: 'Tenant A',
    slug: 'tenant-a',
    storageUsedBytes: 0,
    maxSites: 3,
    maxPagesPerSite: 50,
    maxUsers: 5,
    maxStorageBytes: 100 * 1024 * 1024,
    createdAt: now,
    updatedAt: now,
  });
  store.tenants.set(TENANT_B, {
    id: TENANT_B,
    name: 'Tenant B',
    slug: 'tenant-b',
    storageUsedBytes: 0,
    maxSites: 3,
    maxPagesPerSite: 50,
    maxUsers: 5,
    maxStorageBytes: 100 * 1024 * 1024,
    createdAt: now,
    updatedAt: now,
  });

  const makeUser = (id: string, tenantId: string, email: string, role: UserRole) => ({
    id,
    tenantId,
    email,
    passwordHash,
    role,
    isActive: true,
    totpSecret: null,
    totpEnabled: false,
    failedLoginAttempts: 0,
    lockedUntil: null,
    lastLoginAt: null,
    createdAt: now,
  });

  store.users.set(ADMIN_ID, makeUser(ADMIN_ID, TENANT_A, 'admin@platform.local', 'platform_admin'));
  store.users.set(OWNER_A_ID, makeUser(OWNER_A_ID, TENANT_A, 'owner@tenanta.local', 'owner'));
  store.users.set(EDITOR_A_ID, makeUser(EDITOR_A_ID, TENANT_A, 'editor@tenanta.local', 'editor'));
  store.users.set(USER_B_ID, makeUser(USER_B_ID, TENANT_B, 'owner@tenantb.local', 'owner'));

  const app = createApp(testEnv, {
    emailSender,
    authRepository: store,
    tenantsRepository: store,
    accountsRepository: store,
  });

  const loginAs = async (email: string, password = 'StrongPass!1234') => {
    const res = await request(app).post('/api/v1/auth/login').send({ email, password });
    const cookies = parseCookies(res.headers['set-cookie']);
    const access = cookies.get(ACCESS_COOKIE_NAME) ?? '';
    const refresh = cookies.get(REFRESH_COOKIE_NAME) ?? '';
    const csrf = cookies.get(CSRF_COOKIE_NAME) ?? '';
    return {
      cookieHeader: `${ACCESS_COOKIE_NAME}=${access}; ${REFRESH_COOKIE_NAME}=${refresh}; ${CSRF_COOKIE_NAME}=${csrf}`,
      csrf,
      refresh,
    };
  };

  return { app, store, emailSender, loginAs };
}

describe('Task 3b: Tenants, user management, password reset & 2FA', () => {
  it('restricts tenant creation/listing to platform_admin and exposes /tenants/me to tenant members', async () => {
    const { app, emailSender, loginAs } = await createHarness();
    const ownerSession = await loginAs('owner@tenanta.local');
    const adminSession = await loginAs('admin@platform.local');

    // Non-admin cannot create or list tenants
    const forbiddenCreate = await request(app)
      .post('/api/v1/tenants')
      .set('Cookie', ownerSession.cookieHeader)
      .set('X-CSRF-Token', ownerSession.csrf)
      .send({ name: 'Tenant C', slug: 'tenant-c', ownerEmail: 'owner@tenantc.local' });
    expect(forbiddenCreate.status).toBe(403);

    // Owner can view own tenant
    const myTenant = await request(app)
      .get('/api/v1/tenants/me')
      .set('Cookie', ownerSession.cookieHeader);
    expect(myTenant.status).toBe(200);
    expect(myTenant.body.data.tenant.id).toBe(TENANT_A);

    // Platform admin creates tenant + sends owner invite
    const created = await request(app)
      .post('/api/v1/tenants')
      .set('Cookie', adminSession.cookieHeader)
      .set('X-CSRF-Token', adminSession.csrf)
      .send({ name: 'Tenant C', slug: 'tenant-c', ownerEmail: 'owner@tenantc.local' });
    expect(created.status).toBe(201);
    expect(created.body.data.tenant.slug).toBe('tenant-c');
    expect(emailSender.invites.at(-1)?.to).toBe('owner@tenantc.local');

    // Newly invited owner can accept invite
    const inviteToken = emailSender.invites.at(-1)?.inviteToken ?? '';
    const accept = await request(app)
      .post('/api/v1/auth/accept-invite')
      .send({ token: inviteToken, password: 'NewOwnerPass!123' });
    expect(accept.status).toBe(201);
    expect(accept.body.data.user.role).toBe('owner');
  });

  it('enforces tenant isolation, role checks, and self-protection in user management', async () => {
    const { app, emailSender, loginAs } = await createHarness();
    const ownerA = await loginAs('owner@tenanta.local');
    const editorA = await loginAs('editor@tenanta.local');
    const ownerB = await loginAs('owner@tenantb.local');

    // Editor cannot list or invite users
    const editorList = await request(app)
      .get('/api/v1/users')
      .set('Cookie', editorA.cookieHeader);
    expect(editorList.status).toBe(403);

    // Owner A lists only Tenant A users
    const listA = await request(app).get('/api/v1/users').set('Cookie', ownerA.cookieHeader);
    expect(listA.status).toBe(200);
    const listedIds = (listA.body.data.items as Array<{ id: string }>).map((u) => u.id);
    expect(listedIds).toContain(OWNER_A_ID);
    expect(listedIds).not.toContain(USER_B_ID);

    // Owner cannot invite platform_admin
    const escalateInvite = await request(app)
      .post('/api/v1/users/invites')
      .set('Cookie', ownerA.cookieHeader)
      .set('X-CSRF-Token', ownerA.csrf)
      .send({ email: 'super@tenanta.local', role: 'platform_admin' });
    expect(escalateInvite.status).toBe(400);

    // Owner A invites a viewer
    const inviteRes = await request(app)
      .post('/api/v1/users/invites')
      .set('Cookie', ownerA.cookieHeader)
      .set('X-CSRF-Token', ownerA.csrf)
      .send({ email: 'viewer@tenanta.local', role: 'viewer' });
    expect(inviteRes.status).toBe(201);
    expect(emailSender.invites.at(-1)?.role).toBe('viewer');

    // Cross-tenant isolation: Owner A cannot deactivate or delete Tenant B user -> 404
    const crossDeactivate = await request(app)
      .patch(`/api/v1/users/${USER_B_ID}/status`)
      .set('Cookie', ownerA.cookieHeader)
      .set('X-CSRF-Token', ownerA.csrf)
      .send({ isActive: false });
    expect(crossDeactivate.status).toBe(404);

    const crossDelete = await request(app)
      .delete(`/api/v1/users/${USER_B_ID}`)
      .set('Cookie', ownerA.cookieHeader)
      .set('X-CSRF-Token', ownerA.csrf);
    expect(crossDelete.status).toBe(404);

    // Owner cannot deactivate self
    const selfDeactivate = await request(app)
      .patch(`/api/v1/users/${OWNER_A_ID}/status`)
      .set('Cookie', ownerA.cookieHeader)
      .set('X-CSRF-Token', ownerA.csrf)
      .send({ isActive: false });
    expect(selfDeactivate.status).toBe(400);

    // Deactivating Editor A revokes Editor A's refresh token
    const deactivateEditor = await request(app)
      .patch(`/api/v1/users/${EDITOR_A_ID}/status`)
      .set('Cookie', ownerA.cookieHeader)
      .set('X-CSRF-Token', ownerA.csrf)
      .send({ isActive: false });
    expect(deactivateEditor.status).toBe(200);

    const refreshAfterDeactivate = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', editorA.cookieHeader)
      .set('X-CSRF-Token', editorA.csrf);
    expect(refreshAfterDeactivate.status).toBe(401);

    // Tenant B still untouched
    const meB = await request(app).get('/api/v1/auth/me').set('Cookie', ownerB.cookieHeader);
    expect(meB.status).toBe(200);
  });

  it('supports change-password and one-time forgot/reset password while revoking sessions', async () => {
    const { app, emailSender, loginAs } = await createHarness();
    const ownerA = await loginAs('owner@tenanta.local');

    // Change password revokes existing refresh tokens
    const changeRes = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Cookie', ownerA.cookieHeader)
      .set('X-CSRF-Token', ownerA.csrf)
      .send({
        currentPassword: 'StrongPass!1234',
        newPassword: 'UpdatedPass!5678',
      });
    expect(changeRes.status).toBe(200);

    const oldRefresh = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', ownerA.cookieHeader)
      .set('X-CSRF-Token', ownerA.csrf);
    expect(oldRefresh.status).toBe(401);

    // Forgot password returns identical response for known and unknown emails
    const unknownForgot = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'doesnotexist@tenanta.local' });
    const knownForgot = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'owner@tenanta.local' });
    expect(unknownForgot.status).toBe(200);
    expect(knownForgot.status).toBe(200);
    expect(unknownForgot.body).toEqual(knownForgot.body);

    const resetToken = emailSender.resets.at(-1)?.resetToken ?? '';
    expect(resetToken.length).toBeGreaterThan(20);

    const resetRes = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ token: resetToken, newPassword: 'ResetSuccess!999' });
    expect(resetRes.status).toBe(200);

    // Reusing reset token fails
    const reuseReset = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ token: resetToken, newPassword: 'AnotherPass!999' });
    expect(reuseReset.status).toBe(400);

    // New password works
    const relogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'owner@tenanta.local', password: 'ResetSuccess!999' });
    expect(relogin.status).toBe(200);
  });

  it('supports optional TOTP two-factor sign-in setup, login enforcement, and disable', async () => {
    const { app, loginAs } = await createHarness();
    const ownerA = await loginAs('owner@tenanta.local');

    const setupRes = await request(app)
      .post('/api/v1/auth/2fa/setup')
      .set('Cookie', ownerA.cookieHeader)
      .set('X-CSRF-Token', ownerA.csrf);
    expect(setupRes.status).toBe(200);
    const secret = String(setupRes.body.data.secret);
    expect(setupRes.body.data.otpauthUri).toContain('otpauth://totp/');

    const validCode = generateTotpCode(secret);
    const enableRes = await request(app)
      .post('/api/v1/auth/2fa/enable')
      .set('Cookie', ownerA.cookieHeader)
      .set('X-CSRF-Token', ownerA.csrf)
      .send({ code: validCode });
    expect(enableRes.status).toBe(200);
    expect(enableRes.body.data.totpEnabled).toBe(true);

    // Wrong password still returns INVALID_CREDENTIALS (no 2FA enumeration)
    const wrongPass = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'owner@tenanta.local', password: 'WrongPassword!1' });
    expect(wrongPass.status).toBe(401);
    expect(wrongPass.body.error.code).toBe('INVALID_CREDENTIALS');

    // Correct password without TOTP code requires 2FA
    const missingTotp = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'owner@tenanta.local', password: 'StrongPass!1234' });
    expect(missingTotp.status).toBe(401);
    expect(missingTotp.body.error.code).toBe('TOTP_REQUIRED');

    // Correct password + valid TOTP logs in
    const totpLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: 'owner@tenanta.local',
        password: 'StrongPass!1234',
        totpCode: generateTotpCode(secret),
      });
    expect(totpLogin.status).toBe(200);

    const newCookies = parseCookies(totpLogin.headers['set-cookie']);
    const newAccess = newCookies.get(ACCESS_COOKIE_NAME) ?? '';
    const newCsrf = newCookies.get(CSRF_COOKIE_NAME) ?? '';

    const disableRes = await request(app)
      .post('/api/v1/auth/2fa/disable')
      .set('Cookie', `${ACCESS_COOKIE_NAME}=${newAccess}; ${CSRF_COOKIE_NAME}=${newCsrf}`)
      .set('X-CSRF-Token', newCsrf)
      .send({ password: 'StrongPass!1234', code: generateTotpCode(secret) });
    expect(disableRes.status).toBe(200);
    expect(disableRes.body.data.totpEnabled).toBe(false);
  });

  it('lets owners create/update own and team accounts, protects admin from deletion, and grants platform_admin cross-tenant access', async () => {
    const { app, loginAs } = await createHarness();
    const ownerA = await loginAs('owner@tenanta.local');

    // Owner cannot delete, deactivate, or modify admin user
    const ownerDeleteAdmin = await request(app)
      .delete(`/api/v1/users/${ADMIN_ID}`)
      .set('Cookie', ownerA.cookieHeader)
      .set('X-CSRF-Token', ownerA.csrf);
    expect(ownerDeleteAdmin.status).toBe(403);
    expect(ownerDeleteAdmin.body.error.code).toBe('CANNOT_DELETE_ADMIN');

    const ownerDeactivateAdmin = await request(app)
      .patch(`/api/v1/users/${ADMIN_ID}/status`)
      .set('Cookie', ownerA.cookieHeader)
      .set('X-CSRF-Token', ownerA.csrf)
      .send({ isActive: false });
    expect(ownerDeactivateAdmin.status).toBe(403);
    expect(ownerDeactivateAdmin.body.error.code).toBe('CANNOT_MODIFY_ADMIN');

    const ownerEditAdmin = await request(app)
      .patch(`/api/v1/users/${ADMIN_ID}`)
      .set('Cookie', ownerA.cookieHeader)
      .set('X-CSRF-Token', ownerA.csrf)
      .send({ email: 'hijack@tenanta.local' });
    expect(ownerEditAdmin.status).toBe(403);

    // Owner can directly create a customer/staff user with a password, but not platform_admin
    const createEscalate = await request(app)
      .post('/api/v1/users')
      .set('Cookie', ownerA.cookieHeader)
      .set('X-CSRF-Token', ownerA.csrf)
      .send({
        email: 'badsuper@tenanta.local',
        password: 'StrongPass!1234',
        role: 'platform_admin',
      });
    expect(createEscalate.status).toBe(403);

    const createMember = await request(app)
      .post('/api/v1/users')
      .set('Cookie', ownerA.cookieHeader)
      .set('X-CSRF-Token', ownerA.csrf)
      .send({
        email: 'staff@tenanta.local',
        password: 'StaffPass!1234',
        role: 'editor',
      });
    expect(createMember.status).toBe(201);
    const staffId = String(createMember.body.data.user.id);

    // Owner can update other account (email, role, password)
    const updateMember = await request(app)
      .patch(`/api/v1/users/${staffId}`)
      .set('Cookie', ownerA.cookieHeader)
      .set('X-CSRF-Token', ownerA.csrf)
      .send({
        email: 'coowner@tenanta.local',
        role: 'owner',
        password: 'CoOwnerPass!999',
      });
    expect(updateMember.status).toBe(200);
    expect(updateMember.body.data.user.email).toBe('coowner@tenanta.local');
    expect(updateMember.body.data.user.role).toBe('owner');

    const staffLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'coowner@tenanta.local', password: 'CoOwnerPass!999' });
    expect(staffLogin.status).toBe(200);

    // Owner can update own account email via PATCH /api/v1/auth/me
    const updateSelf = await request(app)
      .patch('/api/v1/auth/me')
      .set('Cookie', ownerA.cookieHeader)
      .set('X-CSRF-Token', ownerA.csrf)
      .send({ email: 'owner-updated@tenanta.local' });
    expect(updateSelf.status).toBe(200);
    expect(updateSelf.body.data.user.email).toBe('owner-updated@tenanta.local');

    // Non-admin X-Tenant-Id header is strictly ignored
    const ownerSpoof = await request(app)
      .get('/api/v1/users')
      .set('Cookie', ownerA.cookieHeader)
      .set('X-Tenant-Id', TENANT_B);
    expect(ownerSpoof.status).toBe(200);
    const ownerSpoofIds = (ownerSpoof.body.data.items as Array<{ id: string }>).map((u) => u.id);
    expect(ownerSpoofIds).not.toContain(USER_B_ID);

    // Admin can log in using 'admin' shorthand and access/create across any tenant
    const adminLoginShorthand = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin', password: 'StrongPass!1234' });
    expect(adminLoginShorthand.status).toBe(200);
    const adminCookies = parseCookies(adminLoginShorthand.headers['set-cookie']);
    const adminCookieHeader = `${ACCESS_COOKIE_NAME}=${adminCookies.get(ACCESS_COOKIE_NAME) ?? ''}; ${REFRESH_COOKIE_NAME}=${adminCookies.get(REFRESH_COOKIE_NAME) ?? ''}; ${CSRF_COOKIE_NAME}=${adminCookies.get(CSRF_COOKIE_NAME) ?? ''}`;
    const adminCsrf = adminCookies.get(CSRF_COOKIE_NAME) ?? '';

    // Admin creates a new customer workspace with direct owner credentials
    const directTenant = await request(app)
      .post('/api/v1/tenants')
      .set('Cookie', adminCookieHeader)
      .set('X-CSRF-Token', adminCsrf)
      .send({
        name: 'Customer Bakery',
        slug: 'customer-bakery',
        ownerEmail: 'boss@bakery.local',
        ownerPassword: 'CustomerPass!123',
      });
    expect(directTenant.status).toBe(201);
    const newTenantId = String(directTenant.body.data.tenant.id);
    expect(directTenant.body.data.owner.email).toBe('boss@bakery.local');

    // New customer owner can immediately log in
    const customerLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'boss@bakery.local', password: 'CustomerPass!123' });
    expect(customerLogin.status).toBe(200);

    // Admin can switch into Customer Bakery via X-Tenant-Id and manage its users
    const adminCrossList = await request(app)
      .get('/api/v1/users')
      .set('Cookie', adminCookieHeader)
      .set('X-Tenant-Id', newTenantId);
    expect(adminCrossList.status).toBe(200);
    expect(adminCrossList.body.data.items[0].email).toBe('boss@bakery.local');

    // Even platform_admin cannot delete the protected admin user
    const adminSelfDelete = await request(app)
      .delete(`/api/v1/users/${ADMIN_ID}`)
      .set('Cookie', adminCookieHeader)
      .set('X-CSRF-Token', adminCsrf);
    expect(adminSelfDelete.status).toBe(403);
    expect(adminSelfDelete.body.error.code).toBe('CANNOT_DELETE_ADMIN');
  });
});

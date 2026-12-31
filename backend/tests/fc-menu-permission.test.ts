import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { Env } from '../src/config/env.js';
import type {
  AccountsRepository,
  TenantUserSummary as AccountUserSummary,
} from '../src/modules/accounts/accounts.repository.js';
import type { AuthRepository, AuthUserRecord } from '../src/modules/auth/auth.repository.js';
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
} from '../src/modules/fcommerce/fcommerce.repository.js';
import type { TenantRecord, TenantsRepository } from '../src/modules/tenants/tenants.repository.js';
import { hashPassword } from '../src/utils/password.js';
import { ACCESS_COOKIE_NAME, CSRF_COOKIE_NAME, signAccessToken } from '../src/utils/tokens.js';

const testEnv: Env = {
  NODE_ENV: 'test',
  PORT: 3000,
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/cms_test',
  JWT_SECRET: 'k'.repeat(48),
  JWT_EXPIRES_IN: '15m',
  REFRESH_TOKEN_EXPIRES_IN: '7d',
  FRONTEND_URL: 'http://localhost:4200',
};

const TENANT_CLIENT = '11111111-1111-4111-8111-111111111111';
const OWNER_ID = '22222222-2222-4222-8222-222222222222';
const EDITOR_ID = '33333333-3333-4333-8333-333333333333';
const ADMIN_ID = '99999999-9999-4999-8999-999999999999';

async function createPermissionHarness() {
  const pwHash = await hashPassword('StrongPassword123');
  const tenantMap = new Map<string, TenantRecord>([
    [
      TENANT_CLIENT,
      {
        id: TENANT_CLIENT,
        name: 'Client Bakery',
        slug: 'client-bakery',
        fcMenuEnabled: false,
        storageUsedBytes: 0,
        maxSites: 3,
        maxPagesPerSite: 50,
        maxUsers: 10,
        maxStorageBytes: 100 * 1024 * 1024,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ],
  ]);

  const userMap = new Map<string, AuthUserRecord>([
    [
      OWNER_ID,
      {
        id: OWNER_ID,
        tenantId: TENANT_CLIENT,
        email: 'owner@client.local',
        passwordHash: pwHash,
        role: 'owner',
        isActive: true,
        fcMenuEnabled: null,
        totpSecret: null,
        totpEnabled: false,
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: null,
      },
    ],
    [
      EDITOR_ID,
      {
        id: EDITOR_ID,
        tenantId: TENANT_CLIENT,
        email: 'editor@client.local',
        passwordHash: pwHash,
        role: 'editor',
        isActive: true,
        fcMenuEnabled: null,
        totpSecret: null,
        totpEnabled: false,
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: null,
      },
    ],
    [
      ADMIN_ID,
      {
        id: ADMIN_ID,
        tenantId: TENANT_CLIENT,
        email: 'admin@platform.local',
        passwordHash: pwHash,
        role: 'platform_admin',
        isActive: true,
        fcMenuEnabled: null,
        totpSecret: null,
        totpEnabled: false,
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: null,
      },
    ],
  ]);

  const withTenantFlag = (u: AuthUserRecord | undefined): AuthUserRecord | null => {
    if (!u) return null;
    const t = tenantMap.get(u.tenantId);
    return { ...u, tenantFcMenuEnabled: t?.fcMenuEnabled ?? false };
  };

  const authRepository: AuthRepository = {
    async findUserByEmail(email) {
      for (const u of userMap.values()) {
        if (u.email === email.toLowerCase()) return withTenantFlag(u);
      }
      return null;
    },
    async findUserByIdAndTenant(userId, tenantId) {
      const u = userMap.get(userId);
      return u && u.tenantId === tenantId ? withTenantFlag(u) : null;
    },
    async findUserById(userId) {
      return withTenantFlag(userMap.get(userId));
    },
    async recordFailedLogin() {},
    async recordSuccessfulLogin() {},
    async updatePasswordHash() {},
    async setTotpSecret() {},
    async createRefreshToken() {},
    async findRefreshTokenByHash() {
      return null;
    },
    async revokeRefreshTokenById() {},
    async revokeAllUserRefreshTokens() {},
    async createPasswordReset() {},
    async findPasswordResetByHash() {
      return null;
    },
    async markPasswordResetUsed() {},
    async findInviteByTokenHash() {
      return null;
    },
    async acceptInviteCreateUser() {
      throw new Error('Unused');
    },
    async writeAuditLog() {},
  };

  const tenantsRepository: TenantsRepository = {
    async findById(id) {
      return tenantMap.get(id) ?? null;
    },
    async findBySlug(slug) {
      return [...tenantMap.values()].find((t) => t.slug === slug) ?? null;
    },
    async list() {
      return { items: [...tenantMap.values()], total: tenantMap.size };
    },
    async exportTenantData() {
      return null;
    },
    async createTenantWithOwnerInvite() {
      throw new Error('Unused');
    },
    async updateTenant(id, patch) {
      const existing = tenantMap.get(id);
      if (!existing) return null;
      const updated = { ...existing, ...patch, updatedAt: new Date() };
      tenantMap.set(id, updated);
      return updated;
    },
  };

  const toAccUser = (u: AuthUserRecord): AccountUserSummary => ({
    id: u.id,
    tenantId: u.tenantId,
    email: u.email,
    role: u.role,
    isActive: u.isActive,
    fcMenuEnabled: u.fcMenuEnabled ?? null,
    totpEnabled: u.totpEnabled,
    lastLoginAt: u.lastLoginAt,
    createdAt: new Date(),
  });

  const accountsRepository: AccountsRepository = {
    async listTenantUsers() {
      const items = [...userMap.values()].map(toAccUser);
      return { items, total: items.length };
    },
    async findTenantUserByEmail(_t, email) {
      const found = [...userMap.values()].find((u) => u.email === email.toLowerCase());
      return found ? toAccUser(found) : null;
    },
    async findAnyUserByEmail(email) {
      const found = [...userMap.values()].find((u) => u.email === email.toLowerCase());
      return found ? { id: found.id } : null;
    },
    async findTenantUserById(_t, id) {
      const u = userMap.get(id);
      return u ? toAccUser(u) : null;
    },
    async createUserInvite() {
      throw new Error('Unused');
    },
    async createTenantUser() {
      throw new Error('Unused');
    },
    async updateTenantUser(params) {
      const existing = userMap.get(params.userId);
      if (!existing) return null;
      const updated: AuthUserRecord = {
        ...existing,
        ...(params.email !== undefined ? { email: params.email } : {}),
        ...(params.role !== undefined ? { role: params.role } : {}),
        ...(params.isActive !== undefined ? { isActive: params.isActive } : {}),
        ...(params.fcMenuEnabled !== undefined ? { fcMenuEnabled: params.fcMenuEnabled } : {}),
      };
      userMap.set(updated.id, updated);
      return toAccUser(updated);
    },
    async updateUserActiveStatus() {
      return null;
    },
    async deleteTenantUser() {
      return false;
    },
  };

  let shop: FcShopRecord | null = null;
  const fcommerceRepository: FcommerceRepository = {
    async siteExistsForTenant() {
      return true;
    },
    async findTenantUserById(): Promise<FcTenantUserSummary | null> {
      return null;
    },
    async findShopByTenant(t) {
      return shop && shop.tenantId === t ? { ...shop } : null;
    },
    async createShop(params) {
      shop = {
        id: crypto.randomUUID(),
        tenantId: params.tenantId,
        siteId: params.siteId,
        ownerCmsUserId: params.ownerCmsUserId,
        name: params.name,
        dhakaFeeBdt: params.dhakaFeeBdt,
        outsideFeeBdt: params.outsideFeeBdt,
        dupWindowHours: params.dupWindowHours,
        plan: 'trial',
        trialEndsAt: params.trialEndsAt,
        subscriptionEnds: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      return { ...shop };
    },
    async updateShop(): Promise<FcShopRecord | null> {
      return null;
    },
    async findShopMember(): Promise<FcShopMemberRecord | null> {
      return null;
    },
    async listShopMembers(): Promise<FcShopMemberRecord[]> {
      return [];
    },
    async upsertShopMember(): Promise<FcShopMemberRecord> {
      throw new Error('Unused');
    },
    async findCourierAccount(): Promise<FcCourierAccountRecord | null> {
      return null;
    },
    async upsertCourierKeys(): Promise<FcCourierAccountRecord> {
      throw new Error('Unused');
    },
    async updateWebhookTokenHash(): Promise<FcCourierAccountRecord | null> {
      return null;
    },
    async upsertCustomerForOrder(): Promise<FcCustomerRecord> {
      throw new Error('Unused');
    },
    async findRecentOrderByPhone(): Promise<FcOrderRecord | null> {
      return null;
    },
    async createOrder(): Promise<FcOrderRecord> {
      throw new Error('Unused');
    },
    async listOrders(): Promise<FcOrderRecord[]> {
      return [];
    },
    async findOrderById(): Promise<FcOrderRecord | null> {
      return null;
    },
    async updateOrderAdvance(): Promise<FcOrderRecord | null> {
      return null;
    },
    async listWebsiteOrderSubmissions(): Promise<FcWebsiteSubmissionItem[]> {
      return [];
    },
    async findCustomerByPhone(): Promise<FcCustomerRecord | null> {
      return null;
    },
    async findFraudCache(): Promise<FcFraudScoreCacheRecord | null> {
      return null;
    },
    async upsertFraudCache(): Promise<FcFraudScoreCacheRecord> {
      throw new Error('Unused');
    },
    async recordCourierAuthError(): Promise<FcCourierAccountRecord | null> {
      return null;
    },
    async resetCourierAuthErrors() {},
    async markOrderBooked(): Promise<FcOrderRecord | null> {
      return null;
    },
    async findCourierAccountByShopForWebhook(): Promise<FcCourierAccountRecord | null> {
      return null;
    },
    async recordAndApplyWebhookEvent() {
      return { duplicate: false, updatedOrderId: null };
    },
    async listPayouts(): Promise<FcPayoutRecord[]> {
      return [];
    },
    async upsertPayout(): Promise<FcPayoutRecord> {
      throw new Error('Unused');
    },
    async createSubscriptionRequest(): Promise<FcSubscriptionRecord> {
      throw new Error('Unused');
    },
    async listSubscriptionsByShop(): Promise<FcSubscriptionRecord[]> {
      return [];
    },
    async listAllSubscriptionsForAdmin(): Promise<FcSubscriptionRecord[]> {
      return [];
    },
    async reviewSubscriptionForAdmin(): Promise<FcSubscriptionRecord | null> {
      return null;
    },
    async findPublicOrderByInvoice() {
      return null;
    },
    async isFcMenuEnabledForUser(tenantId, userId) {
      const u = userMap.get(userId);
      const t = tenantMap.get(tenantId);
      return Boolean(u?.fcMenuEnabled ?? t?.fcMenuEnabled ?? false);
    },
  };

  return createApp(testEnv, {
    authRepository,
    tenantsRepository,
    accountsRepository,
    fcommerceRepository,
  });
}

async function authHeaders(
  userId: string,
  tenantId: string,
  role: 'platform_admin' | 'owner' | 'editor' | 'viewer',
) {
  const token = await signAccessToken({ userId, tenantId, role }, testEnv);
  const csrf = crypto.randomBytes(16).toString('hex');
  return {
    Cookie: [`${ACCESS_COOKIE_NAME}=${token}`, `${CSRF_COOKIE_NAME}=${csrf}`],
    'X-CSRF-Token': csrf,
    Origin: testEnv.FRONTEND_URL,
  };
}

describe('Task 20: Admin control to Give & Hide F-Commerce Menu Permission', () => {
  it('enforces platform_admin-only Give/Hide controls at workspace and user levels and propagates to /auth/me & /fc APIs', async () => {
    const app = await createPermissionHarness();
    const adminHeaders = await authHeaders(ADMIN_ID, TENANT_CLIENT, 'platform_admin');
    const ownerHeaders = await authHeaders(OWNER_ID, TENANT_CLIENT, 'owner');
    const editorHeaders = await authHeaders(EDITOR_ID, TENANT_CLIENT, 'editor');

    // Admin always sees F-Commerce enabled
    const adminMe = await request(app).get('/api/v1/auth/me').set(adminHeaders);
    expect(adminMe.status).toBe(200);
    expect(adminMe.body.data.user.fcMenuEnabled).toBe(true);

    // Owner initially lacks F-Commerce permission (default hidden -> 403 on FC routes)
    const ownerMeDenied = await request(app).get('/api/v1/auth/me').set(ownerHeaders);
    expect(ownerMeDenied.body.data.user.fcMenuEnabled).toBe(false);

    const ownerCreateBlocked = await request(app)
      .post('/api/v1/fc/shops')
      .set(ownerHeaders)
      .send({ name: 'Blocked Shop' });
    expect(ownerCreateBlocked.status).toBe(403);
    expect(ownerCreateBlocked.body.error.code).toBe('FC_MENU_PERMISSION_DENIED');

    // Owner cannot self-grant permission via /tenants/:id or /users/:id
    const ownerSelfTenant = await request(app)
      .patch(`/api/v1/tenants/${TENANT_CLIENT}`)
      .set(ownerHeaders)
      .send({ fcMenuEnabled: true });
    expect(ownerSelfTenant.status).toBe(403);

    const ownerSelfUser = await request(app)
      .patch(`/api/v1/users/${OWNER_ID}`)
      .set(ownerHeaders)
      .send({ fcMenuEnabled: true });
    expect(ownerSelfUser.status).toBe(403);

    // Admin grants F-Commerce menu permission to workspace -> Owner & Editor inherit true
    const grantWorkspace = await request(app)
      .patch(`/api/v1/tenants/${TENANT_CLIENT}`)
      .set(adminHeaders)
      .send({ fcMenuEnabled: true });
    expect(grantWorkspace.status).toBe(200);
    expect(grantWorkspace.body.data.tenant.fcMenuEnabled).toBe(true);

    const ownerMeAllowed = await request(app).get('/api/v1/auth/me').set(ownerHeaders);
    expect(ownerMeAllowed.body.data.user.fcMenuEnabled).toBe(true);

    const ownerCreateOk = await request(app)
      .post('/api/v1/fc/shops')
      .set(ownerHeaders)
      .send({ name: 'Maria Bakery FC' });
    expect(ownerCreateOk.status).toBe(201);

    // Admin hides F-Commerce menu specifically for Editor user -> Editor sees false & blocked 403 while Owner keeps access
    const hideEditor = await request(app)
      .patch(`/api/v1/users/${EDITOR_ID}`)
      .set(adminHeaders)
      .send({ fcMenuEnabled: false });
    expect(hideEditor.status).toBe(200);

    const editorMeHidden = await request(app).get('/api/v1/auth/me').set(editorHeaders);
    expect(editorMeHidden.body.data.user.fcMenuEnabled).toBe(false);
    const editorApiBlocked = await request(app).get('/api/v1/fc/shops/me').set(editorHeaders);
    expect(editorApiBlocked.status).toBe(403);

    // Admin hides F-Commerce menu for entire workspace -> Owner also blocked 403
    const hideWorkspace = await request(app)
      .patch(`/api/v1/tenants/${TENANT_CLIENT}`)
      .set(adminHeaders)
      .send({ fcMenuEnabled: false });
    expect(hideWorkspace.status).toBe(200);
    const ownerApiBlockedAfterHide = await request(app).get('/api/v1/fc/shops/me').set(ownerHeaders);
    expect(ownerApiBlockedAfterHide.status).toBe(403);
  });
});

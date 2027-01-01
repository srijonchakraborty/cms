import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { Env } from '../src/config/env.js';
import { decryptSecret, resolveFcVaultKey, verifyWebhookToken } from '../src/modules/fcommerce/crypto.service.js';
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
import { ACCESS_COOKIE_NAME, CSRF_COOKIE_NAME, signAccessToken } from '../src/utils/tokens.js';

const testEnv: Env = {
  NODE_ENV: 'test',
  PORT: 3000,
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/cms_test',
  JWT_SECRET: 'k'.repeat(48),
  JWT_EXPIRES_IN: '15m',
  REFRESH_TOKEN_EXPIRES_IN: '7d',
  FRONTEND_URL: 'http://localhost:4200',
  FC_KEYS_ENCRYPTION_KEY: '11223344556677889900aabbccddeeff'.repeat(2),
};

const TENANT_A = '11111111-1111-4111-8111-111111111111';
const TENANT_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const SITE_A = 'aaaaaaaa-1111-4111-8111-111111111111';
const OWNER_A = '22222222-2222-4222-8222-222222222222';
const EDITOR_A = '33333333-3333-4333-8333-333333333333';
const OWNER_B = '44444444-4444-4444-8444-444444444444';

class MemoryFcommerceStore implements FcommerceRepository {
  shops = new Map<string, FcShopRecord>();
  members = new Map<string, FcShopMemberRecord>();
  couriers = new Map<string, FcCourierAccountRecord>();

  async siteExistsForTenant(tenantId: string, siteId: string): Promise<boolean> {
    return tenantId === TENANT_A && siteId === SITE_A;
  }

  async findTenantUserById(tenantId: string, userId: string): Promise<FcTenantUserSummary | null> {
    if (tenantId === TENANT_A && userId === OWNER_A) {
      return { id: OWNER_A, email: 'owner@tenanta.local', role: 'owner', isActive: true };
    }
    if (tenantId === TENANT_A && userId === EDITOR_A) {
      return { id: EDITOR_A, email: 'mod@tenanta.local', role: 'editor', isActive: true };
    }
    if (tenantId === TENANT_B && userId === OWNER_B) {
      return { id: OWNER_B, email: 'owner@tenantb.local', role: 'owner', isActive: true };
    }
    return null;
  }

  async findShopByTenant(tenantId: string): Promise<FcShopRecord | null> {
    for (const s of this.shops.values()) {
      if (s.tenantId === tenantId) {
        return { ...s };
      }
    }
    return null;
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
    const now = new Date();
    const shop: FcShopRecord = {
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
      createdAt: now,
      updatedAt: now,
    };
    this.shops.set(shop.id, shop);
    this.members.set(`${shop.id}:${params.ownerCmsUserId}`, {
      id: crypto.randomUUID(),
      tenantId: params.tenantId,
      shopId: shop.id,
      cmsUserId: params.ownerCmsUserId,
      displayName: 'Shop Owner',
      role: 'owner',
      isActive: true,
      createdAt: now,
    });
    return { ...shop };
  }

  async updateShop(
    tenantId: string,
    shopId: string,
    _actorUserId: string,
    patch: {
      name?: string;
      siteId?: string | null;
      dhakaFeeBdt?: number;
      outsideFeeBdt?: number;
      dupWindowHours?: number;
    },
  ): Promise<FcShopRecord | null> {
    const existing = this.shops.get(shopId);
    if (!existing || existing.tenantId !== tenantId) {
      return null;
    }
    const updated: FcShopRecord = { ...existing, ...patch, updatedAt: new Date() };
    this.shops.set(shopId, updated);
    return { ...updated };
  }

  async findShopMember(
    tenantId: string,
    shopId: string,
    cmsUserId: string,
  ): Promise<FcShopMemberRecord | null> {
    const m = this.members.get(`${shopId}:${cmsUserId}`);
    return m && m.tenantId === tenantId ? { ...m } : null;
  }

  async listShopMembers(tenantId: string, shopId: string): Promise<FcShopMemberRecord[]> {
    return [...this.members.values()]
      .filter((m) => m.tenantId === tenantId && m.shopId === shopId)
      .map((m) => ({ ...m }));
  }

  async upsertShopMember(params: {
    tenantId: string;
    shopId: string;
    actorUserId: string;
    cmsUserId: string;
    displayName: string;
    role: 'owner' | 'moderator';
    isActive: boolean;
  }): Promise<FcShopMemberRecord> {
    const key = `${params.shopId}:${params.cmsUserId}`;
    const existing = this.members.get(key);
    const rec: FcShopMemberRecord = {
      id: existing?.id ?? crypto.randomUUID(),
      tenantId: params.tenantId,
      shopId: params.shopId,
      cmsUserId: params.cmsUserId,
      displayName: params.displayName,
      role: params.role,
      isActive: params.isActive,
      createdAt: existing?.createdAt ?? new Date(),
    };
    this.members.set(key, rec);
    return { ...rec };
  }

  async findCourierAccount(
    tenantId: string,
    shopId: string,
    provider: string,
  ): Promise<FcCourierAccountRecord | null> {
    const rec = this.couriers.get(`${shopId}:${provider}`);
    return rec && rec.tenantId === tenantId ? { ...rec } : null;
  }

  async upsertCourierKeys(params: {
    tenantId: string;
    shopId: string;
    actorUserId: string;
    provider: string;
    apiKeyEnc: string;
    secretKeyEnc: string;
  }): Promise<FcCourierAccountRecord> {
    const key = `${params.shopId}:${params.provider}`;
    const existing = this.couriers.get(key);
    const rec: FcCourierAccountRecord = {
      id: existing?.id ?? crypto.randomUUID(),
      tenantId: params.tenantId,
      shopId: params.shopId,
      provider: params.provider,
      apiKeyEnc: params.apiKeyEnc,
      secretKeyEnc: params.secretKeyEnc,
      webhookTokenHash: existing?.webhookTokenHash ?? null,
      authErrorCount: 0,
      lastAuthErrorAt: null,
      isValid: true,
      updatedAt: new Date(),
    };
    this.couriers.set(key, rec);
    return { ...rec };
  }

  async updateWebhookTokenHash(params: {
    tenantId: string;
    shopId: string;
    actorUserId: string;
    provider: string;
    webhookTokenHash: string;
  }): Promise<FcCourierAccountRecord | null> {
    const key = `${params.shopId}:${params.provider}`;
    const existing = this.couriers.get(key);
    if (!existing || existing.tenantId !== params.tenantId) {
      return null;
    }
    const updated: FcCourierAccountRecord = {
      ...existing,
      webhookTokenHash: params.webhookTokenHash,
      updatedAt: new Date(),
    };
    this.couriers.set(key, updated);
    return { ...updated };
  }

  async upsertCustomerForOrder(): Promise<FcCustomerRecord> {
    throw new Error('Not used in shop settings test');
  }

  async findRecentOrderByPhone(): Promise<FcOrderRecord | null> {
    return null;
  }

  async createOrder(): Promise<FcOrderRecord> {
    throw new Error('Not used in shop settings test');
  }

  async listOrders(): Promise<FcOrderRecord[]> {
    return [];
  }

  async findOrderById(): Promise<FcOrderRecord | null> {
    return null;
  }

  async updateOrderAdvance(): Promise<FcOrderRecord | null> {
    return null;
  }

  async listWebsiteOrderSubmissions(): Promise<FcWebsiteSubmissionItem[]> {
    return [];
  }

  async findCustomerByPhone(): Promise<FcCustomerRecord | null> {
    return null;
  }

  async findFraudCache(): Promise<FcFraudScoreCacheRecord | null> {
    return null;
  }

  async upsertFraudCache(): Promise<FcFraudScoreCacheRecord> {
    throw new Error('Not used');
  }

  async recordCourierAuthError(): Promise<FcCourierAccountRecord | null> {
    return null;
  }

  async resetCourierAuthErrors(): Promise<void> {}

  async markOrderBooked(): Promise<FcOrderRecord | null> {
    return null;
  }

  async findCourierAccountByShopForWebhook(): Promise<FcCourierAccountRecord | null> {
    return null;
  }

  async recordAndApplyWebhookEvent(): Promise<{ duplicate: boolean; updatedOrderId: string | null }> {
    return { duplicate: false, updatedOrderId: null };
  }

  async listPayouts(): Promise<FcPayoutRecord[]> {
    return [];
  }

  async upsertPayout(): Promise<FcPayoutRecord> {
    throw new Error('Not used');
  }

  async createSubscriptionRequest(): Promise<FcSubscriptionRecord> {
    throw new Error('Not used');
  }

  async listSubscriptionsByShop(): Promise<FcSubscriptionRecord[]> {
    return [];
  }

  async listAllSubscriptionsForAdmin(): Promise<FcSubscriptionRecord[]> {
    return [];
  }

  async reviewSubscriptionForAdmin(): Promise<FcSubscriptionRecord | null> {
    return null;
  }

  async findPublicOrderByInvoice() {
    return null;
  }
}

async function authHeaders(
  userId: string,
  tenantId: string,
  role: 'owner' | 'editor' | 'viewer' | 'platform_admin',
) {
  const token = await signAccessToken({ userId, tenantId, role }, testEnv);
  const csrf = crypto.randomBytes(16).toString('hex');
  return {
    Cookie: [`${ACCESS_COOKIE_NAME}=${token}`, `${CSRF_COOKIE_NAME}=${csrf}`],
    'X-CSRF-Token': csrf,
    Origin: testEnv.FRONTEND_URL,
  };
}

describe('Task 13: F-Commerce shop onboarding, courier vault & team RBAC', () => {
  it('allows owner to onboard shop, encrypts Steadfast keys, rotates webhook token, and manages team', async () => {
    const store = new MemoryFcommerceStore();
    const app = createApp(testEnv, { fcommerceRepository: store });
    const ownerHeaders = await authHeaders(OWNER_A, TENANT_A, 'owner');

    // Create shop bound to Tenant A site
    const createRes = await request(app)
      .post('/api/v1/fc/shops')
      .set(ownerHeaders)
      .send({
        name: "Maria's Cake F-Commerce",
        siteId: SITE_A,
        dhakaFeeBdt: 80,
        outsideFeeBdt: 150,
      });

    expect(createRes.status).toBe(201);
    const shopId = createRes.body.data.shop.id as string;
    expect(createRes.body.data.shop.name).toBe("Maria's Cake F-Commerce");
    expect(createRes.body.data.courier.isConfigured).toBe(false);

    // Save Steadfast credentials and verify encrypted storage + redacted response
    const rawApiKey = 'sf_api_live_key_12345';
    const rawSecret = 'sf_secret_live_key_67890';
    const credRes = await request(app)
      .put('/api/v1/fc/settings/steadfast')
      .set(ownerHeaders)
      .send({ apiKey: rawApiKey, secretKey: rawSecret });

    expect(credRes.status).toBe(200);
    expect(credRes.body.data.isConfigured).toBe(true);
    expect(credRes.body.data.isValid).toBe(true);
    expect(JSON.stringify(credRes.body)).not.toContain(rawApiKey);
    expect(JSON.stringify(credRes.body)).not.toContain(rawSecret);

    const savedAccount = await store.findCourierAccount(TENANT_A, shopId, 'steadfast');
    expect(savedAccount).not.toBeNull();
    expect(savedAccount?.apiKeyEnc).not.toContain(rawApiKey);
    const masterKey = resolveFcVaultKey(testEnv);
    expect(decryptSecret(savedAccount!.apiKeyEnc, masterKey)).toBe(rawApiKey);
    expect(decryptSecret(savedAccount!.secretKeyEnc, masterKey)).toBe(rawSecret);

    // Rotate webhook token
    const tokenRes = await request(app)
      .post('/api/v1/fc/settings/webhook-token')
      .set(ownerHeaders)
      .send({});

    expect(tokenRes.status).toBe(201);
    const bearerToken = tokenRes.body.data.bearerToken as string;
    expect(bearerToken).toMatch(/^fcwh_/);
    expect(tokenRes.body.data.webhookPath).toBe(`/api/v1/fc/webhooks/steadfast/${shopId}`);

    const afterTokenAccount = await store.findCourierAccount(TENANT_A, shopId, 'steadfast');
    expect(verifyWebhookToken(bearerToken, afterTokenAccount!.webhookTokenHash!)).toBe(true);

    // Add moderator team member from same tenant
    const teamRes = await request(app)
      .post('/api/v1/fc/team/members')
      .set(ownerHeaders)
      .send({ cmsUserId: EDITOR_A, displayName: 'Nadia Mod', role: 'moderator', isActive: true });

    expect(teamRes.status).toBe(200);
    expect(teamRes.body.data.role).toBe('moderator');
  });

  it('enforces moderator restrictions (403) and cross-tenant isolation (404)', async () => {
    const store = new MemoryFcommerceStore();
    const app = createApp(testEnv, { fcommerceRepository: store });
    const ownerHeaders = await authHeaders(OWNER_A, TENANT_A, 'owner');
    const editorHeaders = await authHeaders(EDITOR_A, TENANT_A, 'editor');
    const tenantBOwnerHeaders = await authHeaders(OWNER_B, TENANT_B, 'owner');

    // Moderator cannot create shop
    const modCreateRes = await request(app)
      .post('/api/v1/fc/shops')
      .set(editorHeaders)
      .send({ name: 'Unauthorized Shop' });
    expect(modCreateRes.status).toBe(403);

    // Owner creates shop
    await request(app).post('/api/v1/fc/shops').set(ownerHeaders).send({ name: 'Tenant A Shop' });

    // Moderator can read /shops/me overview (role = moderator), cannot alter Steadfast keys or team
    const modOverview = await request(app).get('/api/v1/fc/shops/me').set(editorHeaders);
    expect(modOverview.status).toBe(200);
    expect(modOverview.body.data.role).toBe('moderator');

    const modKeysRes = await request(app)
      .put('/api/v1/fc/settings/steadfast')
      .set(editorHeaders)
      .send({ apiKey: 'hacked', secretKey: 'hacked' });
    expect(modKeysRes.status).toBe(403);

    const modTeamRes = await request(app)
      .post('/api/v1/fc/team/members')
      .set(editorHeaders)
      .send({ cmsUserId: EDITOR_A, role: 'owner' });
    expect(modTeamRes.status).toBe(403);

    // Tenant B owner cannot see Tenant A shop or add Tenant A user
    const tenantBOverview = await request(app).get('/api/v1/fc/shops/me').set(tenantBOwnerHeaders);
    expect(tenantBOverview.status).toBe(404);

    await request(app)
      .post('/api/v1/fc/shops')
      .set(tenantBOwnerHeaders)
      .send({ name: 'Tenant B Shop' });

    const crossTenantUser = await request(app)
      .post('/api/v1/fc/team/members')
      .set(tenantBOwnerHeaders)
      .send({ cmsUserId: OWNER_A, role: 'moderator' });
    expect(crossTenantUser.status).toBe(404);
  });
});

import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { Env } from '../src/config/env.js';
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
  FC_KEYS_ENCRYPTION_KEY: 'aabbccddeeff00112233445566778899'.repeat(2),
};

const TENANT_A = '11111111-1111-4111-8111-111111111111';
const OWNER_A = '22222222-2222-4222-8222-222222222222';

class MemorySecurityStore implements FcommerceRepository {
  shop: FcShopRecord = {
    id: '55555555-5555-4555-8555-555555555555',
    tenantId: TENANT_A,
    siteId: null,
    ownerCmsUserId: OWNER_A,
    name: 'Sec Shop',
    dhakaFeeBdt: 70,
    outsideFeeBdt: 130,
    dupWindowHours: 48,
    plan: 'trial',
    trialEndsAt: new Date(Date.now() + 86400_000),
    subscriptionEnds: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  async siteExistsForTenant(): Promise<boolean> {
    return true;
  }
  async findTenantUserById(): Promise<FcTenantUserSummary | null> {
    return null;
  }
  async findShopByTenant(tenantId: string): Promise<FcShopRecord | null> {
    return tenantId === TENANT_A ? { ...this.shop } : null;
  }
  async createShop(): Promise<FcShopRecord> {
    return { ...this.shop };
  }
  async updateShop(): Promise<FcShopRecord | null> {
    return { ...this.shop };
  }
  async findShopMember(): Promise<FcShopMemberRecord | null> {
    return null;
  }
  async listShopMembers(): Promise<FcShopMemberRecord[]> {
    return [];
  }
  async upsertShopMember(): Promise<FcShopMemberRecord> {
    throw new Error('Unused');
  }
  async findCourierAccount(): Promise<FcCourierAccountRecord | null> {
    return null;
  }
  async upsertCourierKeys(): Promise<FcCourierAccountRecord> {
    throw new Error('Unused');
  }
  async updateWebhookTokenHash(): Promise<FcCourierAccountRecord | null> {
    return null;
  }
  async upsertCustomerForOrder(): Promise<FcCustomerRecord> {
    throw new Error('Unused');
  }
  async findRecentOrderByPhone(): Promise<FcOrderRecord | null> {
    return null;
  }
  async createOrder(): Promise<FcOrderRecord> {
    throw new Error('Unused');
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
    throw new Error('Unused');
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
    throw new Error('Unused');
  }
  async createSubscriptionRequest(): Promise<FcSubscriptionRecord> {
    throw new Error('Unused');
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

describe('Task 19: F-Commerce Security Audit & Hardening', () => {
  it('enforces CSRF Origin and token verification on authenticated F-Commerce mutations', async () => {
    const store = new MemorySecurityStore();
    const app = createApp(testEnv, { fcommerceRepository: store });
    const token = await signAccessToken({ userId: OWNER_A, tenantId: TENANT_A, role: 'owner' }, testEnv);
    const csrf = crypto.randomBytes(16).toString('hex');

    // Missing CSRF header -> 403 CSRF_TOKEN_INVALID
    const noCsrf = await request(app)
      .post('/api/v1/fc/orders')
      .set({
        Cookie: [`${ACCESS_COOKIE_NAME}=${token}`, `${CSRF_COOKIE_NAME}=${csrf}`],
        Origin: testEnv.FRONTEND_URL,
      })
      .send({
        recipientName: 'Test',
        recipientPhone: '01711223344',
        recipientAddress: 'Dhaka',
        deliveryZone: 'dhaka',
        items: [{ name: 'Item', qty: 1, unitPriceBdt: 100 }],
      });
    expect(noCsrf.status).toBe(403);
    expect(noCsrf.body.error.code).toBe('CSRF_TOKEN_INVALID');

    // Spoofed Origin header -> 403 CORS_NOT_ALLOWED
    const badOrigin = await request(app)
      .put('/api/v1/fc/settings/steadfast')
      .set({
        Cookie: [`${ACCESS_COOKIE_NAME}=${token}`, `${CSRF_COOKIE_NAME}=${csrf}`],
        'X-CSRF-Token': csrf,
        Origin: 'https://evil.example',
      })
      .send({ apiKey: '1234', secretKey: '5678' });
    expect(badOrigin.status).toBe(403);
    expect(badOrigin.body.error.code).toBe('CORS_NOT_ALLOWED');

    // Spoofed Referer header without Origin -> 403 CSRF_ORIGIN_MISMATCH
    const badReferer = await request(app)
      .put('/api/v1/fc/settings/steadfast')
      .set({
        Cookie: [`${ACCESS_COOKIE_NAME}=${token}`, `${CSRF_COOKIE_NAME}=${csrf}`],
        'X-CSRF-Token': csrf,
        Referer: 'https://evil.example/attack',
      })
      .send({ apiKey: '1234', secretKey: '5678' });
    expect(badReferer.status).toBe(403);
    expect(badReferer.body.error.code).toBe('CSRF_ORIGIN_MISMATCH');
  });

  it('rejects mass-assignment fields (400) via strict Zod schemas and enforces public rate limiting (429)', async () => {
    const store = new MemorySecurityStore();
    const app = createApp(testEnv, {
      fcommerceRepository: store,
      rateLimitOverrides: { publicReadMax: 2 },
    });
    const token = await signAccessToken({ userId: OWNER_A, tenantId: TENANT_A, role: 'owner' }, testEnv);
    const csrf = crypto.randomBytes(16).toString('hex');
    const headers = {
      Cookie: [`${ACCESS_COOKIE_NAME}=${token}`, `${CSRF_COOKIE_NAME}=${csrf}`],
      'X-CSRF-Token': csrf,
      Origin: testEnv.FRONTEND_URL,
    };

    // Unpermitted fields on create order rejected
    const massAssignOrder = await request(app)
      .post('/api/v1/fc/orders')
      .set(headers)
      .send({
        recipientName: 'Buyer',
        recipientPhone: '01711223344',
        recipientAddress: 'Mirpur, Dhaka',
        deliveryZone: 'dhaka',
        items: [{ name: 'Item', qty: 1, unitPriceBdt: 500 }],
        tenantId: 'hacked',
        status: 'delivered',
      });
    expect(massAssignOrder.status).toBe(400);

    // Unpermitted fields on subscription request rejected
    const massAssignSub = await request(app)
      .post('/api/v1/fc/subscriptions/request')
      .set(headers)
      .send({
        plan: 'growth',
        amountBdt: 1499,
        method: 'bkash',
        trxId: 'TRX9988',
        status: 'active',
      });
    expect(massAssignSub.status).toBe(400);

    // Public parcel lookup enforces 429 rate limit
    await request(app).get('/api/v1/public/fc/track?invoice=FC-1&phoneLast4=1234');
    await request(app).get('/api/v1/public/fc/track?invoice=FC-1&phoneLast4=1234');
    const limited = await request(app).get('/api/v1/public/fc/track?invoice=FC-1&phoneLast4=1234');
    expect(limited.status).toBe(429);
    expect(limited.body.error.code).toBe('RATE_LIMITED');
  });
});

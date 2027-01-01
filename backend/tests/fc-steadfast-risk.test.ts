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
import type { CourierFetchLike } from '../src/modules/fcommerce/steadfast.client.js';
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
const EDITOR_A = '33333333-3333-4333-8333-333333333333';

class MemoryRiskStore implements FcommerceRepository {
  shops = new Map<string, FcShopRecord>();
  members = new Map<string, FcShopMemberRecord>();
  couriers = new Map<string, FcCourierAccountRecord>();
  customers = new Map<string, FcCustomerRecord>();
  cache = new Map<string, FcFraudScoreCacheRecord>();
  orders = new Map<string, FcOrderRecord>();

  async siteExistsForTenant(): Promise<boolean> {
    return true;
  }
  async findTenantUserById(): Promise<FcTenantUserSummary | null> {
    return null;
  }
  async findShopByTenant(tenantId: string): Promise<FcShopRecord | null> {
    for (const s of this.shops.values()) {
      if (s.tenantId === tenantId) return { ...s };
    }
    return null;
  }
  async createShop(
    params: Parameters<FcommerceRepository['createShop']>[0],
  ): Promise<FcShopRecord> {
    const now = new Date();
    const s: FcShopRecord = {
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
    this.shops.set(s.id, s);
    return { ...s };
  }
  async updateShop(): Promise<FcShopRecord | null> {
    return null;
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
  async findCourierAccount(
    tenantId: string,
    shopId: string,
    provider: string,
  ): Promise<FcCourierAccountRecord | null> {
    const rec = this.couriers.get(`${shopId}:${provider}`);
    return rec && rec.tenantId === tenantId ? { ...rec } : null;
  }
  async upsertCourierKeys(
    params: Parameters<FcommerceRepository['upsertCourierKeys']>[0],
  ): Promise<FcCourierAccountRecord> {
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
  async updateWebhookTokenHash(): Promise<FcCourierAccountRecord | null> {
    return null;
  }
  async upsertCustomerForOrder(
    params: Parameters<FcommerceRepository['upsertCustomerForOrder']>[0],
  ): Promise<FcCustomerRecord> {
    const key = `${params.shopId}:${params.phoneNormalized}`;
    const existing = this.customers.get(key);
    const now = new Date();
    const rec: FcCustomerRecord = existing
      ? { ...existing, ownTotalOrders: existing.ownTotalOrders + 1 }
      : {
          id: crypto.randomUUID(),
          tenantId: params.tenantId,
          shopId: params.shopId,
          phoneNormalized: params.phoneNormalized,
          name: params.name,
          defaultDistrict: params.district,
          defaultAddress: params.address,
          ownTotalOrders: 1,
          ownDelivered: 0,
          ownReturned: 0,
          createdAt: now,
          updatedAt: now,
        };
    this.customers.set(key, rec);
    return { ...rec };
  }
  async findRecentOrderByPhone(): Promise<FcOrderRecord | null> {
    return null;
  }
  async createOrder(
    params: Parameters<FcommerceRepository['createOrder']>[0],
  ): Promise<FcOrderRecord> {
    const now = new Date();
    const o: FcOrderRecord = {
      id: crypto.randomUUID(),
      tenantId: params.tenantId,
      shopId: params.shopId,
      sourceSubmissionId: params.sourceSubmissionId,
      invoiceCode: params.invoiceCode,
      customerId: params.customerId,
      createdByUserId: params.createdByUserId,
      approvedByUserId: null,
      rawMessage: params.rawMessage,
      recipientName: params.recipientName,
      recipientPhone: params.recipientPhone,
      district: params.district,
      recipientAddress: params.recipientAddress,
      deliveryZone: params.deliveryZone,
      itemsJson: params.itemsJson,
      subtotalBdt: params.subtotalBdt,
      deliveryChargeBdt: params.deliveryChargeBdt,
      advancePaidBdt: params.advancePaidBdt,
      advanceTrxId: params.advanceTrxId,
      advanceVerified: params.advanceVerified,
      codAmountBdt: params.codAmountBdt,
      cogsBdt: params.cogsBdt,
      riskLevelSnapshot: null,
      riskOverrideNote: null,
      status: 'draft',
      consignmentId: null,
      trackingCode: null,
      courierStatus: null,
      courierFeeBdt: 0,
      returnFeeBdt: 0,
      codFeeBdt: 0,
      bookedAt: null,
      deliveredAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.orders.set(o.id, o);
    return { ...o };
  }
  async listOrders(): Promise<FcOrderRecord[]> {
    return [...this.orders.values()];
  }
  async findOrderById(tenantId: string, shopId: string, orderId: string): Promise<FcOrderRecord | null> {
    const o = this.orders.get(orderId);
    return o && o.tenantId === tenantId && o.shopId === shopId ? { ...o } : null;
  }
  async updateOrderAdvance(
    params: Parameters<FcommerceRepository['updateOrderAdvance']>[0],
  ): Promise<FcOrderRecord | null> {
    const o = this.orders.get(params.orderId);
    if (!o) return null;
    const updated: FcOrderRecord = {
      ...o,
      advancePaidBdt: params.advancePaidBdt,
      advanceTrxId: params.advanceTrxId,
      advanceVerified: params.advanceVerified,
      codAmountBdt: params.codAmountBdt,
    };
    this.orders.set(updated.id, updated);
    return { ...updated };
  }
  async listWebsiteOrderSubmissions(): Promise<FcWebsiteSubmissionItem[]> {
    return [];
  }
  async findCustomerByPhone(
    tenantId: string,
    shopId: string,
    phoneNormalized: string,
  ): Promise<FcCustomerRecord | null> {
    const c = this.customers.get(`${shopId}:${phoneNormalized}`);
    return c && c.tenantId === tenantId ? { ...c } : null;
  }
  async findFraudCache(
    tenantId: string,
    shopId: string,
    phoneNormalized: string,
  ): Promise<FcFraudScoreCacheRecord | null> {
    const c = this.cache.get(`${shopId}:${phoneNormalized}`);
    return c && c.tenantId === tenantId ? { ...c } : null;
  }
  async upsertFraudCache(
    params: Parameters<FcommerceRepository['upsertFraudCache']>[0],
  ): Promise<FcFraudScoreCacheRecord> {
    const rec: FcFraudScoreCacheRecord = {
      id: crypto.randomUUID(),
      ...params,
    };
    this.cache.set(`${params.shopId}:${params.phoneNormalized}`, rec);
    return { ...rec };
  }
  async recordCourierAuthError(
    _tenantId: string,
    accountId: string,
    strikeLimit: number,
  ): Promise<FcCourierAccountRecord | null> {
    for (const [k, acc] of this.couriers.entries()) {
      if (acc.id === accountId) {
        const nextCount = acc.authErrorCount + 1;
        const updated: FcCourierAccountRecord = {
          ...acc,
          authErrorCount: nextCount,
          lastAuthErrorAt: new Date(),
          isValid: nextCount < strikeLimit,
        };
        this.couriers.set(k, updated);
        return { ...updated };
      }
    }
    return null;
  }
  async resetCourierAuthErrors(): Promise<void> {}
  async markOrderBooked(
    params: Parameters<FcommerceRepository['markOrderBooked']>[0],
  ): Promise<FcOrderRecord | null> {
    const o = this.orders.get(params.orderId);
    if (!o) return null;
    const updated: FcOrderRecord = {
      ...o,
      status: 'booked',
      consignmentId: params.consignmentId,
      trackingCode: params.trackingCode,
      courierStatus: params.courierStatus,
      riskLevelSnapshot: params.riskLevelSnapshot,
      riskOverrideNote: params.riskOverrideNote,
      approvedByUserId: params.actorUserId,
      bookedAt: new Date(),
    };
    this.orders.set(updated.id, updated);
    return { ...updated };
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

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Task 16: Steadfast fraud cache, Red risk gate, sanitizer & 401/idempotency resilience', () => {
  it('enforces 14-day risk cache, blocks Red orders for moderators until advance/override, and sanitizes booking payload', async () => {
    const store = new MemoryRiskStore();
    const calls: Array<{ url: string; body?: Record<string, unknown> }> = [];
    let createCalls = 0;

    const steadfastFetch: CourierFetchLike = async (url, init) => {
      const parsedBody = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined;
      calls.push({ url, body: parsedBody });

      if (url.includes('/fraud_check/score/01999999999')) {
        return jsonResponse(200, {
          score: 25,
          delivery_ratio: 42,
          return_ratio: 58,
          cancellation_ratio: 0,
        });
      }
      if (url.includes('/create_order')) {
        createCalls += 1;
        // Simulate first attempt network/timeout failure; second check via status_by_invoice finds existing consignment
        if (createCalls === 1) {
          throw new Error('ECONNRESET');
        }
        return jsonResponse(200, {
          consignment: { consignment_id: 778899, tracking_code: 'TRK7788', status: 'in_review' },
        });
      }
      if (url.includes('/status_by_invoice/')) {
        return jsonResponse(200, {
          consignment: { consignment_id: 778899, tracking_code: 'TRK7788', delivery_status: 'in_review' },
        });
      }
      return jsonResponse(404, { message: 'Not found' });
    };

    const app = createApp(testEnv, { fcommerceRepository: store, steadfastFetch });
    const ownerHeaders = await authHeaders(OWNER_A, TENANT_A, 'owner');
    const modHeaders = await authHeaders(EDITOR_A, TENANT_A, 'editor');

    await request(app).post('/api/v1/fc/shops').set(ownerHeaders).send({ name: 'Bakery BD' });
    await request(app)
      .put('/api/v1/fc/settings/steadfast')
      .set(ownerHeaders)
      .send({ apiKey: 'sf_key_ok', secretKey: 'sf_sec_ok' });

    // 1st risk call hits Steadfast; 2nd uses 14-day cache
    const r1 = await request(app).get('/api/v1/fc/risk/01999999999').set(modHeaders);
    expect(r1.status).toBe(200);
    expect(r1.body.data.riskLevel).toBe('red');
    expect(r1.body.data.fromCache).toBe(false);

    const r2 = await request(app).get('/api/v1/fc/risk/01999999999').set(modHeaders);
    expect(r2.status).toBe(200);
    expect(r2.body.data.fromCache).toBe(true);
    expect(calls.filter((c) => c.url.includes('/fraud_check/score/'))).toHaveLength(1);

    // Create high-risk order with unsafe delimiter characters in address
    const orderRes = await request(app)
      .post('/api/v1/fc/orders')
      .set(modHeaders)
      .send({
        recipientName: 'Risky {Buyer}',
        recipientPhone: '01999999999',
        recipientAddress: 'Road 4; <Dhanmondi> $Dhaka',
        deliveryZone: 'dhaka',
        items: [{ name: 'Gift Cake', qty: 1, unitPriceBdt: 1200 }],
      });
    const orderId = orderRes.body.data.order.id as string;

    // Moderator blocked by Red risk gate without advance verification
    const blockedBook = await request(app)
      .post(`/api/v1/fc/orders/${orderId}/book`)
      .set(modHeaders)
      .send({ riskOverrideNote: 'I am moderator trying override' });
    expect(blockedBook.status).toBe(422);
    expect(blockedBook.body.error.code).toBe('RISK_GATE_ADVANCE_REQUIRED');

    // Owner override succeeds AND status_by_invoice pre-check handles timeout cleanly without duplicate create_order
    const ownerBook = await request(app)
      .post(`/api/v1/fc/orders/${orderId}/book`)
      .set(ownerHeaders)
      .send({ riskOverrideNote: 'Verified repeat buyer via WhatsApp call' });
    expect(ownerBook.status).toBe(200);
    expect(ownerBook.body.data.order.consignmentId).toBe('778899');
    expect(ownerBook.body.data.order.status).toBe('booked');

    const sentCreate = calls.find((c) => c.url.includes('/create_order'))?.body;
    expect(sentCreate?.['recipient_name']).toBe('Risky Buyer');
    expect(String(sentCreate?.['recipient_address'])).not.toMatch(/[{};<>$]/);
  });

  it('triggers 3-strike 401 circuit breaker on repeated Steadfast auth errors and handles 429 cache fallback', async () => {
    const store = new MemoryRiskStore();
    let mode: 'ok_cache' | '429' | '401' = 'ok_cache';

    const steadfastFetch: CourierFetchLike = async (url) => {
      if (mode === '401') {
        return jsonResponse(401, { message: 'Invalid keys' });
      }
      if (mode === '429') {
        return jsonResponse(429, { message: 'Rate limit exceeded' });
      }
      if (url.includes('/fraud_check/score/')) {
        return jsonResponse(200, { score: 88, delivery_ratio: 92, return_ratio: 8 });
      }
      return jsonResponse(404, {});
    };

    const app = createApp(testEnv, { fcommerceRepository: store, steadfastFetch });
    const ownerHeaders = await authHeaders(OWNER_A, TENANT_A, 'owner');
    const shopRes = await request(app)
      .post('/api/v1/fc/shops')
      .set(ownerHeaders)
      .send({ name: 'Circuit Shop' });
    const shopId = shopRes.body.data.shop.id as string;
    await request(app)
      .put('/api/v1/fc/settings/steadfast')
      .set(ownerHeaders)
      .send({ apiKey: 'bad_key', secretKey: 'bad_sec' });

    // Seed expired cache for phone 01811111111 then simulate 429 fallback
    store.cache.set(`${shopId}:01811111111`, {
      id: crypto.randomUUID(),
      tenantId: TENANT_A,
      shopId,
      phoneNormalized: '01811111111',
      score: 91,
      riskLevel: 'green',
      deliveryRatio: 93,
      returnRatio: 7,
      cancellationRatio: 0,
      volumeBand: 'high',
      rawResponse: {},
      checkedAt: new Date(Date.now() - 20 * 86400_000),
      expiresAt: new Date(Date.now() - 86400_000),
    });
    mode = '429';
    const rateFallback = await request(app).get('/api/v1/fc/risk/01811111111').set(ownerHeaders);
    expect(rateFallback.status).toBe(200);
    expect(rateFallback.body.data.riskLevel).toBe('green');
    expect(rateFallback.body.data.degraded).toBe(true);

    // 3 consecutive 401 calls trip circuit breaker
    mode = '401';
    for (let i = 0; i < 3; i += 1) {
      await request(app).get(`/api/v1/fc/risk/0170000000${i}`).set(ownerHeaders);
    }

    const overviewRes = await request(app).get('/api/v1/fc/shops/me').set(ownerHeaders);
    expect(overviewRes.body.data.courier.isValid).toBe(false);
    expect(overviewRes.body.data.courier.authErrorCount).toBe(3);
  });
});

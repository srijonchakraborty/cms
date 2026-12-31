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

class MemoryWebhookStore implements FcommerceRepository {
  shops = new Map<string, FcShopRecord>();
  couriers = new Map<string, FcCourierAccountRecord>();
  customers = new Map<string, FcCustomerRecord>();
  orders = new Map<string, FcOrderRecord>();
  events = new Set<string>();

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
    const c = this.couriers.get(`${shopId}:${provider}`);
    return c && c.tenantId === tenantId ? { ...c } : null;
  }
  async upsertCourierKeys(
    params: Parameters<FcommerceRepository['upsertCourierKeys']>[0],
  ): Promise<FcCourierAccountRecord> {
    const key = `${params.shopId}:${params.provider}`;
    const rec: FcCourierAccountRecord = {
      id: crypto.randomUUID(),
      tenantId: params.tenantId,
      shopId: params.shopId,
      provider: params.provider,
      apiKeyEnc: params.apiKeyEnc,
      secretKeyEnc: params.secretKeyEnc,
      webhookTokenHash: this.couriers.get(key)?.webhookTokenHash ?? null,
      authErrorCount: 0,
      lastAuthErrorAt: null,
      isValid: true,
      updatedAt: new Date(),
    };
    this.couriers.set(key, rec);
    return { ...rec };
  }
  async updateWebhookTokenHash(
    params: Parameters<FcommerceRepository['updateWebhookTokenHash']>[0],
  ): Promise<FcCourierAccountRecord | null> {
    const key = `${params.shopId}:${params.provider}`;
    const acc = this.couriers.get(key);
    if (!acc) return null;
    const updated = { ...acc, webhookTokenHash: params.webhookTokenHash };
    this.couriers.set(key, updated);
    return { ...updated };
  }
  async upsertCustomerForOrder(
    params: Parameters<FcommerceRepository['upsertCustomerForOrder']>[0],
  ): Promise<FcCustomerRecord> {
    const now = new Date();
    const rec: FcCustomerRecord = {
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
    this.customers.set(rec.id, rec);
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
      status: 'booked',
      consignmentId: '991122',
      trackingCode: 'TRK9911',
      courierStatus: 'in_review',
      courierFeeBdt: 0,
      returnFeeBdt: 0,
      codFeeBdt: 0,
      bookedAt: now,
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
  async findCourierAccountByShopForWebhook(
    shopId: string,
    provider: string,
  ): Promise<FcCourierAccountRecord | null> {
    return this.couriers.get(`${shopId}:${provider}`) ?? null;
  }
  async recordAndApplyWebhookEvent(
    params: Parameters<FcommerceRepository['recordAndApplyWebhookEvent']>[0],
  ): Promise<{ duplicate: boolean; updatedOrderId: string | null }> {
    if (this.events.has(params.dedupeKey)) {
      return { duplicate: true, updatedOrderId: null };
    }
    this.events.add(params.dedupeKey);

    for (const [id, o] of this.orders.entries()) {
      if (o.shopId === params.shopId && o.consignmentId === params.consignmentId) {
        const nextStatus = params.mappedStatus ?? o.status;
        const cust = this.customers.get(o.customerId);
        if (cust && o.status !== nextStatus && nextStatus === 'delivered') {
          this.customers.set(cust.id, { ...cust, ownDelivered: cust.ownDelivered + 1 });
        }
        this.orders.set(id, {
          ...o,
          status: nextStatus,
          courierStatus: params.courierStatus,
          courierFeeBdt: params.courierFeeBdt ?? o.courierFeeBdt,
        });
        return { duplicate: false, updatedOrderId: id };
      }
    }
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

describe('Task 16: Steadfast Bearer webhook authentication & replay deduplication', () => {
  it('bypasses browser CSRF checks, enforces Bearer timingSafeEqual auth, updates order & deduplicates replays', async () => {
    const store = new MemoryWebhookStore();
    const app = createApp(testEnv, { fcommerceRepository: store });

    const token = await signAccessToken({ userId: OWNER_A, tenantId: TENANT_A, role: 'owner' }, testEnv);
    const csrf = crypto.randomBytes(16).toString('hex');
    const ownerHeaders = {
      Cookie: [`${ACCESS_COOKIE_NAME}=${token}`, `${CSRF_COOKIE_NAME}=${csrf}`],
      'X-CSRF-Token': csrf,
      Origin: testEnv.FRONTEND_URL,
    };

    const shopRes = await request(app).post('/api/v1/fc/shops').set(ownerHeaders).send({ name: 'Hook Shop' });
    const shopId = shopRes.body.data.shop.id as string;
    await request(app)
      .put('/api/v1/fc/settings/steadfast')
      .set(ownerHeaders)
      .send({ apiKey: 'sf_k', secretKey: 'sf_s' });
    const hookCfg = await request(app)
      .post('/api/v1/fc/settings/webhook-token')
      .set(ownerHeaders)
      .send({});
    const bearerToken = hookCfg.body.data.bearerToken as string;

    const orderRes = await request(app)
      .post('/api/v1/fc/orders')
      .set(ownerHeaders)
      .send({
        recipientName: 'Sadia',
        recipientPhone: '01711223344',
        recipientAddress: 'Gulshan 1, Dhaka',
        deliveryZone: 'dhaka',
        items: [{ name: 'Pastry Box', qty: 1, unitPriceBdt: 900 }],
      });
    const orderId = orderRes.body.data.order.id as string;

    // Wrong token -> 401 (no CSRF error!)
    const badRes = await request(app)
      .post(`/api/v1/fc/webhooks/steadfast/${shopId}`)
      .set('Authorization', 'Bearer wrong-token')
      .send({ consignment_id: 991122, status: 'delivered' });
    expect(badRes.status).toBe(401);

    // Valid Bearer webhook without any CSRF cookie or Origin
    const okRes = await request(app)
      .post(`/api/v1/fc/webhooks/steadfast/${shopId}`)
      .set('Authorization', `Bearer ${bearerToken}`)
      .send({ consignment_id: 991122, status: 'delivered', delivery_charge: 70 });
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.duplicate).toBe(false);
    expect(okRes.body.data.updatedOrderId).toBe(orderId);

    // Replay with identical payload -> deduplicated cleanly
    const replayRes = await request(app)
      .post(`/api/v1/fc/webhooks/steadfast/${shopId}`)
      .set('Authorization', `Bearer ${bearerToken}`)
      .send({ consignment_id: 991122, status: 'delivered', delivery_charge: 70 });
    expect(replayRes.status).toBe(200);
    expect(replayRes.body.data.duplicate).toBe(true);

    const updatedOrder = await request(app).get(`/api/v1/fc/orders/${orderId}`).set(ownerHeaders);
    expect(updatedOrder.body.data.status).toBe('delivered');
    expect(updatedOrder.body.data.courierFeeBdt).toBe(70);
  });
});

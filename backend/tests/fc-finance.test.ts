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
import { escapeCsvCell } from '../src/modules/fcommerce/finance.service.js';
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
const PLATFORM_ADMIN = '99999999-9999-4999-8999-999999999999';

class MemoryFinanceStore implements FcommerceRepository {
  shops = new Map<string, FcShopRecord>();
  members = new Map<string, FcShopMemberRecord>();
  couriers = new Map<string, FcCourierAccountRecord>();
  orders = new Map<string, FcOrderRecord>();
  payouts = new Map<string, FcPayoutRecord>();
  subscriptions = new Map<string, FcSubscriptionRecord>();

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
    this.members.set(EDITOR_A, {
      id: crypto.randomUUID(),
      tenantId: params.tenantId,
      shopId: s.id,
      cmsUserId: EDITOR_A,
      displayName: 'Nadia Mod',
      role: 'moderator',
      isActive: true,
      createdAt: now,
    });
    return { ...s };
  }
  async updateShop(): Promise<FcShopRecord | null> {
    return null;
  }
  async findShopMember(_t: string, _s: string, cmsUserId: string): Promise<FcShopMemberRecord | null> {
    return this.members.get(cmsUserId) ?? null;
  }
  async listShopMembers(): Promise<FcShopMemberRecord[]> {
    return [...this.members.values()];
  }
  async upsertShopMember(): Promise<FcShopMemberRecord> {
    throw new Error('Unused');
  }
  async findCourierAccount(
    _t: string,
    shopId: string,
    provider: string,
  ): Promise<FcCourierAccountRecord | null> {
    return this.couriers.get(`${shopId}:${provider}`) ?? null;
  }
  async upsertCourierKeys(
    params: Parameters<FcommerceRepository['upsertCourierKeys']>[0],
  ): Promise<FcCourierAccountRecord> {
    const rec: FcCourierAccountRecord = {
      id: crypto.randomUUID(),
      tenantId: params.tenantId,
      shopId: params.shopId,
      provider: params.provider,
      apiKeyEnc: params.apiKeyEnc,
      secretKeyEnc: params.secretKeyEnc,
      webhookTokenHash: null,
      authErrorCount: 0,
      lastAuthErrorAt: null,
      isValid: true,
      updatedAt: new Date(),
    };
    this.couriers.set(`${params.shopId}:${params.provider}`, rec);
    return { ...rec };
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
  async listOrders(tenantId: string, shopId: string): Promise<FcOrderRecord[]> {
    return [...this.orders.values()].filter((o) => o.tenantId === tenantId && o.shopId === shopId);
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
  async listPayouts(tenantId: string, shopId: string): Promise<FcPayoutRecord[]> {
    return [...this.payouts.values()].filter((p) => p.tenantId === tenantId && p.shopId === shopId);
  }
  async upsertPayout(
    params: Parameters<FcommerceRepository['upsertPayout']>[0],
  ): Promise<FcPayoutRecord> {
    const rec: FcPayoutRecord = {
      id: crypto.randomUUID(),
      ...params,
      syncedAt: new Date(),
    };
    this.payouts.set(`${params.shopId}:${params.externalPaymentId}`, rec);
    return { ...rec };
  }
  async createSubscriptionRequest(
    params: Parameters<FcommerceRepository['createSubscriptionRequest']>[0],
  ): Promise<FcSubscriptionRecord> {
    const rec: FcSubscriptionRecord = {
      id: crypto.randomUUID(),
      tenantId: params.tenantId,
      shopId: params.shopId,
      plan: params.plan,
      amountBdt: params.amountBdt,
      method: params.method,
      trxId: params.trxId,
      status: 'pending',
      reviewedByUserId: null,
      periodEnd: null,
      createdAt: new Date(),
    };
    this.subscriptions.set(rec.id, rec);
    return { ...rec };
  }
  async listSubscriptionsByShop(tenantId: string, shopId: string): Promise<FcSubscriptionRecord[]> {
    return [...this.subscriptions.values()].filter(
      (s) => s.tenantId === tenantId && s.shopId === shopId,
    );
  }
  async listAllSubscriptionsForAdmin(): Promise<FcSubscriptionRecord[]> {
    return [...this.subscriptions.values()];
  }
  async reviewSubscriptionForAdmin(
    params: Parameters<FcommerceRepository['reviewSubscriptionForAdmin']>[0],
  ): Promise<FcSubscriptionRecord | null> {
    const existing = this.subscriptions.get(params.subscriptionId);
    if (!existing) return null;
    const periodEnd =
      params.status === 'active'
        ? new Date(Date.now() + params.periodDays * 86400_000)
        : null;
    const updated: FcSubscriptionRecord = {
      ...existing,
      status: params.status,
      reviewedByUserId: params.adminUserId,
      periodEnd,
    };
    this.subscriptions.set(updated.id, updated);
    if (params.status === 'active' && periodEnd) {
      const shop = this.shops.get(existing.shopId);
      if (shop) {
        this.shops.set(shop.id, { ...shop, plan: existing.plan, subscriptionEnds: periodEnd });
      }
    }
    return { ...updated };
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

describe('Task 17: COD Money Tracker, Moderator Stats, CSV Injection Protection & Subscriptions', () => {
  it('calculates COD metrics, syncs Steadfast payouts, blocks moderators (403), escapes CSV formulas, and handles bKash admin review', async () => {
    const store = new MemoryFinanceStore();
    const steadfastFetch: CourierFetchLike = async () =>
      new Response(
        JSON.stringify({
          payments: [
            { id: 'PAY-100', amount: 1500, expected_amount: 1650, created_at: '2026-12-30' },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );

    const app = createApp(testEnv, { fcommerceRepository: store, steadfastFetch });
    const ownerHeaders = await authHeaders(OWNER_A, TENANT_A, 'owner');
    const modHeaders = await authHeaders(EDITOR_A, TENANT_A, 'editor');
    const adminHeaders = await authHeaders(PLATFORM_ADMIN, TENANT_A, 'platform_admin');

    const shopRes = await request(app).post('/api/v1/fc/shops').set(ownerHeaders).send({ name: 'Money Shop' });
    const shopId = shopRes.body.data.shop.id as string;
    await request(app)
      .put('/api/v1/fc/settings/steadfast')
      .set(ownerHeaders)
      .send({ apiKey: 'sf_ok', secretKey: 'sf_ok' });

    const now = new Date();
    const mkOrder = (patch: Partial<FcOrderRecord>): FcOrderRecord => ({
      id: crypto.randomUUID(),
      tenantId: TENANT_A,
      shopId,
      sourceSubmissionId: null,
      invoiceCode: `FC-${Math.random().toString().slice(2, 6)}`,
      customerId: crypto.randomUUID(),
      createdByUserId: EDITOR_A,
      approvedByUserId: OWNER_A,
      rawMessage: null,
      recipientName: 'Buyer',
      recipientPhone: '01711223344',
      district: 'Dhaka',
      recipientAddress: 'Mirpur',
      deliveryZone: 'dhaka',
      itemsJson: [{ name: 'Cake', qty: 1, unitPriceBdt: 1500 }],
      subtotalBdt: 1500,
      deliveryChargeBdt: 70,
      advancePaidBdt: 0,
      advanceTrxId: null,
      advanceVerified: false,
      codAmountBdt: 1570,
      cogsBdt: 800,
      riskLevelSnapshot: 'green',
      riskOverrideNote: null,
      status: 'delivered',
      consignmentId: 'C1',
      trackingCode: 'T1',
      courierStatus: 'delivered',
      courierFeeBdt: 70,
      returnFeeBdt: 0,
      codFeeBdt: 15,
      bookedAt: now,
      deliveredAt: now,
      createdAt: now,
      updatedAt: now,
      ...patch,
    });

    // Delivered order (net margin: 1500 - 800 - 85 = 615)
    store.orders.set('o1', mkOrder({ id: 'o1', recipientName: '=cmd|"/C calc"!A0' }));
    // Returned order (2-way return loss = 130)
    store.orders.set(
      'o2',
      mkOrder({
        id: 'o2',
        status: 'returned',
        deliveryChargeBdt: 130,
        returnFeeBdt: 130,
        courierFeeBdt: 0,
        codFeeBdt: 0,
        riskOverrideNote: 'Owner approved',
      }),
    );
    // In-transit parcel (pending COD = 1200)
    store.orders.set(
      'o3',
      mkOrder({ id: 'o3', status: 'in_transit', codAmountBdt: 1200, courierFeeBdt: 0, codFeeBdt: 0 }),
    );

    // Sync payouts (received 1500 vs expected 1650 -> discrepancy -150)
    const syncRes = await request(app).post('/api/v1/fc/finance/sync').set(ownerHeaders).send({});
    expect(syncRes.status).toBe(200);
    expect(syncRes.body.data[0].discrepancyBdt).toBe(-150);

    // Finance summary
    const sumRes = await request(app).get('/api/v1/fc/finance/summary').set(ownerHeaders);
    expect(sumRes.status).toBe(200);
    expect(sumRes.body.data.twoWayReturnLossBdt).toBe(130);
    expect(sumRes.body.data.discrepancyCount).toBe(1);
    expect(sumRes.body.data.estimatedNetProfitBdt).toBe(485); // 1500 - 800 - 85 - 130

    // Moderator blocked from finance & team/stats
    const modSum = await request(app).get('/api/v1/fc/finance/summary').set(modHeaders);
    expect(modSum.status).toBe(403);
    const modStats = await request(app).get('/api/v1/fc/team/stats').set(modHeaders);
    expect(modStats.status).toBe(403);

    // CSV formula neutralization check
    expect(escapeCsvCell('=1+1')).toBe('"\'=1+1"');
    const csvRes = await request(app).get('/api/v1/fc/finance/export.csv').set(ownerHeaders);
    expect(csvRes.status).toBe(200);
    expect(csvRes.text).toContain('"\'=cmd|""/C calc""!A0"');

    // Team stats
    const statsRes = await request(app).get('/api/v1/fc/team/stats').set(ownerHeaders);
    expect(statsRes.status).toBe(200);
    expect(statsRes.body.data[0].displayName).toBe('Nadia Mod');
    expect(statsRes.body.data[0].redOverridesCount).toBe(1);

    // Owner submits subscription TrxID; non-admin blocked (403); platform_admin activates plan
    const subReq = await request(app)
      .post('/api/v1/fc/subscriptions/request')
      .set(ownerHeaders)
      .send({ plan: 'growth', amountBdt: 1499, method: 'bkash', trxId: 'BKASH882211' });
    expect(subReq.status).toBe(201);
    const subId = subReq.body.data.id as string;

    const ownerReviewBlocked = await request(app)
      .patch(`/api/v1/fc/subscriptions/${subId}/review`)
      .set(ownerHeaders)
      .send({ status: 'active' });
    expect(ownerReviewBlocked.status).toBe(403);

    const adminApprove = await request(app)
      .patch(`/api/v1/fc/subscriptions/${subId}/review`)
      .set(adminHeaders)
      .send({ status: 'active', periodDays: 30 });
    expect(adminApprove.status).toBe(200);
    expect(adminApprove.body.data.status).toBe('active');
  });
});

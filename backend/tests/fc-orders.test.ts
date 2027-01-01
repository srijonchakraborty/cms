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
};

const TENANT_A = '11111111-1111-4111-8111-111111111111';
const TENANT_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const OWNER_A = '22222222-2222-4222-8222-222222222222';
const VIEWER_A = '33333333-3333-4333-8333-333333333333';
const SUB_1 = '99999999-1111-4111-8111-111111111111';

class MemoryOrdersStore implements FcommerceRepository {
  shops = new Map<string, FcShopRecord>();
  members = new Map<string, FcShopMemberRecord>();
  customers = new Map<string, FcCustomerRecord>();
  orders = new Map<string, FcOrderRecord>();
  websiteSubmissions: FcWebsiteSubmissionItem[] = [
    {
      id: SUB_1,
      siteId: 'aaaaaaaa-1111-4111-8111-111111111111',
      formKey: 'contact',
      data: {
        name: 'Tasnim Akter',
        phone: '+8801711002233',
        message: 'Chocolate Fudge Cake 2lb, Mirpur 11 Dhaka',
        referenceUrl: 'https://www.facebook.com/photo/123456',
      },
      createdAt: new Date(),
      alreadyImportedOrderId: null,
    },
  ];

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
  async findCourierAccount(): Promise<FcCourierAccountRecord | null> {
    return null;
  }
  async upsertCourierKeys(): Promise<FcCourierAccountRecord> {
    throw new Error('Unused');
  }
  async updateWebhookTokenHash(): Promise<FcCourierAccountRecord | null> {
    return null;
  }
  async upsertCustomerForOrder(params: {
    tenantId: string;
    shopId: string;
    phoneNormalized: string;
    name: string;
    district: string | null;
    address: string;
  }): Promise<FcCustomerRecord> {
    const key = `${params.shopId}:${params.phoneNormalized}`;
    const existing = this.customers.get(key);
    const now = new Date();
    const c: FcCustomerRecord = existing
      ? { ...existing, ownTotalOrders: existing.ownTotalOrders + 1, updatedAt: now }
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
    this.customers.set(key, c);
    return { ...c };
  }
  async findRecentOrderByPhone(
    tenantId: string,
    shopId: string,
    phoneNormalized: string,
    sinceDate: Date,
  ): Promise<FcOrderRecord | null> {
    for (const o of this.orders.values()) {
      if (
        o.tenantId === tenantId &&
        o.shopId === shopId &&
        o.recipientPhone === phoneNormalized &&
        o.createdAt >= sinceDate
      ) {
        return { ...o };
      }
    }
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
  async listOrders(
    tenantId: string,
    shopId: string,
    filter: { status?: string; q?: string },
  ): Promise<FcOrderRecord[]> {
    return [...this.orders.values()].filter((o) => {
      if (o.tenantId !== tenantId || o.shopId !== shopId) return false;
      if (filter.status && filter.status !== 'all' && o.status !== filter.status) return false;
      if (filter.q && !`${o.invoiceCode} ${o.recipientPhone} ${o.recipientName}`.toLowerCase().includes(filter.q.toLowerCase())) {
        return false;
      }
      return true;
    });
  }
  async findOrderById(tenantId: string, shopId: string, orderId: string): Promise<FcOrderRecord | null> {
    const o = this.orders.get(orderId);
    return o && o.tenantId === tenantId && o.shopId === shopId ? { ...o } : null;
  }
  async updateOrderAdvance(
    params: Parameters<FcommerceRepository['updateOrderAdvance']>[0],
  ): Promise<FcOrderRecord | null> {
    const o = this.orders.get(params.orderId);
    if (!o || o.tenantId !== params.tenantId || o.shopId !== params.shopId) return null;
    const updated: FcOrderRecord = {
      ...o,
      advancePaidBdt: params.advancePaidBdt,
      advanceTrxId: params.advanceTrxId,
      advanceVerified: params.advanceVerified,
      codAmountBdt: params.codAmountBdt,
      updatedAt: new Date(),
    };
    this.orders.set(updated.id, updated);
    return { ...updated };
  }
  async listWebsiteOrderSubmissions(): Promise<FcWebsiteSubmissionItem[]> {
    const imported = new Set(
      [...this.orders.values()]
        .map((o) => o.sourceSubmissionId)
        .filter((v): v is string => Boolean(v)),
    );
    return this.websiteSubmissions.map((s) => ({
      ...s,
      alreadyImportedOrderId: imported.has(s.id) ? 'linked' : null,
    }));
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

describe('Task 15: Paste-to-order AI fallback, BD validation, website form bridge & order CRUD', () => {
  it('parses Bangla/Banglish chat offline, imports website orders, detects 48h duplicates, and updates advance', async () => {
    const store = new MemoryOrdersStore();
    const app = createApp(testEnv, { fcommerceRepository: store });
    const ownerHeaders = await authHeaders(OWNER_A, TENANT_A, 'owner');
    const viewerHeaders = await authHeaders(VIEWER_A, TENANT_A, 'viewer');

    await request(app).post('/api/v1/fc/shops').set(ownerHeaders).send({
      name: "Maria's Cake Shop",
      dhakaFeeBdt: 70,
      outsideFeeBdt: 130,
    });

    // Offline chat parse with Bangla digits and Outside Dhaka location
    const parseRes = await request(app)
      .post('/api/v1/fc/orders/parse')
      .set(ownerHeaders)
      .send({
        rawText: 'Name: Farhana\nPhone: +৮৮০১৭১২৩৪৫৬৭৮\nAddress: Zindabazar, Sylhet\nPrice: 1200 tk\nAdvance: 200',
      });

    expect(parseRes.status).toBe(200);
    expect(parseRes.body.data.parserSource).toBe('heuristic');
    expect(parseRes.body.data.recipientPhone).toBe('01712345678');
    expect(parseRes.body.data.district).toBe('Sylhet');
    expect(parseRes.body.data.deliveryZone).toBe('outside');
    expect(parseRes.body.data.codAmountBdt).toBe(1130); // 1200 + 130 - 200

    // Website orders list
    const webRes = await request(app).get('/api/v1/fc/website-orders').set(ownerHeaders);
    expect(webRes.status).toBe(200);
    expect(webRes.body.data).toHaveLength(1);

    // Create first order from website submission
    const createRes = await request(app)
      .post('/api/v1/fc/orders')
      .set(ownerHeaders)
      .send({
        recipientName: 'Tasnim Akter',
        recipientPhone: '+8801711002233',
        recipientAddress: 'Mirpur 11, Dhaka',
        deliveryZone: 'dhaka',
        items: [{ name: 'Chocolate Fudge Cake 2lb', qty: 1, unitPriceBdt: 1800, cogsBdt: 900 }],
        advancePaidBdt: 300,
        sourceSubmissionId: SUB_1,
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.duplicateWarning).toBeNull();
    expect(createRes.body.data.order.codAmountBdt).toBe(1570); // 1800 + 70 - 300
    const orderId = createRes.body.data.order.id as string;

    // Duplicate phone within 48h flags warning
    const dupRes = await request(app)
      .post('/api/v1/fc/orders')
      .set(ownerHeaders)
      .send({
        recipientName: 'Tasnim Akter',
        recipientPhone: '01711002233',
        recipientAddress: 'Mirpur 11, Dhaka',
        deliveryZone: 'dhaka',
        items: [{ name: 'Cupcake Box', qty: 1, unitPriceBdt: 500 }],
      });
    expect(dupRes.status).toBe(201);
    expect(dupRes.body.data.duplicateWarning.isDuplicate).toBe(true);
    expect(dupRes.body.data.duplicateWarning.recentOrderId).toBe(orderId);

    // Update advance payment recalculates COD server-side
    const advRes = await request(app)
      .patch(`/api/v1/fc/orders/${orderId}/advance`)
      .set(ownerHeaders)
      .send({ advancePaidBdt: 500, advanceTrxId: 'BKASH9988', advanceVerified: true });
    expect(advRes.status).toBe(200);
    expect(advRes.body.data.codAmountBdt).toBe(1370); // 1800 + 70 - 500

    // Viewer cannot create/parse/update advance (403)
    const viewerCreate = await request(app)
      .post('/api/v1/fc/orders')
      .set(viewerHeaders)
      .send({
        recipientName: 'Test',
        recipientPhone: '01711002233',
        recipientAddress: 'Dhaka',
        deliveryZone: 'dhaka',
        items: [{ name: 'Item', qty: 1, unitPriceBdt: 100 }],
      });
    expect(viewerCreate.status).toBe(403);

    // Cross-tenant returns 404
    const tenantBHeaders = await authHeaders(OWNER_A, TENANT_B, 'owner');
    const crossRes = await request(app).get(`/api/v1/fc/orders/${orderId}`).set(tenantBHeaders);
    expect(crossRes.status).toBe(404);
  });
});

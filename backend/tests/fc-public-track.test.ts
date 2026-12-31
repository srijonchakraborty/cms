import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { Env } from '../src/config/env.js';
import type { FcDeliveryZone, FcOrderStatus } from '../src/db/types.js';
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

const testEnv: Env = {
  NODE_ENV: 'test',
  PORT: 3000,
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/cms_test',
  JWT_SECRET: 'k'.repeat(48),
  JWT_EXPIRES_IN: '15m',
  REFRESH_TOKEN_EXPIRES_IN: '7d',
  FRONTEND_URL: 'http://localhost:4200',
};

class MemoryTrackStore implements FcommerceRepository {
  order: FcOrderRecord = {
    id: crypto.randomUUID(),
    tenantId: '11111111-1111-4111-8111-111111111111',
    shopId: '22222222-2222-4222-8222-222222222222',
    sourceSubmissionId: null,
    invoiceCode: 'FC-20261231-TRK01',
    customerId: '33333333-3333-4333-8333-333333333333',
    createdByUserId: null,
    approvedByUserId: null,
    rawMessage: 'Secret customer chat text',
    recipientName: 'Nusrat Jahan',
    recipientPhone: '01711229988',
    district: 'Dhaka',
    recipientAddress: 'House 22, Banani',
    deliveryZone: 'dhaka',
    itemsJson: [],
    subtotalBdt: 1500,
    deliveryChargeBdt: 70,
    advancePaidBdt: 200,
    advanceTrxId: 'BKASH123',
    advanceVerified: true,
    codAmountBdt: 1370,
    cogsBdt: 700,
    riskLevelSnapshot: 'green',
    riskOverrideNote: null,
    status: 'in_transit',
    consignmentId: '888777',
    trackingCode: 'TRK888777',
    courierStatus: 'in_transit',
    courierFeeBdt: 70,
    returnFeeBdt: 0,
    codFeeBdt: 0,
    bookedAt: new Date(),
    deliveredAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  async siteExistsForTenant(): Promise<boolean> {
    return false;
  }
  async findTenantUserById(): Promise<FcTenantUserSummary | null> {
    return null;
  }
  async findShopByTenant(): Promise<FcShopRecord | null> {
    return null;
  }
  async createShop(): Promise<FcShopRecord> {
    throw new Error('Unused');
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
  async findPublicOrderByInvoice(invoiceCode: string): Promise<{
    invoiceCode: string;
    recipientPhone: string;
    status: FcOrderStatus;
    courierStatus: string | null;
    trackingCode: string | null;
    deliveryZone: FcDeliveryZone;
    updatedAt: Date;
  } | null> {
    if (invoiceCode !== this.order.invoiceCode) {
      return null;
    }
    return {
      invoiceCode: this.order.invoiceCode,
      recipientPhone: this.order.recipientPhone,
      status: this.order.status,
      courierStatus: this.order.courierStatus,
      trackingCode: this.order.trackingCode,
      deliveryZone: this.order.deliveryZone,
      updatedAt: this.order.updatedAt,
    };
  }
}

describe('Task 18: Public privacy-safe parcel tracking', () => {
  it('returns parcel milestones for matching invoice + phoneLast4 without exposing PII', async () => {
    const store = new MemoryTrackStore();
    const app = createApp(testEnv, { fcommerceRepository: store });

    const ok = await request(app).get(
      '/api/v1/public/fc/track?invoice=FC-20261231-TRK01&phoneLast4=9988',
    );
    expect(ok.status).toBe(200);
    expect(ok.body.data.invoiceCode).toBe('FC-20261231-TRK01');
    expect(ok.body.data.status).toBe('in_transit');
    expect(ok.body.data.trackingCode).toBe('TRK888777');
    expect(ok.body.data.recipientName).toBeUndefined();
    expect(ok.body.data.recipientPhone).toBeUndefined();
    expect(ok.body.data.recipientAddress).toBeUndefined();
    expect(ok.body.data.codAmountBdt).toBeUndefined();

    // Wrong last 4 digits returns 404
    const wrongPhone = await request(app).get(
      '/api/v1/public/fc/track?invoice=FC-20261231-TRK01&phoneLast4=0000',
    );
    expect(wrongPhone.status).toBe(404);

    // Invalid phoneLast4 format rejected 400
    const badFormat = await request(app).get(
      '/api/v1/public/fc/track?invoice=FC-20261231-TRK01&phoneLast4=ab',
    );
    expect(badFormat.status).toBe(400);
  });
});

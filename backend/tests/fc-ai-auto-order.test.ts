import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { Env } from '../src/config/env.js';
import type { FcOmnichannelService } from '../src/modules/fcommerce/fc-omnichannel.service.js';
import { ACCESS_COOKIE_NAME, CSRF_COOKIE_NAME, signAccessToken } from '../src/utils/tokens.js';
import { MemoryOmniFcBaseStore, MemoryOmnichannelStore } from './helpers/fc-omni-memory.js';

const testEnv: Env = {
  NODE_ENV: 'test',
  PORT: 3000,
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/cms_test',
  JWT_SECRET: 'n'.repeat(48),
  JWT_EXPIRES_IN: '15m',
  REFRESH_TOKEN_EXPIRES_IN: '7d',
  FRONTEND_URL: 'http://localhost:4200',
  FC_KEYS_ENCRYPTION_KEY: '99887766554433221100ffeeddccbbaa'.repeat(2),
  META_APP_ID: 'meta-app-123',
  META_APP_SECRET: 'meta-secret-xyz',
  META_WEBHOOK_VERIFY_TOKEN: 'verify-token-bd',
};

const TENANT_A = '11111111-1111-4111-8111-111111111111';
const OWNER_A = '22222222-2222-4222-8222-222222222222';

async function authCookies(userId: string, tenantId: string) {
  const token = await signAccessToken(
    { userId, tenantId, role: 'platform_admin' },
    testEnv,
  );
  const csrf = 'csrf-auto-order';
  return {
    cookie: [`${ACCESS_COOKIE_NAME}=${token}`, `${CSRF_COOKIE_NAME}=${csrf}`],
    csrf,
  };
}

function signMeta(raw: string): string {
  return (
    'sha256=' +
    crypto
      .createHmac('sha256', testEnv.META_APP_SECRET ?? '')
      .update(Buffer.from(raw, 'utf8'))
      .digest('hex')
  );
}

describe('F-Commerce v3 Stage 3–5: AI Extraction, Catalog Matching, Auto-Green & Sync Status', () => {
  it('matches catalog prices, extracts email & Bangla phone, and auto-books green orders safely', async () => {
    const fcStore = new MemoryOmniFcBaseStore();
    const omniStore = new MemoryOmnichannelStore(fcStore);

    let fraudStatusCode = 200;
    let fraudScoreValue = 92;
    let deliveryRatioValue = 94;
    let returnRatioValue = 6;
    const sentReplies: string[] = [];

    const steadfastFetch = async (url: string) => {
      if (url.includes('/fraud_check/score/')) {
        if (fraudStatusCode === 429) {
          return new Response(JSON.stringify({ message: 'Rate limited' }), { status: 429 });
        }
        return new Response(
          JSON.stringify({
            data: {
              score: fraudScoreValue,
              delivery_ratio: deliveryRatioValue,
              return_ratio: returnRatioValue,
            },
          }),
          { status: 200 },
        );
      }
      if (url.includes('/create_order')) {
        return new Response(
          JSON.stringify({
            consignment: {
              consignment_id: 'CID-GREEN-101',
              tracking_code: 'TRK-GREEN-101',
              status: 'in_review',
            },
          }),
          { status: 200 },
        );
      }
      if (url.includes('/status_by_invoice/')) {
        return new Response(
          JSON.stringify({
            consignment: {
              consignment_id: 'CID-GREEN-101',
              tracking_code: 'TRK-GREEN-101',
              delivery_status: 'delivered',
            },
          }),
          { status: 200 },
        );
      }
      return new Response('{}', { status: 404 });
    };

    const metaFetch = async (url: string, init?: RequestInit) => {
      if (url.includes('/conversations')) {
        return new Response(
          JSON.stringify({
            data: [
              {
                id: 't-conv-1',
                participants: { data: [{ id: 'psid-inquiry', name: 'Inquiry User' }, { id: 'page-rp-1' }] },
                messages: {
                  data: [
                    {
                      id: 'm_fetch_inq_1',
                      message: 'Hi, price koto?',
                      from: { id: 'psid-inquiry', name: 'Inquiry User' },
                      created_time: '2027-01-01T00:10:00Z',
                    },
                  ],
                },
              },
              {
                id: 't-conv-2',
                participants: { data: [{ id: 'psid-red-sync', name: 'Farhana Akter' }, { id: 'page-rp-1' }] },
                messages: {
                  data: [
                    {
                      id: 'm_fetch_ord_1',
                      message:
                        'Name: Farhana Akter\nPhone: 01755667788\nAddress: Dhanmondi 27 Dhaka\nItem: Red Silk Saree\nConfirm order',
                      from: { id: 'psid-red-sync', name: 'Farhana Akter' },
                      created_time: '2027-01-01T00:15:00Z',
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.includes('/me/messages') && init?.body) {
        const parsed = JSON.parse(String(init.body)) as { message?: { text?: string } };
        if (parsed.message?.text) sentReplies.push(parsed.message.text);
        return new Response(JSON.stringify({ message_id: `mid.auto.${sentReplies.length}` }), {
          status: 200,
        });
      }
      return new Response(JSON.stringify({ success: true }), { status: 200 });
    };

    const app = createApp(testEnv, {
      fcommerceRepository: fcStore,
      fcOmnichannelRepository: omniStore,
      steadfastFetch,
      metaFetch,
    });

    const owner = await authCookies(OWNER_A, TENANT_A);

    // 1. Create shop in auto_green mode + save Steadfast keys + connect FB Page + add product catalog
    await request(app)
      .post('/api/v1/fc/shops')
      .set('Cookie', owner.cookie)
      .set('x-csrf-token', owner.csrf)
      .send({
        name: 'Ronger Palki',
        dhakaFeeBdt: 70,
        outsideFeeBdt: 130,
        orderMode: 'auto_green',
      })
      .expect(201);

    await request(app)
      .put('/api/v1/fc/settings/steadfast')
      .set('Cookie', owner.cookie)
      .set('x-csrf-token', owner.csrf)
      .send({ apiKey: 'sf-key-1234', secretKey: 'sf-secret-1234' })
      .expect(200);

    await request(app)
      .post('/api/v1/fc/channels/manual')
      .set('Cookie', owner.cookie)
      .set('x-csrf-token', owner.csrf)
      .send({
        platform: 'messenger',
        pageId: 'page-rp-1',
        pageName: 'Ronger Palki',
        pageToken: 'manual-page-token-abcdef',
      })
      .expect(201);

    await request(app)
      .post('/api/v1/fc/products')
      .set('Cookie', owner.cookie)
      .set('x-csrf-token', owner.csrf)
      .send({
        sku: 'SAREE-RED',
        name: 'Red Silk Saree',
        variant: 'Red',
        unitPriceBdt: 1850,
        cogsBdt: 1100,
      })
      .expect(201);

    // 2. Manual AI Extract checks Bangla digits, email, district alias & catalog price enrichment
    const extractRes = await request(app)
      .post('/api/v1/fc/ai/extract')
      .set('Cookie', owner.cookie)
      .set('x-csrf-token', owner.csrf)
      .send({
        rawText:
          'Name: Nusrat Jahan\nPhone: ০১৭১১-২২৩৩৪৪\nEmail: Nusrat@Example.com\nAddress: GEC Circle, Chittagong\nItem: Red Silk Saree\nঅর্ডার কনফার্ম করুন',
      })
      .expect(200);

    const ext = extractRes.body.data.extraction;
    expect(ext.extractedPhone).toBe('01711223344');
    expect(ext.extractedEmail).toBe('nusrat@example.com');
    expect(ext.extractedDistrict).toBe('Chattogram');
    expect(ext.buyerIntent).toBe('confirming_order');
    expect(ext.extractedItems[0].unitPriceBdt).toBe(1850);
    expect(extractRes.body.data.risk.riskLevel).toBe('green');
    expect(extractRes.body.data.risk.reasons.length).toBeGreaterThan(0);

    // 3. Inbound Messenger message with NEW Green customer triggers auto_green order + booking + tracking reply
    const greenWebhook = JSON.stringify({
      object: 'page',
      entry: [
        {
          id: 'page-rp-1',
          messaging: [
            {
              sender: { id: 'psid-green-buyer' },
              timestamp: Date.now(),
              message: {
                mid: 'm_green_1',
                text: 'Name: Tasnim Akter\nPhone: 01819001122\nEmail: tasnim@bd.test\nAddress: House 12, Road 4, Mirpur 10, Dhaka\nItem: Red Silk Saree\nConfirm order please',
              },
            },
          ],
        },
      ],
    });
    await request(app)
      .post('/api/v1/fc/webhooks/meta')
      .set('Content-Type', 'application/json')
      .set('x-hub-signature-256', signMeta(greenWebhook))
      .send(greenWebhook)
      .expect(200);

    const omniService = app.locals['fcOmnichannelService'] as FcOmnichannelService;
    await omniService.processPendingInboundEvents(10);

    const ordersRes = await request(app)
      .get('/api/v1/fc/orders')
      .set('Cookie', owner.cookie)
      .expect(200);
    expect(ordersRes.body.data).toHaveLength(1);
    const autoOrder = ordersRes.body.data[0];
    expect(autoOrder.placedVia).toBe('ai_auto');
    expect(autoOrder.status).toBe('booked');
    expect(autoOrder.trackingCode).toBe('TRK-GREEN-101');
    expect(autoOrder.fraudScoreSnapshot).toBe(92);
    expect(autoOrder.recipientEmail).toBe('tasnim@bd.test');
    expect(sentReplies[0]).toContain('TRK-GREEN-101');

    // 4. Sync status updates order to delivered
    const syncRes = await request(app)
      .post(`/api/v1/fc/orders/${autoOrder.id}/sync-status`)
      .set('Cookie', owner.cookie)
      .set('x-csrf-token', owner.csrf)
      .send({})
      .expect(200);
    expect(syncRes.body.data.status).toBe('delivered');

    // 5. Degraded 429 or Red risk must NEVER auto-book in auto_green mode
    fraudStatusCode = 429;
    const degradedWebhook = JSON.stringify({
      object: 'page',
      entry: [
        {
          id: 'page-rp-1',
          messaging: [
            {
              sender: { id: 'psid-degraded-buyer' },
              timestamp: Date.now(),
              message: {
                mid: 'm_degraded_1',
                text: 'Name: Karim Mia\nPhone: 01911556677\nAddress: Uttara Sector 7 Dhaka\nItem: Red Silk Saree\nConfirm order',
              },
            },
          ],
        },
      ],
    });
    await request(app)
      .post('/api/v1/fc/webhooks/meta')
      .set('Content-Type', 'application/json')
      .set('x-hub-signature-256', signMeta(degradedWebhook))
      .send(degradedWebhook)
      .expect(200);

    await omniService.processPendingInboundEvents(10);
    const ordersAfterDegraded = await request(app)
      .get('/api/v1/fc/orders')
      .set('Cookie', owner.cookie)
      .expect(200);
    // Degraded 429 plans order as ready_to_book (ai_assisted) and does NOT auto-book Steadfast
    expect(ordersAfterDegraded.body.data).toHaveLength(2);
    const plannedDegraded = ordersAfterDegraded.body.data.find(
      (o: { recipientPhone: string }) => o.recipientPhone === '01911556677',
    );
    expect(plannedDegraded.placedVia).toBe('ai_assisted');
    expect(plannedDegraded.status).toBe('ready_to_book');
    expect(plannedDegraded.consignmentId).toBeNull();

    // 6. Active Fetch from FB Messenger (/inbox/sync) classifies non-order vs Red-risk order
    fraudStatusCode = 200;
    fraudScoreValue = 25;
    deliveryRatioValue = 30;
    returnRatioValue = 70;

    const syncFbRes = await request(app)
      .post('/api/v1/fc/inbox/sync')
      .set('Cookie', owner.cookie)
      .set('x-csrf-token', owner.csrf)
      .send({})
      .expect(200);
    expect(syncFbRes.body.data.fetchedConversations).toBe(2);
    expect(syncFbRes.body.data.importedMessages).toBe(2);
    expect(syncFbRes.body.data.plannedOrders).toBe(1);

    const ordersAfterSync = await request(app)
      .get('/api/v1/fc/orders')
      .set('Cookie', owner.cookie)
      .expect(200);
    const redPlanned = ordersAfterSync.body.data.find(
      (o: { recipientPhone: string }) => o.recipientPhone === '01755667788',
    );
    expect(redPlanned).toBeDefined();
    expect(redPlanned.status).toBe('hold_advance');
    expect(redPlanned.riskLevelSnapshot).toBe('red');
    expect(redPlanned.fraudScoreSnapshot).toBe(25);
    expect(redPlanned.consignmentId).toBeNull();

    // Inquiry thread was classified as non-order (no order created for inquiry user)
    const convosRes = await request(app)
      .get('/api/v1/fc/inbox/conversations')
      .set('Cookie', owner.cookie)
      .expect(200);
    const inquiryConvo = convosRes.body.data.find(
      (c: { senderPsid: string }) => c.senderPsid === 'psid-inquiry',
    );
    expect(inquiryConvo).toBeDefined();
    const inqExtRes = await request(app)
      .get(`/api/v1/fc/ai/extractions/${inquiryConvo.id}`)
      .set('Cookie', owner.cookie)
      .expect(200);
    expect(inqExtRes.body.data[0].buyerIntent).toBe('inquiry');

    // Also verify POST /orders/risk-check works
    const riskPostRes = await request(app)
      .post('/api/v1/fc/orders/risk-check')
      .set('Cookie', owner.cookie)
      .set('x-csrf-token', owner.csrf)
      .send({ phone: '01611998877' })
      .expect(200);
    expect(riskPostRes.body.data.riskLevel).toBe('red');
  });
});

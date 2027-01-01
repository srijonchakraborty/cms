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
  JWT_SECRET: 'm'.repeat(48),
  JWT_EXPIRES_IN: '15m',
  REFRESH_TOKEN_EXPIRES_IN: '7d',
  FRONTEND_URL: 'http://localhost:4200',
  FC_KEYS_ENCRYPTION_KEY: '11223344556677889900aabbccddeeff'.repeat(2),
  META_APP_ID: 'meta-app-123',
  META_APP_SECRET: 'meta-secret-xyz',
  META_WEBHOOK_VERIFY_TOKEN: 'verify-token-bd',
};

const TENANT_A = '11111111-1111-4111-8111-111111111111';
const TENANT_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const OWNER_A = '22222222-2222-4222-8222-222222222222';
const EDITOR_A = '33333333-3333-4333-8333-333333333333';
const OWNER_B = '44444444-4444-4444-8444-444444444444';

async function authCookies(
  userId: string,
  tenantId: string,
  role: 'owner' | 'editor' | 'platform_admin',
) {
  const token = await signAccessToken({ userId, tenantId, role }, testEnv);
  const csrf = 'csrf-meta-test';
  return {
    cookie: [`${ACCESS_COOKIE_NAME}=${token}`, `${CSRF_COOKIE_NAME}=${csrf}`],
    csrf,
  };
}

function signMetaPayload(bodyString: string): string {
  const hex = crypto
    .createHmac('sha256', testEnv.META_APP_SECRET ?? '')
    .update(Buffer.from(bodyString, 'utf8'))
    .digest('hex');
  return `sha256=${hex}`;
}

describe('F-Commerce v3 Stage 1 & 2: Meta Channels, Webhooks & Unified Inbox', () => {
  it('connects Meta channels securely, verifies webhook HMAC, queues/processes messages, and enforces 24h reply window', async () => {
    const fcStore = new MemoryOmniFcBaseStore();
    const omniStore = new MemoryOmnichannelStore(fcStore);

    const sentOutbox: Array<{ url: string; body: unknown }> = [];
    const metaFetch = async (url: string, init?: RequestInit) => {
      if (url.includes('/oauth/access_token')) {
        return new Response(JSON.stringify({ access_token: 'user-tok-1' }), { status: 200 });
      }
      if (url.includes('/me/accounts')) {
        return new Response(
          JSON.stringify({
            data: [
              {
                id: 'page-999',
                name: 'Ronger Palki',
                access_token: 'page-secret-token-999',
                instagram_business_account: { id: 'ig-888', username: 'rongerpalki.bd' },
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.includes('/subscribed_apps')) {
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      }
      if (url.includes('/me/messages')) {
        sentOutbox.push({ url, body: init?.body ? JSON.parse(String(init.body)) : null });
        return new Response(JSON.stringify({ message_id: 'mid.outbound.1' }), { status: 200 });
      }
      return new Response(JSON.stringify({ id: 'page-999', name: 'Ronger Palki' }), { status: 200 });
    };

    const app = createApp(testEnv, {
      fcommerceRepository: fcStore,
      fcOmnichannelRepository: omniStore,
      metaFetch,
    });

    const ownerA = await authCookies(OWNER_A, TENANT_A, 'platform_admin');
    const editorA = await authCookies(EDITOR_A, TENANT_A, 'editor');
    const ownerB = await authCookies(OWNER_B, TENANT_B, 'platform_admin');

    await request(app)
      .post('/api/v1/fc/shops')
      .set('Cookie', ownerA.cookie)
      .set('x-csrf-token', ownerA.csrf)
      .send({ name: 'Ronger Palki', dhakaFeeBdt: 70, outsideFeeBdt: 130 })
      .expect(201);

    await request(app)
      .post('/api/v1/fc/shops')
      .set('Cookie', ownerB.cookie)
      .set('x-csrf-token', ownerB.csrf)
      .send({ name: 'Other Shop', dhakaFeeBdt: 80, outsideFeeBdt: 140 })
      .expect(201);

    await request(app)
      .post('/api/v1/fc/channels/manual')
      .set('Cookie', editorA.cookie)
      .set('x-csrf-token', editorA.csrf)
      .send({ platform: 'messenger', pageId: 'p1', pageToken: 'secret-token-12345' })
      .expect(403);

    const oauthUrlRes = await request(app)
      .get('/api/v1/fc/channels/meta/oauth-url')
      .set('Cookie', ownerA.cookie)
      .expect(200);
    expect(oauthUrlRes.body.data.url).toContain('facebook.com');

    const cbRes = await request(app)
      .post('/api/v1/fc/channels/meta/callback')
      .set('Cookie', ownerA.cookie)
      .set('x-csrf-token', ownerA.csrf)
      .send({ code: 'oauth-code-1' })
      .expect(200);

    expect(cbRes.body.data).toHaveLength(1);
    expect(cbRes.body.data[0].pageId).toBe('page-999');
    expect(cbRes.body.data[0].igUsername).toBe('rongerpalki.bd');
    expect(cbRes.body.data[0].webhookSubscribed).toBe(true);
    expect(JSON.stringify(cbRes.body.data[0])).not.toContain('page-secret-token-999');

    await request(app)
      .get('/api/v1/fc/webhooks/meta?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=abc')
      .expect(403);

    const verifyRes = await request(app)
      .get('/api/v1/fc/webhooks/meta?hub.mode=subscribe&hub.verify_token=verify-token-bd&hub.challenge=challenge-99')
      .expect(200);
    expect(verifyRes.text).toBe('challenge-99');

    const webhookPayload = {
      object: 'page',
      entry: [
        {
          id: 'page-999',
          messaging: [
            {
              sender: { id: 'psid-customer-1' },
              timestamp: Date.now(),
              message: {
                mid: 'm_mid_1001',
                text: 'Rahim Ahmed\n01711000111\nMirpur 10 Dhaka\nRed Saree 1850 tk confirm',
              },
            },
          ],
        },
      ],
    };
    const rawStr = JSON.stringify(webhookPayload);

    await request(app)
      .post('/api/v1/fc/webhooks/meta')
      .set('Content-Type', 'application/json')
      .set('x-hub-signature-256', 'sha256=' + '0'.repeat(64))
      .send(rawStr)
      .expect(401);

    const ingestRes = await request(app)
      .post('/api/v1/fc/webhooks/meta')
      .set('Content-Type', 'application/json')
      .set('x-hub-signature-256', signMetaPayload(rawStr))
      .send(rawStr)
      .expect(200);
    expect(ingestRes.body.data.queuedCount).toBe(1);

    const replayRes = await request(app)
      .post('/api/v1/fc/webhooks/meta')
      .set('Content-Type', 'application/json')
      .set('x-hub-signature-256', signMetaPayload(rawStr))
      .send(rawStr)
      .expect(200);
    expect(replayRes.body.data.duplicateCount).toBe(1);

    const omniService = app.locals['fcOmnichannelService'] as FcOmnichannelService;
    const workerRes = await omniService.processPendingInboundEvents(10);
    expect(workerRes.processed).toBe(1);

    const convosRes = await request(app)
      .get('/api/v1/fc/inbox/conversations')
      .set('Cookie', ownerA.cookie)
      .expect(200);
    expect(convosRes.body.data).toHaveLength(1);
    const convoId = convosRes.body.data[0].id as string;

    const detailRes = await request(app)
      .get(`/api/v1/fc/inbox/conversations/${convoId}`)
      .set('Cookie', ownerA.cookie)
      .expect(200);
    expect(detailRes.body.data.messages).toHaveLength(1);
    expect(detailRes.body.data.extractions).toHaveLength(1);
    expect(detailRes.body.data.extractions[0].extractedPhone).toBe('01711000111');

    await request(app)
      .get(`/api/v1/fc/inbox/conversations/${convoId}`)
      .set('Cookie', ownerB.cookie)
      .expect(404);

    const replyRes = await request(app)
      .post(`/api/v1/fc/inbox/conversations/${convoId}/reply`)
      .set('Cookie', ownerA.cookie)
      .set('x-csrf-token', ownerA.csrf)
      .send({ text: 'Order confirmed! Processing shortly.' })
      .expect(201);
    expect(replyRes.body.data.metaMid).toBe('mid.outbound.1');
    expect(sentOutbox).toHaveLength(1);

    const storedConvo = omniStore.conversations.get(convoId)!;
    omniStore.conversations.set(convoId, {
      ...storedConvo,
      windowExpiresAt: new Date(Date.now() - 60_000),
      lastCustomerMsgAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
    });

    await request(app)
      .post(`/api/v1/fc/inbox/conversations/${convoId}/reply`)
      .set('Cookie', ownerA.cookie)
      .set('x-csrf-token', ownerA.csrf)
      .send({ text: 'Following up' })
      .expect(422);

    await request(app)
      .post(`/api/v1/fc/inbox/conversations/${convoId}/reply`)
      .set('Cookie', ownerA.cookie)
      .set('x-csrf-token', ownerA.csrf)
      .send({ text: 'Agent follow up', useHumanAgentTag: true })
      .expect(201);

    // Owner can inspect FB webhook endpoint & security readiness (no secrets leaked)
    await request(app)
      .get('/api/v1/fc/channels/webhook-info')
      .set('Cookie', editorA.cookie)
      .expect(403);

    const whInfoRes = await request(app)
      .get('/api/v1/fc/channels/webhook-info')
      .set('Cookie', ownerA.cookie)
      .expect(200);
    expect(whInfoRes.body.data.webhookPath).toBe('/api/v1/fc/webhooks/meta');
    expect(whInfoRes.body.data.hasAppSecret).toBe(true);
    expect(whInfoRes.body.data.hasVerifyToken).toBe(true);
    expect(JSON.stringify(whInfoRes.body.data)).not.toContain('meta-secret-xyz');
    expect(JSON.stringify(whInfoRes.body.data)).not.toContain('verify-token-bd');

    // Data deletion callback verifies signed_request HMAC-SHA256 & anonymizes PSID data
    await request(app)
      .post('/api/v1/fc/webhooks/meta/data-deletion')
      .send({ signed_request: 'invalid.payload' })
      .expect(401);

    const encodedPayload = Buffer.from(
      JSON.stringify({ algorithm: 'HMAC-SHA256', user_id: 'psid-customer-1' }),
      'utf8',
    ).toString('base64url');
    const sig = crypto
      .createHmac('sha256', testEnv.META_APP_SECRET ?? '')
      .update(encodedPayload)
      .digest('base64url');

    const delRes = await request(app)
      .post('/api/v1/fc/webhooks/meta/data-deletion')
      .send({ signed_request: `${sig}.${encodedPayload}` })
      .expect(200);
    expect(delRes.body.confirmation_code).toMatch(/^del_/);
    expect(omniStore.conversations.get(convoId)?.customerName).toBe('Deleted User');
  });
});

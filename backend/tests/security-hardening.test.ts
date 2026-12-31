import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { Env } from '../src/config/env.js';
import type { AuthRepository } from '../src/modules/auth/auth.repository.js';
import type { PublicRepository } from '../src/modules/public/public.repository.js';

const testEnv: Env = {
  NODE_ENV: 'test',
  PORT: 3000,
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/cms_test',
  JWT_SECRET: 's'.repeat(48),
  JWT_EXPIRES_IN: '15m',
  REFRESH_TOKEN_EXPIRES_IN: '7d',
  FRONTEND_URL: 'http://localhost:4200',
};

describe('DDoS, Rate Limit, and HTTP Security Hardening', () => {
  it('enforces security headers, hides x-powered-by, blocks malformed JSON, and blocks query abuse', async () => {
    const app = createApp(testEnv);

    const health = await request(app).get('/api/v1/health');
    expect(health.status).toBe(200);
    expect(health.headers['x-powered-by']).toBeUndefined();
    expect(health.headers['x-frame-options']).toBe('DENY');
    expect(health.headers['x-content-type-options']).toBe('nosniff');
    expect(health.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');

    // Sensitive routes get no-store cache headers
    const csrfRes = await request(app).get('/api/v1/auth/csrf-token');
    expect(csrfRes.status).toBe(200);
    expect(csrfRes.headers['cache-control']).toContain('no-store');

    // Malformed JSON returns clean 400 instead of 500
    const badJson = await request(app)
      .post('/api/v1/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"broken":');
    expect(badJson.status).toBe(400);
    expect(badJson.body.error.code).toBe('INVALID_JSON');

    // Over-sized query parameter counts blocked before reaching controllers
    const params = Array.from({ length: 35 }, (_, i) => `k${i}=1`).join('&');
    const floodQuery = await request(app).get(`/api/v1/health?${params}`);
    expect(floodQuery.status).toBe(400);
    expect(floodQuery.body.error.code).toBe('QUERY_TOO_COMPLEX');
  });

  it('triggers 429 RATE_LIMITED on burst floods and write floods', async () => {
    const app = createApp(testEnv, {
      rateLimitOverrides: {
        burstMax: 3,
        globalMax: 50,
        writeMax: 2,
        publicReadMax: 2,
      },
    });

    // First 3 burst requests succeed; 4th is rate limited with draft-8 RateLimit headers
    expect((await request(app).get('/api/v1/health')).status).toBe(200);
    expect((await request(app).get('/api/v1/health')).status).toBe(200);
    expect((await request(app).get('/api/v1/health')).status).toBe(200);

    const throttled = await request(app).get('/api/v1/health');
    expect(throttled.status).toBe(429);
    expect(throttled.body.error.code).toBe('RATE_LIMITED');
    expect(throttled.headers['ratelimit']).toBeDefined();
  });

  it('enforces dedicated write rate limiter on state-changing API routes', async () => {
    const authRepoStub = {
      findUserByEmail: async () => null,
    } as unknown as AuthRepository;

    const app = createApp(testEnv, {
      authRepository: authRepoStub,
      rateLimitOverrides: {
        burstMax: 50,
        globalMax: 50,
        writeMax: 2,
      },
    });

    const r1 = await request(app).post('/api/v1/auth/forgot-password').send({ email: 'a@b.com' });
    const r2 = await request(app).post('/api/v1/auth/forgot-password').send({ email: 'a@b.com' });
    const r3 = await request(app).post('/api/v1/auth/forgot-password').send({ email: 'a@b.com' });

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r3.status).toBe(429);
    expect(r3.body.error.code).toBe('RATE_LIMITED');
  });

  it('enforces public read rate limiter to protect public pages from scraping/DDoS floods', async () => {
    const publicRepoStub = {
      findPublishedSiteBySlug: async () => null,
    } as unknown as PublicRepository;

    const app = createApp(testEnv, {
      publicRepository: publicRepoStub,
      rateLimitOverrides: {
        burstMax: 50,
        globalMax: 50,
        publicReadMax: 2,
      },
    });

    expect((await request(app).get('/api/v1/public/sites/demo')).status).toBe(404);
    expect((await request(app).get('/api/v1/public/sites/demo')).status).toBe(404);
    const limited = await request(app).get('/api/v1/public/sites/demo');
    expect(limited.status).toBe(429);
    expect(limited.body.error.code).toBe('RATE_LIMITED');
  });
});

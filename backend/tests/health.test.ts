import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { Env } from '../src/config/env.js';
import { createErrorHandler } from '../src/middleware/error-handler.js';

const testEnv: Env = {
  NODE_ENV: 'test',
  PORT: 3000,
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/cms_test',
  JWT_SECRET: 'b'.repeat(48),
  JWT_EXPIRES_IN: '15m',
  REFRESH_TOKEN_EXPIRES_IN: '7d',
  FRONTEND_URL: 'http://localhost:4200',
};

describe('API app baseline', () => {
  const app = createApp(testEnv);

  it('GET /api/v1/health returns ok with security headers', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('ok');
    expect(typeof res.body.data.timestamp).toBe('string');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toContain("default-src 'self'");
  });

  it('returns consistent JSON error shape for unknown routes', async () => {
    const res = await request(app).get('/api/v1/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: 'Route not found',
      },
    });
  });

  it('allows CORS for exact FRONTEND_URL and blocks unknown origins', async () => {
    const allowed = await request(app)
      .get('/api/v1/health')
      .set('Origin', 'http://localhost:4200');
    expect(allowed.status).toBe(200);
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:4200');
    expect(allowed.headers['access-control-allow-credentials']).toBe('true');

    const trailingSlashApp = createApp({
      ...testEnv,
      FRONTEND_URL: 'http://localhost:4200/',
    });
    const allowedTrailing = await request(trailingSlashApp)
      .get('/api/v1/health')
      .set('Origin', 'http://localhost:4200');
    expect(allowedTrailing.status).toBe(200);
    expect(allowedTrailing.headers['access-control-allow-origin']).toBe('http://localhost:4200');

    const blocked = await request(app)
      .get('/api/v1/health')
      .set('Origin', 'https://evil.example.com');
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe('CORS_NOT_ALLOWED');
  });

  it('maps PostgreSQL unique constraint violations (23505) to 409 CONFLICT without leaking details', () => {
    const handler = createErrorHandler(true);
    let statusCode = 0;
    let body: unknown;
    const mockRes = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(payload: unknown) {
        body = payload;
        return this;
      },
    };
    handler(
      Object.assign(new Error('duplicate key value violates unique constraint'), { code: '23505' }),
      {} as never,
      mockRes as never,
      (() => {}) as never,
    );
    expect(statusCode).toBe(409);
    expect(body).toEqual({
      error: {
        code: 'CONFLICT',
        message: 'A resource with that unique identifier already exists',
      },
    });
  });
});

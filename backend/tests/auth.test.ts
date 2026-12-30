import cookieParser from 'cookie-parser';
import express from 'express';
import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { Env } from '../src/config/env.js';
import type { UserRole } from '../src/db/types.js';
import { createRequireAuth, requireRole } from '../src/middleware/auth.js';
import { createErrorHandler } from '../src/middleware/error-handler.js';
import type {
  AuthRepository,
  AuthUserRecord,
  RefreshTokenRecord,
  UserInviteRecord,
} from '../src/modules/auth/auth.repository.js';
import { hashPassword, hashToken } from '../src/utils/password.js';
import {
  ACCESS_COOKIE_NAME,
  buildAccessCookieOptions,
  buildRefreshCookieOptions,
  CSRF_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
  signAccessToken,
} from '../src/utils/tokens.js';

const testEnv: Env = {
  NODE_ENV: 'test',
  PORT: 3000,
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/cms_test',
  JWT_SECRET: 'c'.repeat(48),
  JWT_EXPIRES_IN: '15m',
  REFRESH_TOKEN_EXPIRES_IN: '7d',
  FRONTEND_URL: 'http://localhost:4200',
};

const TENANT_A = '11111111-1111-4111-8111-111111111111';
const USER_OWNER_ID = '22222222-2222-4222-8222-222222222222';
const USER_EDITOR_ID = '33333333-3333-4333-8333-333333333333';

class InMemoryAuthRepository implements AuthRepository {
  users = new Map<string, AuthUserRecord>();
  refreshTokens: RefreshTokenRecord[] = [];
  invites: UserInviteRecord[] = [];
  auditLogs: Array<{ tenantId: string; userId: string | null; action: string; entity: string }> =
    [];
  maxUsersPerTenant = 10;

  async findUserByEmail(email: string): Promise<AuthUserRecord | null> {
    for (const user of this.users.values()) {
      if (user.email === email) {
        return { ...user };
      }
    }
    return null;
  }

  async findUserByIdAndTenant(userId: string, tenantId: string): Promise<AuthUserRecord | null> {
    const user = this.users.get(userId);
    if (!user || user.tenantId !== tenantId) {
      return null;
    }
    return { ...user };
  }

  async findUserById(userId: string): Promise<AuthUserRecord | null> {
    const user = this.users.get(userId);
    return user ? { ...user } : null;
  }

  async recordFailedLogin(
    userId: string,
    tenantId: string,
    attempts: number,
    lockedUntil: Date | null,
  ): Promise<void> {
    const user = this.users.get(userId);
    if (user && user.tenantId === tenantId) {
      user.failedLoginAttempts = attempts;
      user.lockedUntil = lockedUntil;
    }
  }

  async recordSuccessfulLogin(userId: string, tenantId: string, now: Date): Promise<void> {
    const user = this.users.get(userId);
    if (user && user.tenantId === tenantId) {
      user.failedLoginAttempts = 0;
      user.lockedUntil = null;
      user.lastLoginAt = now;
    }
  }

  async updatePasswordHash(userId: string, tenantId: string, passwordHash: string): Promise<void> {
    const user = this.users.get(userId);
    if (user && user.tenantId === tenantId) {
      user.passwordHash = passwordHash;
      user.failedLoginAttempts = 0;
      user.lockedUntil = null;
    }
  }

  async setTotpSecret(
    userId: string,
    tenantId: string,
    totpSecret: string | null,
    enabled: boolean,
  ): Promise<void> {
    const user = this.users.get(userId);
    if (user && user.tenantId === tenantId) {
      user.totpSecret = totpSecret;
      user.totpEnabled = enabled;
    }
  }

  async createRefreshToken(userId: string, tokenHash: string, expiresAt: Date): Promise<void> {
    this.refreshTokens.push({
      id: crypto.randomUUID(),
      userId,
      tokenHash,
      expiresAt,
      revokedAt: null,
    });
  }

  async findRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenRecord | null> {
    const found = this.refreshTokens.find((t) => t.tokenHash === tokenHash);
    return found ? { ...found } : null;
  }

  async revokeRefreshTokenById(id: string, revokedAt: Date): Promise<void> {
    const found = this.refreshTokens.find((t) => t.id === id);
    if (found) {
      found.revokedAt = revokedAt;
    }
  }

  async revokeAllUserRefreshTokens(userId: string, revokedAt: Date): Promise<void> {
    for (const token of this.refreshTokens) {
      if (token.userId === userId && token.revokedAt === null) {
        token.revokedAt = revokedAt;
      }
    }
  }

  async createPasswordReset(): Promise<void> {}
  async findPasswordResetByHash() {
    return null;
  }
  async markPasswordResetUsed(): Promise<void> {}

  async findInviteByTokenHash(tokenHash: string): Promise<UserInviteRecord | null> {
    const found = this.invites.find((i) => i.tokenHash === tokenHash);
    return found ? { ...found } : null;
  }

  async acceptInviteCreateUser(params: {
    inviteId: string;
    tenantId: string;
    email: string;
    passwordHash: string;
    role: UserRole;
    now: Date;
  }): Promise<AuthUserRecord> {
    const tenantUsers = [...this.users.values()].filter((u) => u.tenantId === params.tenantId);
    if (tenantUsers.length >= this.maxUsersPerTenant) {
      throw new Error('TENANT_USER_LIMIT_REACHED');
    }

    const created: AuthUserRecord = {
      id: crypto.randomUUID(),
      tenantId: params.tenantId,
      email: params.email,
      passwordHash: params.passwordHash,
      role: params.role,
      isActive: true,
      totpSecret: null,
      totpEnabled: false,
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: params.now,
    };
    this.users.set(created.id, created);

    const invite = this.invites.find((i) => i.id === params.inviteId);
    if (invite) {
      invite.acceptedAt = params.now;
    }
    return { ...created };
  }

  async writeAuditLog(params: {
    tenantId: string;
    userId: string | null;
    action: string;
    entity: string;
    entityId: string | null;
  }): Promise<void> {
    this.auditLogs.push({
      tenantId: params.tenantId,
      userId: params.userId,
      action: params.action,
      entity: params.entity,
    });
  }
}

function extractCookies(setCookieHeader: unknown): Map<string, string> {
  const map = new Map<string, string>();
  const lines = Array.isArray(setCookieHeader) ? setCookieHeader : [];
  for (const raw of lines) {
    if (typeof raw !== 'string') continue;
    const [pair] = raw.split(';');
    if (!pair) continue;
    const eqIndex = pair.indexOf('=');
    if (eqIndex > 0) {
      const key = pair.slice(0, eqIndex).trim();
      const value = pair.slice(eqIndex + 1).trim();
      map.set(key, decodeURIComponent(value));
    }
  }
  return map;
}

async function createSeededTestHarness() {
  const repo = new InMemoryAuthRepository();
  const passwordHash = await hashPassword('StrongPass!1234');
  repo.users.set(USER_OWNER_ID, {
    id: USER_OWNER_ID,
    tenantId: TENANT_A,
    email: 'owner@demo.local',
    passwordHash,
    role: 'owner',
    isActive: true,
    totpSecret: null,
    totpEnabled: false,
    failedLoginAttempts: 0,
    lockedUntil: null,
    lastLoginAt: null,
  });
  repo.users.set(USER_EDITOR_ID, {
    id: USER_EDITOR_ID,
    tenantId: TENANT_A,
    email: 'editor@demo.local',
    passwordHash,
    role: 'editor',
    isActive: true,
    totpSecret: null,
    totpEnabled: false,
    failedLoginAttempts: 0,
    lockedUntil: null,
    lastLoginAt: null,
  });
  const app = createApp(testEnv, { authRepository: repo });
  return { app, repo };
}

describe('Auth routes & security controls', () => {
  it('blocks open public registration (/api/v1/auth/register)', async () => {
    const { app } = await createSeededTestHarness();
    const csrfRes = await request(app).get('/api/v1/auth/csrf-token');
    const csrfToken = String(csrfRes.body.data.csrfToken);

    const res = await request(app)
      .post('/api/v1/auth/register')
      .set('Cookie', `${CSRF_COOKIE_NAME}=${csrfToken}`)
      .set('X-CSRF-Token', csrfToken)
      .send({
        email: 'attacker@evil.local',
        password: 'StrongPass!1234',
      });
    expect(res.status).toBe(404);
  });

  it('logs in with valid credentials, sets httpOnly + CSRF cookies, and returns /auth/me without secrets', async () => {
    const { app, repo } = await createSeededTestHarness();

    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'owner@demo.local', password: 'StrongPass!1234' });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.user.email).toBe('owner@demo.local');
    expect(loginRes.body.data.user.role).toBe('owner');
    expect(loginRes.body.data.user.passwordHash).toBeUndefined();
    expect(loginRes.body.data.user.totpSecret).toBeUndefined();

    const rawSetCookies = loginRes.headers['set-cookie'];
    const cookies = extractCookies(rawSetCookies);
    const accessToken = cookies.get(ACCESS_COOKIE_NAME) ?? '';
    const refreshToken = cookies.get(REFRESH_COOKIE_NAME) ?? '';
    const csrfToken = cookies.get(CSRF_COOKIE_NAME) ?? '';

    expect(accessToken).toBeTruthy();
    expect(refreshToken).toBeTruthy();
    expect(csrfToken).toBeTruthy();
    expect(loginRes.body.data.csrfToken).toBe(csrfToken);

    const setCookieLines = Array.isArray(rawSetCookies) ? rawSetCookies : [];
    const accessCookieLine = setCookieLines.find((c) => c.startsWith(`${ACCESS_COOKIE_NAME}=`));
    const refreshCookieLine = setCookieLines.find((c) => c.startsWith(`${REFRESH_COOKIE_NAME}=`));
    expect(accessCookieLine).toContain('HttpOnly');
    expect(refreshCookieLine).toContain('HttpOnly');
    expect(repo.auditLogs.some((l) => l.action === 'auth.login_succeeded')).toBe(true);

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', `${ACCESS_COOKIE_NAME}=${accessToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.id).toBe(USER_OWNER_ID);
    expect(typeof meRes.body.data.csrfToken).toBe('string');
    expect(meRes.body.data.csrfToken.length).toBeGreaterThan(0);
  });

  it('returns identical error for unknown email and wrong password, and locks account after 5 failures', async () => {
    const { app } = await createSeededTestHarness();

    const unknownRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'nobody@demo.local', password: 'WrongPassword1!' });

    const wrongRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'owner@demo.local', password: 'WrongPassword1!' });

    expect(unknownRes.status).toBe(401);
    expect(wrongRes.status).toBe(401);
    expect(unknownRes.body).toEqual(wrongRes.body);
    expect(wrongRes.body).toEqual({
      error: {
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password',
      },
    });

    // 4 more failed attempts -> total 5 failures triggers lockout
    for (let i = 0; i < 4; i += 1) {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'owner@demo.local', password: 'WrongPassword1!' });
      expect(res.status).toBe(401);
    }

    // Even the correct password must now fail during lockout with identical error
    const lockedRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'owner@demo.local', password: 'StrongPass!1234' });
    expect(lockedRes.status).toBe(401);
    expect(lockedRes.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('rejects mass assignment of role or tenantId on login', async () => {
    const { app } = await createSeededTestHarness();
    const res = await request(app).post('/api/v1/auth/login').send({
      email: 'owner@demo.local',
      password: 'StrongPass!1234',
      role: 'platform_admin',
      tenantId: TENANT_A,
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects expired JWT access tokens on /auth/me', async () => {
    const { app } = await createSeededTestHarness();
    const expiredToken = await signAccessToken(
      { userId: USER_OWNER_ID, tenantId: TENANT_A, role: 'owner' },
      { JWT_SECRET: testEnv.JWT_SECRET, JWT_EXPIRES_IN: '-1s' },
    );

    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', `${ACCESS_COOKIE_NAME}=${expiredToken}`);
    expect(res.status).toBe(401);
  });

  it('enforces CSRF token, CORS Origin, and Referer Origin on forged state-changing requests', async () => {
    const { app } = await createSeededTestHarness();
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'owner@demo.local', password: 'StrongPass!1234' });
    const cookies = extractCookies(loginRes.headers['set-cookie']);
    const refreshToken = cookies.get(REFRESH_COOKIE_NAME) ?? '';
    const csrfToken = cookies.get(CSRF_COOKIE_NAME) ?? '';

    // Missing CSRF header
    const noCsrf = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', `${REFRESH_COOKIE_NAME}=${refreshToken}; ${CSRF_COOKIE_NAME}=${csrfToken}`);
    expect(noCsrf.status).toBe(403);
    expect(noCsrf.body.error.code).toBe('CSRF_TOKEN_INVALID');

    // Forged Origin header blocked at CORS layer
    const badOrigin = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', 'https://attacker.example.com')
      .set('Cookie', `${REFRESH_COOKIE_NAME}=${refreshToken}; ${CSRF_COOKIE_NAME}=${csrfToken}`)
      .set('X-CSRF-Token', csrfToken);
    expect(badOrigin.status).toBe(403);
    expect(badOrigin.body.error.code).toBe('CORS_NOT_ALLOWED');

    // Forged Referer header blocked at CSRF middleware
    const badReferer = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Referer', 'https://attacker.example.com/exploit')
      .set('Cookie', `${REFRESH_COOKIE_NAME}=${refreshToken}; ${CSRF_COOKIE_NAME}=${csrfToken}`)
      .set('X-CSRF-Token', csrfToken);
    expect(badReferer.status).toBe(403);
    expect(badReferer.body.error.code).toBe('CSRF_ORIGIN_MISMATCH');
  });

  it('rotates refresh tokens, revokes all sessions on token reuse, and revokes on logout', async () => {
    const { app, repo } = await createSeededTestHarness();
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'owner@demo.local', password: 'StrongPass!1234' });
    const initialCookies = extractCookies(loginRes.headers['set-cookie']);
    const initialRefresh = initialCookies.get(REFRESH_COOKIE_NAME) ?? '';
    const initialCsrf = initialCookies.get(CSRF_COOKIE_NAME) ?? '';

    // Valid refresh rotates tokens
    const refreshRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', testEnv.FRONTEND_URL)
      .set('Cookie', `${REFRESH_COOKIE_NAME}=${initialRefresh}; ${CSRF_COOKIE_NAME}=${initialCsrf}`)
      .set('X-CSRF-Token', initialCsrf);

    expect(refreshRes.status).toBe(200);
    const rotatedCookies = extractCookies(refreshRes.headers['set-cookie']);
    const rotatedRefresh = rotatedCookies.get(REFRESH_COOKIE_NAME) ?? '';
    expect(rotatedRefresh).toBeTruthy();
    expect(rotatedRefresh).not.toBe(initialRefresh);

    // Replay old refresh token -> triggers reuse detection and revokes active tokens
    const replayRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', `${REFRESH_COOKIE_NAME}=${initialRefresh}; ${CSRF_COOKIE_NAME}=${initialCsrf}`)
      .set('X-CSRF-Token', initialCsrf);

    expect(replayRes.status).toBe(401);
    expect(replayRes.body.error.code).toBe('TOKEN_REUSE_DETECTED');
    expect(repo.refreshTokens.every((t) => t.revokedAt !== null)).toBe(true);

    // Re-login and test logout clears cookies and revokes token
    const relogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'owner@demo.local', password: 'StrongPass!1234' });
    const reloginCookies = extractCookies(relogin.headers['set-cookie']);
    const reloginRefresh = reloginCookies.get(REFRESH_COOKIE_NAME) ?? '';
    const reloginCsrf = reloginCookies.get(CSRF_COOKIE_NAME) ?? '';

    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Cookie', `${REFRESH_COOKIE_NAME}=${reloginRefresh}; ${CSRF_COOKIE_NAME}=${reloginCsrf}`)
      .set('X-CSRF-Token', reloginCsrf);

    expect(logoutRes.status).toBe(200);
    expect(repo.refreshTokens.every((t) => t.revokedAt !== null)).toBe(true);
    expect(repo.auditLogs.some((l) => l.action === 'auth.logout')).toBe(true);
  });

  it('accepts a valid invite token, hashes password with argon2id, and rejects reused invite', async () => {
    const { app, repo } = await createSeededTestHarness();
    const rawInvite = 'invite-token-secret-value-1234567890';
    repo.invites.push({
      id: crypto.randomUUID(),
      tenantId: TENANT_A,
      email: 'neweditor@demo.local',
      role: 'editor',
      tokenHash: hashToken(rawInvite),
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      acceptedAt: null,
    });

    const acceptRes = await request(app).post('/api/v1/auth/accept-invite').send({
      token: rawInvite,
      password: 'NewStrongPass!123',
    });
    expect(acceptRes.status).toBe(201);
    expect(acceptRes.body.data.user.email).toBe('neweditor@demo.local');
    expect(acceptRes.body.data.user.role).toBe('editor');

    const stored = await repo.findUserByEmail('neweditor@demo.local');
    expect(stored?.passwordHash).toMatch(/^\$argon2id\$/);

    // Reusing the same invite token fails
    const reuseInviteRes = await request(app).post('/api/v1/auth/accept-invite').send({
      token: rawInvite,
      password: 'NewStrongPass!123',
    });
    expect(reuseInviteRes.status).toBe(400);
    expect(reuseInviteRes.body.error.code).toBe('INVALID_INVITE');
  });

  it('uses cross-site secure cookies in production mode and enforces role limits', async () => {
    const prodEnv: Env = { ...testEnv, NODE_ENV: 'production' };
    expect(buildAccessCookieOptions(prodEnv)).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: 'none',
    });
    expect(buildRefreshCookieOptions(prodEnv)).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: 'none',
    });

    const rbacApp = express();
    rbacApp.use(cookieParser());
    const requireAuth = createRequireAuth(testEnv);
    rbacApp.get('/owner-only', requireAuth, requireRole('owner'), (_req, res) => {
      res.json({ data: { ok: true } });
    });
    rbacApp.use(createErrorHandler(true));

    const editorToken = await signAccessToken(
      { userId: USER_EDITOR_ID, tenantId: TENANT_A, role: 'editor' },
      testEnv,
    );
    const ownerToken = await signAccessToken(
      { userId: USER_OWNER_ID, tenantId: TENANT_A, role: 'owner' },
      testEnv,
    );

    const forbidden = await request(rbacApp)
      .get('/owner-only')
      .set('Cookie', `${ACCESS_COOKIE_NAME}=${editorToken}`);
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.error.code).toBe('FORBIDDEN');

    const allowed = await request(rbacApp)
      .get('/owner-only')
      .set('Cookie', `${ACCESS_COOKIE_NAME}=${ownerToken}`);
    expect(allowed.status).toBe(200);
    expect(allowed.body.data.ok).toBe(true);
  });
});

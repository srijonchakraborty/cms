import type { CookieOptions, Request } from 'express';
import { SignJWT, jwtVerify } from 'jose';
import type { Env } from '../config/env.js';
import type { UserRole } from '../db/types.js';
import { AppError } from '../middleware/error-handler.js';

export const ACCESS_COOKIE_NAME = 'cms_access_token';
export const REFRESH_COOKIE_NAME = 'cms_refresh_token';
export const CSRF_COOKIE_NAME = 'cms_csrf_token';

export function getCookie(req: Request, name: string): string | undefined {
  const cookies = req.cookies as Record<string, unknown> | undefined;
  if (!cookies || typeof cookies !== 'object') {
    return undefined;
  }
  const entry = Object.entries(cookies).find(([key]) => key === name);
  return typeof entry?.[1] === 'string' ? entry[1] : undefined;
}

const JWT_ISSUER = 'cms-api';
const JWT_AUDIENCE = 'cms-client';

export interface AccessTokenPayload {
  userId: string;
  tenantId: string;
  role: UserRole;
}

export function parseDurationToMs(duration: string): number {
  const match = /^(\d+)([smhd])$/.exec(duration.trim());
  if (!match) {
    throw new Error(`Invalid duration format: ${duration}`);
  }
  const value = Number(match[1]);
  const unit = match[2];
  const multipliers: Record<string, number> = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  return value * (multipliers[unit ?? 'm'] ?? 60_000);
}

function getSecretKey(jwtSecret: string): Uint8Array {
  return new TextEncoder().encode(jwtSecret);
}

export async function signAccessToken(
  payload: AccessTokenPayload,
  env: Pick<Env, 'JWT_SECRET' | 'JWT_EXPIRES_IN'>,
): Promise<string> {
  return new SignJWT({
    tenantId: payload.tenantId,
    role: payload.role,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(payload.userId)
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(env.JWT_EXPIRES_IN)
    .sign(getSecretKey(env.JWT_SECRET));
}

export async function verifyAccessToken(
  token: string,
  env: Pick<Env, 'JWT_SECRET'>,
): Promise<AccessTokenPayload> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey(env.JWT_SECRET), {
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });

    const userId = payload.sub;
    const tenantId = payload['tenantId'];
    const role = payload['role'];

    if (
      typeof userId !== 'string' ||
      typeof tenantId !== 'string' ||
      (role !== 'platform_admin' && role !== 'owner' && role !== 'editor' && role !== 'viewer')
    ) {
      throw new AppError(401, 'INVALID_TOKEN', 'Invalid authentication token');
    }

    return { userId, tenantId, role };
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }
    throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
  }
}

export interface PreviewTokenPayload {
  pageId: string;
  tenantId: string;
}

export async function signPreviewToken(
  payload: PreviewTokenPayload,
  env: Pick<Env, 'JWT_SECRET'>,
  expiresIn = '15m',
): Promise<string> {
  return new SignJWT({
    purpose: 'page_preview',
    tenantId: payload.tenantId,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(payload.pageId)
    .setIssuer(JWT_ISSUER)
    .setAudience('cms-preview')
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(getSecretKey(env.JWT_SECRET));
}

export async function verifyPreviewToken(
  token: string,
  env: Pick<Env, 'JWT_SECRET'>,
): Promise<PreviewTokenPayload> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey(env.JWT_SECRET), {
      issuer: JWT_ISSUER,
      audience: 'cms-preview',
    });

    if (
      payload['purpose'] !== 'page_preview' ||
      typeof payload.sub !== 'string' ||
      typeof payload['tenantId'] !== 'string'
    ) {
      throw new AppError(401, 'INVALID_PREVIEW_TOKEN', 'Invalid preview token');
    }

    return { pageId: payload.sub, tenantId: payload['tenantId'] };
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }
    throw new AppError(401, 'INVALID_PREVIEW_TOKEN', 'Preview link is invalid or expired');
  }
}

export function buildAccessCookieOptions(env: Env): CookieOptions {
  const isProduction = env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? 'none' : 'lax',
    path: '/api/v1',
    maxAge: parseDurationToMs(env.JWT_EXPIRES_IN),
    ...(env.COOKIE_DOMAIN && env.COOKIE_DOMAIN !== 'localhost' ? { domain: env.COOKIE_DOMAIN } : {}),
  };
}

export function buildRefreshCookieOptions(env: Env): CookieOptions {
  const isProduction = env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? 'none' : 'lax',
    path: '/api/v1/auth',
    maxAge: parseDurationToMs(env.REFRESH_TOKEN_EXPIRES_IN),
    ...(env.COOKIE_DOMAIN && env.COOKIE_DOMAIN !== 'localhost' ? { domain: env.COOKIE_DOMAIN } : {}),
  };
}

export function buildCsrfCookieOptions(env: Env): CookieOptions {
  const isProduction = env.NODE_ENV === 'production';
  return {
    httpOnly: false,
    secure: isProduction,
    sameSite: isProduction ? 'none' : 'lax',
    path: '/',
    maxAge: parseDurationToMs(env.REFRESH_TOKEN_EXPIRES_IN),
    ...(env.COOKIE_DOMAIN && env.COOKIE_DOMAIN !== 'localhost' ? { domain: env.COOKIE_DOMAIN } : {}),
  };
}

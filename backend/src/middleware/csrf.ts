import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { Env } from '../config/env.js';
import { CSRF_COOKIE_NAME, getCookie } from '../utils/tokens.js';
import { AppError } from './error-handler.js';

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

// Routes that establish or recover a session before a CSRF cookie exists
const PRE_SESSION_PATHS = new Set([
  '/api/v1/auth/login',
  '/api/v1/auth/accept-invite',
  '/api/v1/auth/forgot-password',
  '/api/v1/auth/reset-password',
]);

function safeTimingEqual(a: string, b: string): boolean {
  const aBuf = Buffer.from(a, 'utf8');
  const bBuf = Buffer.from(b, 'utf8');
  if (aBuf.length !== bBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(aBuf, bBuf);
}

function extractOrigin(headerValue: string): string | null {
  try {
    return new URL(headerValue).origin;
  } catch {
    return null;
  }
}

export function createCsrfMiddleware(env: Pick<Env, 'FRONTEND_URL' | 'CORS_ALLOWED_ORIGINS'>) {
  const allowedOrigins = new Set<string>([new URL(env.FRONTEND_URL).origin]);
  if (env.CORS_ALLOWED_ORIGINS) {
    for (const rawOrigin of env.CORS_ALLOWED_ORIGINS.split(',')) {
      const trimmed = rawOrigin.trim();
      if (trimmed) {
        allowedOrigins.add(new URL(trimmed).origin);
      }
    }
  }

  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!STATE_CHANGING_METHODS.has(req.method.toUpperCase())) {
      next();
      return;
    }

    const fullPath = `${req.baseUrl}${req.path}`.replace(/\/+$/, '');
    const isFcWebhook =
      (fullPath.startsWith('/api/v1/fc/webhooks/steadfast/') ||
        fullPath === '/api/v1/fc/webhooks/meta' ||
        fullPath === '/api/v1/fc/webhooks/meta/data-deletion') &&
      req.method.toUpperCase() === 'POST';
    if (isFcWebhook) {
      next();
      return;
    }

    const originHeader = req.get('origin');
    const refererHeader = req.get('referer');

    if (originHeader) {
      if (!allowedOrigins.has(originHeader)) {
        next(new AppError(403, 'CSRF_ORIGIN_MISMATCH', 'Origin header not allowed'));
        return;
      }
    } else if (refererHeader) {
      const refOrigin = extractOrigin(refererHeader);
      if (!refOrigin || !allowedOrigins.has(refOrigin)) {
        next(new AppError(403, 'CSRF_ORIGIN_MISMATCH', 'Referer origin not allowed'));
        return;
      }
    }

    const isPublicFormSubmit =
      fullPath.startsWith('/api/v1/public/sites/') && fullPath.endsWith('/submit');
    if (PRE_SESSION_PATHS.has(fullPath) || isPublicFormSubmit) {
      next();
      return;
    }

    const cookieToken = getCookie(req, CSRF_COOKIE_NAME);
    const headerToken = req.get('x-csrf-token');

    if (
      !cookieToken ||
      typeof headerToken !== 'string' ||
      !safeTimingEqual(cookieToken, headerToken)
    ) {
      next(new AppError(403, 'CSRF_TOKEN_INVALID', 'Missing or invalid CSRF token'));
      return;
    }

    next();
  };
}

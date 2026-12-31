import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import type { Env } from '../config/env.js';
import type { UserRole } from '../db/types.js';
import {
  ACCESS_COOKIE_NAME,
  getCookie,
  verifyAccessToken,
  type AccessTokenPayload,
} from '../utils/tokens.js';
import { AppError } from './error-handler.js';

export interface RequestAuthContext extends AccessTokenPayload {
  homeTenantId: string;
  isTenantSwitched: boolean;
}

declare module 'express-serve-static-core' {
  interface Request {
    auth?: RequestAuthContext;
  }
}

const tenantIdHeaderSchema = z.string().trim().uuid('Invalid tenant identifier');

export function isProtectedAdminUser(user: { role: UserRole; email: string }): boolean {
  const normalized = user.email.trim().toLowerCase();
  return (
    user.role === 'platform_admin' ||
    normalized === 'admin@platform.local' ||
    normalized === 'admin'
  );
}

export function createRequireAuth(env: Pick<Env, 'JWT_SECRET'>) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    const token = getCookie(req, ACCESS_COOKIE_NAME);
    if (!token) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'));
      return;
    }

    try {
      const payload = await verifyAccessToken(token, env);
      let effectiveTenantId = payload.tenantId;
      let isTenantSwitched = false;

      const requestedTenantHeader = req.header('x-tenant-id')?.trim();
      if (requestedTenantHeader && payload.role === 'platform_admin') {
        const parsed = tenantIdHeaderSchema.safeParse(requestedTenantHeader);
        if (!parsed.success) {
          next(new AppError(400, 'INVALID_TENANT_ID', 'Invalid tenant identifier'));
          return;
        }
        effectiveTenantId = parsed.data;
        isTenantSwitched = parsed.data !== payload.tenantId;
      }

      req.auth = {
        ...payload,
        tenantId: effectiveTenantId,
        homeTenantId: payload.tenantId,
        isTenantSwitched,
      };
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requireRole(...allowedRoles: UserRole[]) {
  const allowed = new Set<UserRole>(allowedRoles);
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'));
      return;
    }
    if (req.auth.role === 'platform_admin') {
      next();
      return;
    }
    if (!allowed.has(req.auth.role)) {
      next(new AppError(403, 'FORBIDDEN', 'Insufficient permissions'));
      return;
    }
    next();
  };
}

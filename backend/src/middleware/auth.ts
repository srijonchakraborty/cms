import type { NextFunction, Request, Response } from 'express';
import type { Env } from '../config/env.js';
import type { UserRole } from '../db/types.js';
import {
  ACCESS_COOKIE_NAME,
  getCookie,
  verifyAccessToken,
  type AccessTokenPayload,
} from '../utils/tokens.js';
import { AppError } from './error-handler.js';

declare module 'express-serve-static-core' {
  interface Request {
    auth?: AccessTokenPayload;
  }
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
      req.auth = payload;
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
    if (!allowed.has(req.auth.role)) {
      next(new AppError(403, 'FORBIDDEN', 'Insufficient permissions'));
      return;
    }
    next();
  };
}

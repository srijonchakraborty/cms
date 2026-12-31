import type { NextFunction, Request, Response } from 'express';
import { AppError } from './error-handler.js';

const MAX_QUERY_KEYS = 30;
const MAX_QUERY_ARRAY_ITEMS = 20;

export function createQueryAbuseGuard() {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const entries = Object.entries(req.query);
    if (entries.length > MAX_QUERY_KEYS) {
      next(new AppError(400, 'QUERY_TOO_COMPLEX', 'Too many query parameters'));
      return;
    }
    for (const [, value] of entries) {
      if (Array.isArray(value) && value.length > MAX_QUERY_ARRAY_ITEMS) {
        next(new AppError(400, 'QUERY_TOO_COMPLEX', 'Too many repeated query parameters'));
        return;
      }
      if (typeof value === 'string' && value.length > 2048) {
        next(new AppError(400, 'QUERY_TOO_COMPLEX', 'Query parameter exceeds maximum length'));
        return;
      }
    }
    next();
  };
}

export function noStoreSensitiveHeaders(req: Request, res: Response, next: NextFunction): void {
  const path = `${req.baseUrl}${req.path}`;
  if (
    path.startsWith('/api/v1/auth') ||
    path.startsWith('/api/v1/users') ||
    path.startsWith('/api/v1/tenants') ||
    path.startsWith('/api/v1/audit-logs') ||
    path.includes('/forms/submissions')
  ) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
  }
  next();
}

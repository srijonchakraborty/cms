import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middleware/error-handler.js';
import type { FcShopRecord } from './fcommerce.repository.js';
import type { FcommerceService } from './fcommerce.service.js';

export type FcEffectiveRole = 'owner' | 'moderator' | 'viewer';

export interface RequestFcShopContext {
  shop: FcShopRecord;
  fcRole: FcEffectiveRole;
}

declare module 'express-serve-static-core' {
  interface Request {
    fcShop?: RequestFcShopContext;
  }
}

/** Resolves the authenticated tenant's F-Commerce shop and effective F-Commerce role. */
export function createResolveFcShop(service: FcommerceService) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    if (!req.auth) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'));
      return;
    }

    try {
      const resolved = await service.resolveShopContext({
        tenantId: req.auth.tenantId,
        userId: req.auth.userId,
        cmsRole: req.auth.role,
      });
      if (!resolved) {
        next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop has not been set up yet'));
        return;
      }
      req.fcShop = resolved;
      next();
    } catch (err) {
      next(err);
    }
  };
}

/** Restricts F-Commerce route access to the specified effective F-Commerce roles. */
export function requireFcRole(...allowedRoles: FcEffectiveRole[]) {
  const allowed = new Set<FcEffectiveRole>(allowedRoles);
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.fcShop) {
      next(new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop context is required'));
      return;
    }
    if (!allowed.has(req.fcShop.fcRole)) {
      next(new AppError(403, 'FORBIDDEN', 'Owner permissions required for this F-Commerce action'));
      return;
    }
    next();
  };
}

import { Router } from 'express';
import type { Env } from '../../config/env.js';
import { createRequireAuth, requireRole } from '../../middleware/auth.js';
import { createHeavyOpRateLimiter } from '../../middleware/rate-limit.js';
import { AccountsController } from './accounts.controller.js';
import type { AccountsService } from './accounts.service.js';

export function createAccountsRouter(service: AccountsService, env: Env): Router {
  const router = Router();
  const controller = new AccountsController(service);
  const requireAuth = createRequireAuth(env);
  const accountLimiter = createHeavyOpRateLimiter(env.NODE_ENV === 'test' ? 500 : 30);

  router.get('/', requireAuth, requireRole('owner', 'platform_admin'), controller.list);
  router.post('/', accountLimiter, requireAuth, requireRole('owner', 'platform_admin'), controller.create);
  router.patch('/:id', accountLimiter, requireAuth, requireRole('owner', 'platform_admin'), controller.update);
  router.post('/invites', accountLimiter, requireAuth, requireRole('owner', 'platform_admin'), controller.invite);
  router.patch(
    '/:id/status',
    accountLimiter,
    requireAuth,
    requireRole('owner', 'platform_admin'),
    controller.updateStatus,
  );
  router.delete('/:id', accountLimiter, requireAuth, requireRole('owner', 'platform_admin'), controller.remove);

  return router;
}

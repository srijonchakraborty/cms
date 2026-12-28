import { Router } from 'express';
import type { Env } from '../../config/env.js';
import { createRequireAuth } from '../../middleware/auth.js';
import { createAuthRateLimiter } from '../../middleware/rate-limit.js';
import { AuthController } from './auth.controller.js';
import type { AuthService } from './auth.service.js';

export function createAuthRouter(authService: AuthService, env: Env): Router {
  const router = Router();
  const controller = new AuthController(authService, env);
  const requireAuth = createRequireAuth(env);
  const authLimiter = createAuthRateLimiter(env.NODE_ENV === 'test' ? 100 : 20);

  router.get('/csrf-token', controller.getCsrfToken);
  router.post('/login', authLimiter, controller.login);
  router.post('/accept-invite', authLimiter, controller.acceptInvite);
  router.post('/refresh', authLimiter, controller.refresh);
  router.post('/logout', controller.logout);
  router.get('/me', requireAuth, controller.me);

  return router;
}

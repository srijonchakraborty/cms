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
  router.patch('/me', requireAuth, controller.updateMe);

  router.post('/change-password', requireAuth, controller.changePassword);
  router.post('/forgot-password', authLimiter, controller.forgotPassword);
  router.post('/reset-password', authLimiter, controller.resetPassword);

  router.post('/2fa/setup', requireAuth, controller.setupTotp);
  router.post('/2fa/enable', requireAuth, controller.enableTotp);
  router.post('/2fa/disable', requireAuth, controller.disableTotp);

  return router;
}

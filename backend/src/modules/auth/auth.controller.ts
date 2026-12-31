import type { NextFunction, Request, Response } from 'express';
import type { Env } from '../../config/env.js';
import { AppError } from '../../middleware/error-handler.js';
import { generateRandomToken } from '../../utils/password.js';
import {
  ACCESS_COOKIE_NAME,
  buildAccessCookieOptions,
  buildCsrfCookieOptions,
  buildRefreshCookieOptions,
  CSRF_COOKIE_NAME,
  getCookie,
  REFRESH_COOKIE_NAME,
} from '../../utils/tokens.js';
import {
  acceptInviteSchema,
  changePasswordSchema,
  disableTotpSchema,
  enableTotpSchema,
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
  updateMyAccountSchema,
} from './auth.schema.js';
import type { AuthService, AuthSessionResult } from './auth.service.js';

export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly env: Env,
  ) {}

  getCsrfToken = (_req: Request, res: Response): void => {
    const csrfToken = generateRandomToken(32);
    res.cookie(CSRF_COOKIE_NAME, csrfToken, buildCsrfCookieOptions(this.env));
    res.status(200).json({ data: { csrfToken } });
  };

  login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const input = loginSchema.parse(req.body);
      const session = await this.authService.login(input);
      this.setSessionCookies(res, session);
      res.status(200).json({ data: { user: session.user, csrfToken: session.csrfToken } });
    } catch (err) {
      next(err);
    }
  };

  acceptInvite = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const input = acceptInviteSchema.parse(req.body);
      const session = await this.authService.acceptInvite(input);
      this.setSessionCookies(res, session);
      res.status(201).json({ data: { user: session.user, csrfToken: session.csrfToken } });
    } catch (err) {
      next(err);
    }
  };

  refresh = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const rawRefreshToken = getCookie(req, REFRESH_COOKIE_NAME);
      const session = await this.authService.refresh(rawRefreshToken);
      this.setSessionCookies(res, session);
      res.status(200).json({ data: { user: session.user, csrfToken: session.csrfToken } });
    } catch (err) {
      next(err);
    }
  };

  logout = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const rawRefreshToken = getCookie(req, REFRESH_COOKIE_NAME);
      await this.authService.logout(
        rawRefreshToken,
        req.auth
          ? { userId: req.auth.userId, tenantId: req.auth.homeTenantId ?? req.auth.tenantId }
          : undefined,
      );
      this.clearSessionCookies(res);
      res.status(200).json({ data: { success: true } });
    } catch (err) {
      next(err);
    }
  };

  me = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) {
        throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const homeTenantId = req.auth.homeTenantId ?? req.auth.tenantId;
      const user = await this.authService.getMe(req.auth.userId, homeTenantId);
      const existingCsrf = getCookie(req, CSRF_COOKIE_NAME);
      const csrfToken = existingCsrf ?? generateRandomToken(32);
      if (!existingCsrf) {
        res.cookie(CSRF_COOKIE_NAME, csrfToken, buildCsrfCookieOptions(this.env));
      }
      res.status(200).json({ data: { user, csrfToken } });
    } catch (err) {
      next(err);
    }
  };

  updateMe = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) {
        throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const input = updateMyAccountSchema.parse(req.body);
      const homeTenantId = req.auth.homeTenantId ?? req.auth.tenantId;
      const result = await this.authService.updateMe(req.auth.userId, homeTenantId, input);
      if (result.passwordChanged) {
        this.clearSessionCookies(res);
      }
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  };

  changePassword = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) {
        throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const input = changePasswordSchema.parse(req.body);
      const homeTenantId = req.auth.homeTenantId ?? req.auth.tenantId;
      await this.authService.changePassword(req.auth.userId, homeTenantId, input);
      this.clearSessionCookies(res);
      res.status(200).json({ data: { success: true } });
    } catch (err) {
      next(err);
    }
  };

  forgotPassword = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const input = forgotPasswordSchema.parse(req.body);
      await this.authService.forgotPassword(input);
      res.status(200).json({
        data: {
          message: 'If an account exists for that email, a password reset link has been sent.',
        },
      });
    } catch (err) {
      next(err);
    }
  };

  resetPassword = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const input = resetPasswordSchema.parse(req.body);
      await this.authService.resetPassword(input);
      res.status(200).json({ data: { success: true } });
    } catch (err) {
      next(err);
    }
  };

  setupTotp = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) {
        throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const homeTenantId = req.auth.homeTenantId ?? req.auth.tenantId;
      const result = await this.authService.setupTotp(req.auth.userId, homeTenantId);
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  };

  enableTotp = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) {
        throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const input = enableTotpSchema.parse(req.body);
      const homeTenantId = req.auth.homeTenantId ?? req.auth.tenantId;
      await this.authService.enableTotp(req.auth.userId, homeTenantId, input);
      res.status(200).json({ data: { totpEnabled: true } });
    } catch (err) {
      next(err);
    }
  };

  disableTotp = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) {
        throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const input = disableTotpSchema.parse(req.body);
      const homeTenantId = req.auth.homeTenantId ?? req.auth.tenantId;
      await this.authService.disableTotp(req.auth.userId, homeTenantId, input);
      res.status(200).json({ data: { totpEnabled: false } });
    } catch (err) {
      next(err);
    }
  };

  private setSessionCookies(res: Response, session: AuthSessionResult): void {
    res.cookie(ACCESS_COOKIE_NAME, session.accessToken, buildAccessCookieOptions(this.env));
    res.cookie(REFRESH_COOKIE_NAME, session.refreshToken, buildRefreshCookieOptions(this.env));
    res.cookie(CSRF_COOKIE_NAME, session.csrfToken, buildCsrfCookieOptions(this.env));
  }

  private clearSessionCookies(res: Response): void {
    const accessOpts = buildAccessCookieOptions(this.env);
    const refreshOpts = buildRefreshCookieOptions(this.env);
    const csrfOpts = buildCsrfCookieOptions(this.env);
    res.clearCookie(ACCESS_COOKIE_NAME, { ...accessOpts, maxAge: undefined });
    res.clearCookie(REFRESH_COOKIE_NAME, { ...refreshOpts, maxAge: undefined });
    res.clearCookie(CSRF_COOKIE_NAME, { ...csrfOpts, maxAge: undefined });
  }
}

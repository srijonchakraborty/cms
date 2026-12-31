import type { Env } from '../../config/env.js';
import { AppError } from '../../middleware/error-handler.js';
import { LogOnlyEmailSender, type EmailSender } from '../../utils/email.js';
import {
  generateRandomToken,
  hashPassword,
  hashToken,
  verifyDummyPassword,
  verifyPassword,
} from '../../utils/password.js';
import { parseDurationToMs, signAccessToken } from '../../utils/tokens.js';
import { buildOtpAuthUri, generateTotpSecret, verifyTotpCode } from '../../utils/totp.js';
import type { AuthRepository, AuthUserRecord } from './auth.repository.js';
import type {
  AcceptInviteInput,
  AuthUserDto,
  ChangePasswordInput,
  DisableTotpInput,
  EnableTotpInput,
  ForgotPasswordInput,
  LoginInput,
  ResetPasswordInput,
  UpdateMyAccountInput,
} from './auth.schema.js';

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000;
const PASSWORD_RESET_TTL_MS = 30 * 60 * 1000;

export interface AuthSessionResult {
  user: AuthUserDto;
  accessToken: string;
  refreshToken: string;
  csrfToken: string;
}

export interface TotpSetupResult {
  secret: string;
  otpauthUri: string;
}

function toAuthUserDto(record: AuthUserRecord): AuthUserDto {
  const fcMenuEnabled =
    record.role === 'platform_admin'
      ? true
      : Boolean(record.fcMenuEnabled ?? record.tenantFcMenuEnabled ?? false);
  return {
    id: record.id,
    tenantId: record.tenantId,
    email: record.email,
    role: record.role,
    isActive: record.isActive,
    fcMenuEnabled,
    totpEnabled: record.totpEnabled,
    lastLoginAt: record.lastLoginAt ? record.lastLoginAt.toISOString() : null,
  };
}

export class AuthService {
  constructor(
    private readonly repo: AuthRepository,
    private readonly env: Pick<Env, 'JWT_SECRET' | 'JWT_EXPIRES_IN' | 'REFRESH_TOKEN_EXPIRES_IN'>,
    private readonly emailSender: EmailSender = new LogOnlyEmailSender(),
  ) {}

  async login(input: LoginInput): Promise<AuthSessionResult> {
    const user = await this.repo.findUserByEmail(input.email);
    const now = new Date();

    if (!user) {
      await verifyDummyPassword(input.password);
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    const isLocked = user.lockedUntil !== null && user.lockedUntil.getTime() > now.getTime();
    if (!user.isActive || isLocked) {
      await verifyDummyPassword(input.password);
      await this.repo.writeAuditLog({
        tenantId: user.tenantId,
        userId: user.id,
        action: isLocked ? 'auth.login_blocked_locked' : 'auth.login_blocked_inactive',
        entity: 'user',
        entityId: user.id,
      });
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    const passwordValid = await verifyPassword(user.passwordHash, input.password);
    if (!passwordValid) {
      await this.recordFailureAndThrow(user, now, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    if (user.totpEnabled) {
      if (!input.totpCode) {
        throw new AppError(401, 'TOTP_REQUIRED', 'Two-factor authentication code required');
      }
      if (!user.totpSecret || !verifyTotpCode(user.totpSecret, input.totpCode, now.getTime())) {
        await this.recordFailureAndThrow(
          user,
          now,
          'INVALID_TOTP_CODE',
          'Invalid two-factor authentication code',
        );
      }
    }

    await this.repo.recordSuccessfulLogin(user.id, user.tenantId, now);
    const session = await this.issueSession({ ...user, lastLoginAt: now }, now);

    await this.repo.writeAuditLog({
      tenantId: user.tenantId,
      userId: user.id,
      action: 'auth.login_succeeded',
      entity: 'user',
      entityId: user.id,
    });

    return session;
  }

  async refresh(rawRefreshToken: string | undefined): Promise<AuthSessionResult> {
    if (!rawRefreshToken) {
      throw new AppError(401, 'UNAUTHORIZED', 'Refresh token required');
    }

    const tokenHash = hashToken(rawRefreshToken);
    const stored = await this.repo.findRefreshTokenByHash(tokenHash);
    const now = new Date();

    if (!stored) {
      throw new AppError(401, 'UNAUTHORIZED', 'Invalid refresh token');
    }

    if (stored.revokedAt !== null) {
      await this.repo.revokeAllUserRefreshTokens(stored.userId, now);
      throw new AppError(401, 'TOKEN_REUSE_DETECTED', 'Refresh token has already been used');
    }

    if (stored.expiresAt.getTime() <= now.getTime()) {
      await this.repo.revokeRefreshTokenById(stored.id, now);
      throw new AppError(401, 'TOKEN_EXPIRED', 'Refresh token expired');
    }

    const user = await this.repo.findUserById(stored.userId);
    if (!user || !user.isActive) {
      await this.repo.revokeAllUserRefreshTokens(stored.userId, now);
      throw new AppError(401, 'UNAUTHORIZED', 'User account is inactive');
    }

    await this.repo.revokeRefreshTokenById(stored.id, now);
    return this.issueSession(user, now);
  }

  async logout(
    rawRefreshToken: string | undefined,
    actor?: { userId: string; tenantId: string },
  ): Promise<void> {
    const now = new Date();
    let auditActor = actor;

    if (rawRefreshToken) {
      const tokenHash = hashToken(rawRefreshToken);
      const stored = await this.repo.findRefreshTokenByHash(tokenHash);
      if (stored && stored.revokedAt === null) {
        await this.repo.revokeRefreshTokenById(stored.id, now);
      }
      if (!auditActor && stored) {
        const user = await this.repo.findUserById(stored.userId);
        if (user) {
          auditActor = { userId: user.id, tenantId: user.tenantId };
        }
      }
    }

    if (auditActor) {
      await this.repo.writeAuditLog({
        tenantId: auditActor.tenantId,
        userId: auditActor.userId,
        action: 'auth.logout',
        entity: 'user',
        entityId: auditActor.userId,
      });
    }
  }

  async getMe(userId: string, tenantId: string): Promise<AuthUserDto> {
    const user = await this.repo.findUserByIdAndTenant(userId, tenantId);
    if (!user || !user.isActive) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
    }
    return toAuthUserDto(user);
  }

  async updateMe(
    userId: string,
    tenantId: string,
    input: UpdateMyAccountInput,
  ): Promise<{ user: AuthUserDto; passwordChanged: boolean }> {
    const user = await this.repo.findUserByIdAndTenant(userId, tenantId);
    if (!user || !user.isActive) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
    }

    let currentRecord = user;
    let passwordChanged = false;

    if (input.newPassword !== undefined) {
      if (!input.currentPassword) {
        throw new AppError(400, 'CURRENT_PASSWORD_REQUIRED', 'Current password is required');
      }
      const currentValid = await verifyPassword(user.passwordHash, input.currentPassword);
      if (!currentValid) {
        throw new AppError(401, 'INVALID_CREDENTIALS', 'Current password is incorrect');
      }
    }

    if (input.email !== undefined && input.email !== user.email.toLowerCase()) {
      const existing = await this.repo.findUserByEmail(input.email);
      if (existing && existing.id !== user.id) {
        throw new AppError(409, 'USER_ALREADY_EXISTS', 'An account with this email already exists');
      }
      if (!this.repo.updateUserEmail) {
        throw new AppError(501, 'NOT_IMPLEMENTED', 'Account email update is not supported');
      }
      const updated = await this.repo.updateUserEmail(user.id, user.tenantId, input.email);
      if (!updated) {
        throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
      }
      currentRecord = updated;
    }

    if (input.newPassword !== undefined) {
      const newHash = await hashPassword(input.newPassword);
      await this.repo.updatePasswordHash(user.id, user.tenantId, newHash);
      await this.repo.revokeAllUserRefreshTokens(user.id, new Date());
      passwordChanged = true;
    }

    await this.repo.writeAuditLog({
      tenantId: user.tenantId,
      userId: user.id,
      action: 'auth.account_updated',
      entity: 'user',
      entityId: user.id,
      metadata: {
        emailChanged: input.email !== undefined && input.email !== user.email.toLowerCase(),
        passwordChanged,
      },
    });

    return {
      user: toAuthUserDto(currentRecord),
      passwordChanged,
    };
  }

  async acceptInvite(input: AcceptInviteInput): Promise<AuthSessionResult> {
    const tokenHash = hashToken(input.token);
    const invite = await this.repo.findInviteByTokenHash(tokenHash);
    const now = new Date();

    if (!invite || invite.acceptedAt !== null || invite.expiresAt.getTime() <= now.getTime()) {
      throw new AppError(400, 'INVALID_INVITE', 'Invite token is invalid or expired');
    }

    const existingUser = await this.repo.findUserByEmail(invite.email);
    if (existingUser) {
      throw new AppError(409, 'USER_ALREADY_EXISTS', 'An account with this email already exists');
    }

    const passwordHash = await hashPassword(input.password);

    let createdUser: AuthUserRecord;
    try {
      createdUser = await this.repo.acceptInviteCreateUser({
        inviteId: invite.id,
        tenantId: invite.tenantId,
        email: invite.email,
        passwordHash,
        role: invite.role,
        now,
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'TENANT_USER_LIMIT_REACHED') {
        throw new AppError(403, 'TENANT_LIMIT_REACHED', 'Tenant user limit reached');
      }
      throw err;
    }

    await this.repo.writeAuditLog({
      tenantId: createdUser.tenantId,
      userId: createdUser.id,
      action: 'auth.invite_accepted',
      entity: 'user',
      entityId: createdUser.id,
      metadata: { role: createdUser.role },
    });

    return this.issueSession(createdUser, now);
  }

  async changePassword(
    userId: string,
    tenantId: string,
    input: ChangePasswordInput,
  ): Promise<void> {
    const user = await this.repo.findUserByIdAndTenant(userId, tenantId);
    if (!user || !user.isActive) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
    }

    const currentValid = await verifyPassword(user.passwordHash, input.currentPassword);
    if (!currentValid) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Current password is incorrect');
    }

    const newHash = await hashPassword(input.newPassword);
    const now = new Date();
    await this.repo.updatePasswordHash(user.id, user.tenantId, newHash);
    await this.repo.revokeAllUserRefreshTokens(user.id, now);
    await this.repo.writeAuditLog({
      tenantId: user.tenantId,
      userId: user.id,
      action: 'auth.password_changed',
      entity: 'user',
      entityId: user.id,
    });
  }

  async forgotPassword(input: ForgotPasswordInput): Promise<void> {
    const user = await this.repo.findUserByEmail(input.email);
    if (!user || !user.isActive) {
      return;
    }

    const rawToken = generateRandomToken(32);
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_MS);

    await this.repo.createPasswordReset(user.id, tokenHash, expiresAt);
    await this.emailSender.sendPasswordReset({
      to: user.email,
      resetToken: rawToken,
      expiresAt,
    });
    await this.repo.writeAuditLog({
      tenantId: user.tenantId,
      userId: user.id,
      action: 'auth.password_reset_requested',
      entity: 'user',
      entityId: user.id,
    });
  }

  async resetPassword(input: ResetPasswordInput): Promise<void> {
    const tokenHash = hashToken(input.token);
    const reset = await this.repo.findPasswordResetByHash(tokenHash);
    const now = new Date();

    if (!reset || reset.usedAt !== null || reset.expiresAt.getTime() <= now.getTime()) {
      throw new AppError(400, 'INVALID_RESET_TOKEN', 'Password reset token is invalid or expired');
    }

    const user = await this.repo.findUserById(reset.userId);
    if (!user || !user.isActive) {
      throw new AppError(400, 'INVALID_RESET_TOKEN', 'Password reset token is invalid or expired');
    }

    const newHash = await hashPassword(input.newPassword);
    await this.repo.updatePasswordHash(user.id, user.tenantId, newHash);
    await this.repo.markPasswordResetUsed(reset.id, now);
    await this.repo.revokeAllUserRefreshTokens(user.id, now);
    await this.repo.writeAuditLog({
      tenantId: user.tenantId,
      userId: user.id,
      action: 'auth.password_reset_completed',
      entity: 'user',
      entityId: user.id,
    });
  }

  async setupTotp(userId: string, tenantId: string): Promise<TotpSetupResult> {
    const user = await this.repo.findUserByIdAndTenant(userId, tenantId);
    if (!user || !user.isActive) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
    }

    const secret = generateTotpSecret();
    await this.repo.setTotpSecret(user.id, user.tenantId, secret, false);

    return {
      secret,
      otpauthUri: buildOtpAuthUri(user.email, secret),
    };
  }

  async enableTotp(userId: string, tenantId: string, input: EnableTotpInput): Promise<void> {
    const user = await this.repo.findUserByIdAndTenant(userId, tenantId);
    if (!user || !user.isActive) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
    }
    if (!user.totpSecret) {
      throw new AppError(400, 'TOTP_NOT_INITIALIZED', 'Two-factor setup has not been started');
    }

    if (!verifyTotpCode(user.totpSecret, input.code)) {
      throw new AppError(400, 'INVALID_TOTP_CODE', 'Invalid two-factor authentication code');
    }

    await this.repo.setTotpSecret(user.id, user.tenantId, user.totpSecret, true);
    await this.repo.writeAuditLog({
      tenantId: user.tenantId,
      userId: user.id,
      action: 'auth.2fa_enabled',
      entity: 'user',
      entityId: user.id,
    });
  }

  async disableTotp(userId: string, tenantId: string, input: DisableTotpInput): Promise<void> {
    const user = await this.repo.findUserByIdAndTenant(userId, tenantId);
    if (!user || !user.isActive) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
    }

    const passwordValid = await verifyPassword(user.passwordHash, input.password);
    if (!passwordValid) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    if (!user.totpEnabled || !user.totpSecret || !verifyTotpCode(user.totpSecret, input.code)) {
      throw new AppError(400, 'INVALID_TOTP_CODE', 'Invalid two-factor authentication code');
    }

    await this.repo.setTotpSecret(user.id, user.tenantId, null, false);
    await this.repo.writeAuditLog({
      tenantId: user.tenantId,
      userId: user.id,
      action: 'auth.2fa_disabled',
      entity: 'user',
      entityId: user.id,
    });
  }

  private async recordFailureAndThrow(
    user: AuthUserRecord,
    now: Date,
    code: string,
    message: string,
  ): Promise<never> {
    const nextAttempts = user.failedLoginAttempts + 1;
    const lockUntil =
      nextAttempts >= MAX_FAILED_ATTEMPTS ? new Date(now.getTime() + LOCKOUT_DURATION_MS) : null;

    await this.repo.recordFailedLogin(user.id, user.tenantId, nextAttempts, lockUntil);
    await this.repo.writeAuditLog({
      tenantId: user.tenantId,
      userId: user.id,
      action: lockUntil ? 'auth.account_locked' : 'auth.login_failed',
      entity: 'user',
      entityId: user.id,
      metadata: { attempts: nextAttempts },
    });

    throw new AppError(401, code, message);
  }

  private async issueSession(user: AuthUserRecord, now: Date): Promise<AuthSessionResult> {
    const accessToken = await signAccessToken(
      { userId: user.id, tenantId: user.tenantId, role: user.role },
      this.env,
    );

    const refreshToken = generateRandomToken(48);
    const refreshTokenHash = hashToken(refreshToken);
    const refreshExpiresAt = new Date(
      now.getTime() + parseDurationToMs(this.env.REFRESH_TOKEN_EXPIRES_IN),
    );

    await this.repo.createRefreshToken(user.id, refreshTokenHash, refreshExpiresAt);
    const csrfToken = generateRandomToken(32);

    return {
      user: toAuthUserDto(user),
      accessToken,
      refreshToken,
      csrfToken,
    };
  }
}

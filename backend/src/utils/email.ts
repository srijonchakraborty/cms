import { logger } from './logger.js';

export interface InviteEmailPayload {
  to: string;
  tenantName: string;
  role: string;
  inviteToken: string;
  expiresAt: Date;
}

export interface PasswordResetEmailPayload {
  to: string;
  resetToken: string;
  expiresAt: Date;
}

export interface EmailSender {
  sendInvite(payload: InviteEmailPayload): Promise<void>;
  sendPasswordReset(payload: PasswordResetEmailPayload): Promise<void>;
}

/**
 * Default email adapter when SMTP is not configured.
 * Logs only non-secret delivery metadata (never raw tokens or URLs).
 */
export class LogOnlyEmailSender implements EmailSender {
  async sendInvite(payload: InviteEmailPayload): Promise<void> {
    logger.info(
      { tenantName: payload.tenantName, role: payload.role, expiresAt: payload.expiresAt.toISOString() },
      'Invite email queued (log-only adapter)',
    );
  }

  async sendPasswordReset(payload: PasswordResetEmailPayload): Promise<void> {
    logger.info(
      { expiresAt: payload.expiresAt.toISOString() },
      'Password reset email queued (log-only adapter)',
    );
  }
}

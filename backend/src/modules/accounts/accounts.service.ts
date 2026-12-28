import { AppError } from '../../middleware/error-handler.js';
import { LogOnlyEmailSender, type EmailSender } from '../../utils/email.js';
import { generateRandomToken, hashToken } from '../../utils/password.js';
import type { AccountsRepository, TenantUserSummary } from './accounts.repository.js';
import type { InviteUserInput, ListUsersQuery, UpdateUserStatusInput } from './accounts.schema.js';

const INVITE_TTL_MS = 48 * 60 * 60 * 1000;

export class AccountsService {
  constructor(
    private readonly repo: AccountsRepository,
    private readonly emailSender: EmailSender = new LogOnlyEmailSender(),
  ) {}

  async listUsers(
    tenantId: string,
    query: ListUsersQuery,
  ): Promise<{ items: TenantUserSummary[]; total: number; page: number; limit: number }> {
    const offset = (query.page - 1) * query.limit;
    const { items, total } = await this.repo.listTenantUsers(tenantId, query.limit, offset);
    return { items, total, page: query.page, limit: query.limit };
  }

  async inviteUser(
    tenantId: string,
    actorUserId: string,
    input: InviteUserInput,
  ): Promise<{ id: string; email: string; role: string; expiresAt: Date }> {
    const existing = await this.repo.findAnyUserByEmail(input.email);
    if (existing) {
      throw new AppError(409, 'USER_ALREADY_EXISTS', 'An account with this email already exists');
    }

    const rawToken = generateRandomToken(32);
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + INVITE_TTL_MS);

    let invite;
    try {
      invite = await this.repo.createUserInvite({
        tenantId,
        email: input.email,
        role: input.role,
        tokenHash,
        invitedBy: actorUserId,
        expiresAt,
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'TENANT_USER_LIMIT_REACHED') {
        throw new AppError(403, 'TENANT_LIMIT_REACHED', 'Tenant user limit reached');
      }
      if (err instanceof Error && err.message === 'TENANT_NOT_FOUND') {
        throw new AppError(404, 'TENANT_NOT_FOUND', 'Tenant not found');
      }
      throw err;
    }

    await this.emailSender.sendInvite({
      to: invite.email,
      tenantName: invite.tenantName,
      role: invite.role,
      inviteToken: rawToken,
      expiresAt: invite.expiresAt,
    });

    return {
      id: invite.id,
      email: invite.email,
      role: invite.role,
      expiresAt: invite.expiresAt,
    };
  }

  async updateUserStatus(
    tenantId: string,
    actorUserId: string,
    targetUserId: string,
    input: UpdateUserStatusInput,
  ): Promise<TenantUserSummary> {
    if (actorUserId === targetUserId && !input.isActive) {
      throw new AppError(400, 'CANNOT_DEACTIVATE_SELF', 'You cannot deactivate your own account');
    }

    const updated = await this.repo.updateUserActiveStatus(
      tenantId,
      targetUserId,
      input.isActive,
      actorUserId,
    );
    if (!updated) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }
    return updated;
  }

  async deleteUser(tenantId: string, actorUserId: string, targetUserId: string): Promise<void> {
    if (actorUserId === targetUserId) {
      throw new AppError(400, 'CANNOT_DELETE_SELF', 'You cannot delete your own account');
    }

    const deleted = await this.repo.deleteTenantUser(tenantId, targetUserId, actorUserId);
    if (!deleted) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }
  }
}

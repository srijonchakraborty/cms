import type { UserRole } from '../../db/types.js';
import { isProtectedAdminUser } from '../../middleware/auth.js';
import { AppError } from '../../middleware/error-handler.js';
import { LogOnlyEmailSender, type EmailSender } from '../../utils/email.js';
import { generateRandomToken, hashPassword, hashToken } from '../../utils/password.js';
import type { AccountsRepository, TenantUserSummary } from './accounts.repository.js';
import type {
  CreateUserInput,
  InviteUserInput,
  ListUsersQuery,
  UpdateUserInput,
  UpdateUserStatusInput,
} from './accounts.schema.js';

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

  async createUser(
    tenantId: string,
    actorUserId: string,
    actorRole: UserRole,
    input: CreateUserInput,
  ): Promise<TenantUserSummary> {
    if (actorRole !== 'platform_admin' && input.role === 'platform_admin') {
      throw new AppError(403, 'FORBIDDEN', 'Only system admin can create platform_admin accounts');
    }
    if (actorRole !== 'platform_admin' && input.fcMenuEnabled !== undefined) {
      throw new AppError(
        403,
        'FORBIDDEN',
        'Only system admin can grant or hide F-Commerce menu permission',
      );
    }

    const existing = await this.repo.findAnyUserByEmail(input.email);
    if (existing) {
      throw new AppError(409, 'USER_ALREADY_EXISTS', 'An account with this email already exists');
    }

    const passwordHash = await hashPassword(input.password);
    try {
      return await this.repo.createTenantUser({
        tenantId,
        email: input.email,
        passwordHash,
        role: input.role,
        isActive: input.isActive,
        fcMenuEnabled: input.fcMenuEnabled,
        actorUserId,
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
  }

  async updateUser(
    tenantId: string,
    actorUserId: string,
    actorRole: UserRole,
    targetUserId: string,
    input: UpdateUserInput,
  ): Promise<TenantUserSummary> {
    const target = await this.repo.findTenantUserById(tenantId, targetUserId);
    if (!target) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }

    if (isProtectedAdminUser(target)) {
      if (actorRole !== 'platform_admin') {
        throw new AppError(403, 'CANNOT_MODIFY_ADMIN', 'The admin user cannot be modified');
      }
      if (input.isActive === false || (input.role !== undefined && input.role !== 'platform_admin')) {
        throw new AppError(
          403,
          'CANNOT_MODIFY_ADMIN',
          'The admin user cannot be deactivated or demoted',
        );
      }
    }

    if (actorRole !== 'platform_admin' && input.role === 'platform_admin') {
      throw new AppError(403, 'FORBIDDEN', 'Only system admin can assign platform_admin role');
    }
    if (actorRole !== 'platform_admin' && input.fcMenuEnabled !== undefined) {
      throw new AppError(
        403,
        'FORBIDDEN',
        'Only system admin can grant or hide F-Commerce menu permission',
      );
    }

    if (actorUserId === targetUserId && input.isActive === false) {
      throw new AppError(400, 'CANNOT_DEACTIVATE_SELF', 'You cannot deactivate your own account');
    }

    if (input.email !== undefined && input.email !== target.email.toLowerCase()) {
      const existing = await this.repo.findAnyUserByEmail(input.email);
      if (existing && existing.id !== target.id) {
        throw new AppError(409, 'USER_ALREADY_EXISTS', 'An account with this email already exists');
      }
    }

    const passwordHash = input.password ? await hashPassword(input.password) : undefined;
    const updated = await this.repo.updateTenantUser({
      tenantId,
      userId: targetUserId,
      actorUserId,
      email: input.email,
      role: input.role,
      isActive: input.isActive,
      fcMenuEnabled: input.fcMenuEnabled,
      passwordHash,
    });
    if (!updated) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }
    return updated;
  }

  async inviteUser(
    tenantId: string,
    actorUserId: string,
    input: InviteUserInput,
  ): Promise<{ id: string; email: string; role: string; expiresAt: Date; inviteToken: string }> {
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
      inviteToken: rawToken,
    };
  }

  async updateUserStatus(
    tenantId: string,
    actorUserId: string,
    actorRole: UserRole,
    targetUserId: string,
    input: UpdateUserStatusInput,
  ): Promise<TenantUserSummary> {
    if (actorUserId === targetUserId && !input.isActive) {
      throw new AppError(400, 'CANNOT_DEACTIVATE_SELF', 'You cannot deactivate your own account');
    }

    const target = await this.repo.findTenantUserById(tenantId, targetUserId);
    if (!target) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }

    if (isProtectedAdminUser(target) && (!input.isActive || actorRole !== 'platform_admin')) {
      throw new AppError(403, 'CANNOT_MODIFY_ADMIN', 'The admin user cannot be deactivated');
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
    const target = await this.repo.findTenantUserById(tenantId, targetUserId);
    if (!target) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }

    if (isProtectedAdminUser(target)) {
      throw new AppError(403, 'CANNOT_DELETE_ADMIN', 'The admin user cannot be deleted');
    }

    if (actorUserId === targetUserId) {
      throw new AppError(400, 'CANNOT_DELETE_SELF', 'You cannot delete your own account');
    }

    const deleted = await this.repo.deleteTenantUser(tenantId, targetUserId, actorUserId);
    if (!deleted) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }
  }
}

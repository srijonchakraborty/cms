import { AppError } from '../../middleware/error-handler.js';
import { LogOnlyEmailSender, type EmailSender } from '../../utils/email.js';
import { generateRandomToken, hashPassword, hashToken } from '../../utils/password.js';
import type {
  TenantExportPayload,
  TenantOwnerSummary,
  TenantRecord,
  TenantsRepository,
} from './tenants.repository.js';
import type {
  CreateTenantInput,
  ListTenantsQuery,
  UpdateTenantInput,
} from './tenants.schema.js';

const INVITE_TTL_MS = 48 * 60 * 60 * 1000;

export class TenantsService {
  constructor(
    private readonly repo: TenantsRepository,
    private readonly emailSender: EmailSender = new LogOnlyEmailSender(),
  ) {}

  async getMyTenant(tenantId: string): Promise<TenantRecord> {
    const tenant = await this.repo.findById(tenantId);
    if (!tenant) {
      throw new AppError(404, 'TENANT_NOT_FOUND', 'Tenant not found');
    }
    return tenant;
  }

  async exportMyTenant(tenantId: string): Promise<TenantExportPayload> {
    const payload = await this.repo.exportTenantData(tenantId);
    if (!payload) {
      throw new AppError(404, 'TENANT_NOT_FOUND', 'Tenant not found');
    }
    return payload;
  }

  async listTenants(query: ListTenantsQuery): Promise<{
    items: TenantRecord[];
    total: number;
    page: number;
    limit: number;
  }> {
    const offset = (query.page - 1) * query.limit;
    const { items, total } = await this.repo.list(query.limit, offset);
    return { items, total, page: query.page, limit: query.limit };
  }

  async createTenant(
    actorUserId: string,
    input: CreateTenantInput,
  ): Promise<{
    tenant: TenantRecord;
    invite?: { id: string; email: string; role: 'owner'; expiresAt: Date; inviteToken: string };
    owner?: TenantOwnerSummary;
  }> {
    const existing = await this.repo.findBySlug(input.slug);
    if (existing) {
      throw new AppError(409, 'TENANT_SLUG_TAKEN', 'Tenant slug is already in use');
    }

    if (this.repo.findUserByEmail) {
      const existingUser = await this.repo.findUserByEmail(input.ownerEmail);
      if (existingUser) {
        throw new AppError(409, 'USER_ALREADY_EXISTS', 'An account with this email already exists');
      }
    }

    if (input.ownerPassword && this.repo.createTenantWithOwnerUser) {
      const ownerPasswordHash = await hashPassword(input.ownerPassword);
      return this.repo.createTenantWithOwnerUser({
        name: input.name,
        slug: input.slug,
        ownerEmail: input.ownerEmail,
        ownerPasswordHash,
        invitedByUserId: actorUserId,
        fcMenuEnabled: input.fcMenuEnabled,
        maxSites: input.maxSites,
        maxPagesPerSite: input.maxPagesPerSite,
        maxUsers: input.maxUsers,
        maxStorageBytes: input.maxStorageBytes,
      });
    }

    const rawInviteToken = generateRandomToken(32);
    const inviteTokenHash = hashToken(rawInviteToken);
    const inviteExpiresAt = new Date(Date.now() + INVITE_TTL_MS);

    const created = await this.repo.createTenantWithOwnerInvite({
      name: input.name,
      slug: input.slug,
      ownerEmail: input.ownerEmail,
      inviteTokenHash,
      inviteExpiresAt,
      invitedByUserId: actorUserId,
      fcMenuEnabled: input.fcMenuEnabled,
      maxSites: input.maxSites,
      maxPagesPerSite: input.maxPagesPerSite,
      maxUsers: input.maxUsers,
      maxStorageBytes: input.maxStorageBytes,
    });

    await this.emailSender.sendInvite({
      to: input.ownerEmail,
      tenantName: created.tenant.name,
      role: 'owner',
      inviteToken: rawInviteToken,
      expiresAt: inviteExpiresAt,
    });

    return {
      tenant: created.tenant,
      invite: {
        ...created.invite,
        inviteToken: rawInviteToken,
      },
    };
  }

  async updateTenant(tenantId: string, input: UpdateTenantInput): Promise<TenantRecord> {
    if (!this.repo.updateTenant) {
      throw new AppError(501, 'NOT_IMPLEMENTED', 'Tenant update not supported');
    }
    const updated = await this.repo.updateTenant(tenantId, input);
    if (!updated) {
      throw new AppError(404, 'TENANT_NOT_FOUND', 'Tenant not found');
    }
    return updated;
  }
}

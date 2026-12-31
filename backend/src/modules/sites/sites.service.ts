import type { UserRole } from '../../db/types.js';
import { AppError } from '../../middleware/error-handler.js';
import type { SiteRecord, SitesRepository } from './sites.repository.js';
import type {
  AssignSiteTenantInput,
  CreateSiteInput,
  ListSitesQuery,
  UpdateSiteInput,
} from './sites.schema.js';

export class SitesService {
  constructor(private readonly repo: SitesRepository) {}

  async listSites(
    tenantId: string,
    query: ListSitesQuery,
    actorRole?: UserRole,
  ): Promise<{ items: SiteRecord[]; total: number; page: number; limit: number }> {
    const offset = (query.page - 1) * query.limit;
    if (query.allTenants && actorRole === 'platform_admin' && this.repo.listAllTenants) {
      const { items, total } = await this.repo.listAllTenants(query.limit, offset);
      return { items, total, page: query.page, limit: query.limit };
    }
    const { items, total } = await this.repo.list(tenantId, query.limit, offset);
    return { items, total, page: query.page, limit: query.limit };
  }

  async getSite(
    tenantId: string,
    siteId: string,
    options?: { actorRole?: UserRole; isTenantSwitched?: boolean },
  ): Promise<SiteRecord> {
    let site = await this.repo.findById(tenantId, siteId);
    if (
      !site &&
      options?.actorRole === 'platform_admin' &&
      !options?.isTenantSwitched &&
      this.repo.findByIdAcrossTenants
    ) {
      site = await this.repo.findByIdAcrossTenants(siteId);
    }
    if (!site) {
      throw new AppError(404, 'SITE_NOT_FOUND', 'Site not found');
    }
    return site;
  }

  async createSite(
    tenantId: string,
    actorUserId: string,
    input: CreateSiteInput,
  ): Promise<SiteRecord> {
    const existingSlug = await this.repo.findBySlug(input.slug);
    if (existingSlug) {
      throw new AppError(409, 'SITE_SLUG_TAKEN', 'Site slug is already in use');
    }

    try {
      return await this.repo.create({
        tenantId,
        actorUserId,
        title: input.title,
        slug: input.slug,
        theme: input.theme ?? {},
        settings: input.settings ?? {},
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'TENANT_SITE_LIMIT_REACHED') {
        throw new AppError(403, 'TENANT_LIMIT_REACHED', 'Tenant site limit reached');
      }
      throw err;
    }
  }

  async updateSite(
    tenantId: string,
    siteId: string,
    actorUserId: string,
    input: UpdateSiteInput,
  ): Promise<SiteRecord> {
    if (input.slug) {
      const existingSlug = await this.repo.findBySlug(input.slug);
      if (existingSlug && existingSlug.id !== siteId) {
        throw new AppError(409, 'SITE_SLUG_TAKEN', 'Site slug is already in use');
      }
    }

    const updated = await this.repo.update(tenantId, siteId, actorUserId, input);
    if (!updated) {
      throw new AppError(404, 'SITE_NOT_FOUND', 'Site not found');
    }
    return updated;
  }

  async deleteSite(tenantId: string, siteId: string, actorUserId: string): Promise<void> {
    const deleted = await this.repo.softDelete(tenantId, siteId, actorUserId);
    if (!deleted) {
      throw new AppError(404, 'SITE_NOT_FOUND', 'Site not found');
    }
  }

  async assignSiteToTenant(
    siteId: string,
    actorUserId: string,
    actorRole: UserRole,
    input: AssignSiteTenantInput,
  ): Promise<{ site: SiteRecord; previousTenantId: string; transferred: boolean }> {
    if (actorRole !== 'platform_admin') {
      throw new AppError(403, 'FORBIDDEN', 'Only system admin can assign sites to clients');
    }
    if (!this.repo.assignSiteToTenant) {
      throw new AppError(501, 'NOT_IMPLEMENTED', 'Site assignment is not supported');
    }

    try {
      return await this.repo.assignSiteToTenant({
        siteId,
        targetTenantId: input.targetTenantId,
        actorUserId,
      });
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === 'SITE_NOT_FOUND') {
          throw new AppError(404, 'SITE_NOT_FOUND', 'Site not found');
        }
        if (err.message === 'TENANT_NOT_FOUND') {
          throw new AppError(404, 'TENANT_NOT_FOUND', 'Target client workspace not found');
        }
        if (err.message === 'TENANT_SITE_LIMIT_REACHED') {
          throw new AppError(
            403,
            'TENANT_LIMIT_REACHED',
            'Target client has reached its maximum sites limit (increase Max Sites under Workspaces)',
          );
        }
        if (err.message === 'TENANT_STORAGE_LIMIT_REACHED') {
          throw new AppError(
            403,
            'TENANT_STORAGE_LIMIT_REACHED',
            'Target client has reached its maximum storage quota',
          );
        }
      }
      throw err;
    }
  }
}

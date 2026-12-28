import { AppError } from '../../middleware/error-handler.js';
import type { MenuRecord, MenusRepository } from './menus.repository.js';
import type { UpsertMenuInput } from './menus.schema.js';

export class MenusService {
  constructor(private readonly repo: MenusRepository) {}

  async listSiteMenus(tenantId: string, siteId: string): Promise<MenuRecord[]> {
    const exists = await this.repo.siteExistsForTenant(tenantId, siteId);
    if (!exists) {
      throw new AppError(404, 'SITE_NOT_FOUND', 'Site not found');
    }
    return this.repo.listBySite(tenantId, siteId);
  }

  async upsertSiteMenu(
    tenantId: string,
    siteId: string,
    actorUserId: string,
    input: UpsertMenuInput,
  ): Promise<MenuRecord> {
    const exists = await this.repo.siteExistsForTenant(tenantId, siteId);
    if (!exists) {
      throw new AppError(404, 'SITE_NOT_FOUND', 'Site not found');
    }

    return this.repo.upsert({
      tenantId,
      siteId,
      actorUserId,
      name: input.name,
      items: input.items,
    });
  }
}

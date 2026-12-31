import { AppError } from '../../middleware/error-handler.js';
import type {
  LocalizationEntryRecord,
  LocalizationRepository,
} from './localization.repository.js';
import type {
  ImportLocalizationInput,
  ListLocalizationQuery,
  PublishLocalizationInput,
  UpsertLocalizationInput,
} from './localization.schema.js';

export class LocalizationService {
  constructor(private readonly repo: LocalizationRepository) {}

  async listEntries(
    tenantId: string,
    query: ListLocalizationQuery,
  ): Promise<LocalizationEntryRecord[]> {
    if (query.siteId) {
      const exists = await this.repo.siteExistsForTenant(tenantId, query.siteId);
      if (!exists) {
        throw new AppError(404, 'SITE_NOT_FOUND', 'Site not found');
      }
    }

    const items = await this.repo.listEntries(tenantId, {
      scope: query.scope,
      siteId: query.siteId,
    });

    const search = query.search?.trim().toLowerCase();
    if (!search) {
      return items;
    }
    return items.filter(
      (item) =>
        item.key.toLowerCase().includes(search) ||
        item.description.toLowerCase().includes(search) ||
        Object.values(item.values).some((v) => v.toLowerCase().includes(search)),
    );
  }

  async upsertEntry(
    tenantId: string,
    actorUserId: string,
    input: UpsertLocalizationInput,
  ): Promise<LocalizationEntryRecord> {
    const siteId = input.scope === 'site' ? (input.siteId ?? null) : null;
    if (siteId) {
      const exists = await this.repo.siteExistsForTenant(tenantId, siteId);
      if (!exists) {
        throw new AppError(404, 'SITE_NOT_FOUND', 'Site not found');
      }
    }

    return this.repo.upsertEntry({
      tenantId,
      siteId,
      actorUserId,
      scope: input.scope,
      key: input.key,
      description: input.description ?? '',
      values: input.values,
      publish: Boolean(input.publish),
    });
  }

  async importEntries(
    tenantId: string,
    actorUserId: string,
    input: ImportLocalizationInput,
  ): Promise<{ createdCount: number; updatedCount: number }> {
    const siteId = input.scope === 'site' ? (input.siteId ?? null) : null;
    if (siteId) {
      const exists = await this.repo.siteExistsForTenant(tenantId, siteId);
      if (!exists) {
        throw new AppError(404, 'SITE_NOT_FOUND', 'Site not found');
      }
    }

    return this.repo.importEntries({
      tenantId,
      siteId,
      actorUserId,
      scope: input.scope,
      entries: input.entries.map((e) => ({
        key: e.key,
        description: e.description ?? '',
        values: e.values,
      })),
      publish: Boolean(input.publish),
      overwriteExisting: Boolean(input.overwriteExisting),
    });
  }

  async publishEntries(
    tenantId: string,
    actorUserId: string,
    input: PublishLocalizationInput,
  ): Promise<{ publishedCount: number }> {
    if (input.siteId) {
      const exists = await this.repo.siteExistsForTenant(tenantId, input.siteId);
      if (!exists) {
        throw new AppError(404, 'SITE_NOT_FOUND', 'Site not found');
      }
    }

    const publishedCount = await this.repo.publishEntries(tenantId, actorUserId, {
      scope: input.scope,
      siteId: input.siteId,
      ids: input.ids,
    });
    return { publishedCount };
  }

  async deleteEntry(tenantId: string, entryId: string, actorUserId: string): Promise<void> {
    const deleted = await this.repo.deleteEntry(tenantId, entryId, actorUserId);
    if (!deleted) {
      throw new AppError(404, 'LOCALIZATION_ENTRY_NOT_FOUND', 'Localization entry not found');
    }
  }

  async getPublishedCmsBundles(tenantId: string): Promise<Record<string, Record<string, string>>> {
    return this.repo.getPublishedCmsBundles(tenantId);
  }
}

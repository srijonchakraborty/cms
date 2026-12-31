import { AppError } from '../../middleware/error-handler.js';
import type {
  ImportLanguagePackResult,
  LanguagesRepository,
  SiteLanguagePack,
} from './languages.repository.js';
import type { ImportSiteLanguagePackInput } from './languages.schema.js';

export class LanguagesService {
  constructor(private readonly repo: LanguagesRepository) {}

  async exportSiteLanguages(
    tenantId: string,
    siteId: string,
    locale?: string,
  ): Promise<SiteLanguagePack> {
    const pack = await this.repo.exportLanguagePack(tenantId, siteId, locale);
    if (!pack) {
      throw new AppError(404, 'SITE_NOT_FOUND', 'Site not found');
    }
    return pack;
  }

  async importSiteLanguages(
    tenantId: string,
    siteId: string,
    actorUserId: string,
    pack: ImportSiteLanguagePackInput,
  ): Promise<ImportLanguagePackResult> {
    const result = await this.repo.importLanguagePack(tenantId, siteId, actorUserId, pack);
    if (!result) {
      throw new AppError(404, 'SITE_NOT_FOUND', 'Site not found');
    }
    return result;
  }
}

import { AppError } from '../../middleware/error-handler.js';
import type { SiteRecord } from '../sites/sites.repository.js';
import type { SiteTemplateRecord, TemplatesRepository } from './templates.repository.js';
import type { CreateSiteFromTemplateInput } from './templates.schema.js';

export class TemplatesService {
  constructor(private readonly repo: TemplatesRepository) {}

  async listTemplates(): Promise<SiteTemplateRecord[]> {
    return this.repo.listTemplates();
  }

  async createSiteFromTemplate(
    tenantId: string,
    actorUserId: string,
    input: CreateSiteFromTemplateInput,
  ): Promise<{ site: SiteRecord; createdPagesCount: number }> {
    const template = await this.repo.findTemplateById(input.templateId);
    if (!template) {
      throw new AppError(404, 'TEMPLATE_NOT_FOUND', 'Site template not found');
    }

    const existingSlug = await this.repo.findSiteBySlug(input.slug);
    if (existingSlug) {
      throw new AppError(409, 'SITE_SLUG_TAKEN', 'Site slug is already in use');
    }

    try {
      return await this.repo.createSiteFromTemplate({
        tenantId,
        actorUserId,
        template,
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
}

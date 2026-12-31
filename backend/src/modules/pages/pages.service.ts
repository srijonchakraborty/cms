import type { Env } from '../../config/env.js';
import { AppError } from '../../middleware/error-handler.js';
import { signPreviewToken } from '../../utils/tokens.js';
import type { GovernanceRepository } from '../governance/governance.repository.js';
import type { PageRecord, PagesRepository, PageTranslationRecord } from './pages.repository.js';
import type {
  CreatePageInput,
  ListPagesQuery,
  SchedulePageInput,
  UpdatePageInput,
  UpsertPageTranslationInput,
} from './pages.schema.js';

export class PagesService {
  constructor(
    private readonly repo: PagesRepository,
    private readonly governanceRepo?: Pick<GovernanceRepository, 'recordPageRevision'>,
    private readonly env?: Pick<Env, 'JWT_SECRET'>,
  ) {}

  async listSitePages(
    tenantId: string,
    siteId: string,
    query: ListPagesQuery,
  ): Promise<{ items: PageRecord[]; total: number; page: number; limit: number }> {
    const exists = await this.repo.siteExistsForTenant(tenantId, siteId);
    if (!exists) {
      throw new AppError(404, 'SITE_NOT_FOUND', 'Site not found');
    }

    const offset = (query.page - 1) * query.limit;
    const { items, total } = await this.repo.listBySite(tenantId, siteId, query.limit, offset);
    return { items, total, page: query.page, limit: query.limit };
  }

  async getPage(tenantId: string, pageId: string): Promise<PageRecord> {
    const page = await this.repo.findById(tenantId, pageId);
    if (!page) {
      throw new AppError(404, 'PAGE_NOT_FOUND', 'Page not found');
    }
    return page;
  }

  async createPage(
    tenantId: string,
    siteId: string,
    actorUserId: string,
    input: CreatePageInput,
  ): Promise<PageRecord> {
    const exists = await this.repo.siteExistsForTenant(tenantId, siteId);
    if (!exists) {
      throw new AppError(404, 'SITE_NOT_FOUND', 'Site not found');
    }

    const existingSlug = await this.repo.findBySiteAndSlug(tenantId, siteId, input.slug);
    if (existingSlug) {
      throw new AppError(409, 'PAGE_SLUG_TAKEN', 'Page slug already exists on this site');
    }

    try {
      return await this.repo.create({
        tenantId,
        siteId,
        actorUserId,
        slug: input.slug,
        title: input.title,
        seoTitle: input.seoTitle ?? null,
        seoDescription: input.seoDescription ?? null,
        seoImageUrl: input.seoImageUrl ?? null,
        canonicalUrl: input.canonicalUrl ?? null,
        sortOrder: input.sortOrder ?? 0,
        blocks: input.blocks ?? [],
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'TENANT_PAGE_LIMIT_REACHED') {
        throw new AppError(403, 'TENANT_LIMIT_REACHED', 'Tenant page limit reached for this site');
      }
      throw err;
    }
  }

  async updatePage(
    tenantId: string,
    pageId: string,
    actorUserId: string,
    input: UpdatePageInput,
  ): Promise<PageRecord> {
    const existing = await this.repo.findById(tenantId, pageId);
    if (!existing) {
      throw new AppError(404, 'PAGE_NOT_FOUND', 'Page not found');
    }

    if (input.slug && input.slug !== existing.slug) {
      const slugConflict = await this.repo.findBySiteAndSlug(tenantId, existing.siteId, input.slug);
      if (slugConflict && slugConflict.id !== pageId) {
        throw new AppError(409, 'PAGE_SLUG_TAKEN', 'Page slug already exists on this site');
      }
    }

    const updated = await this.repo.update(tenantId, pageId, actorUserId, input);
    if (!updated) {
      throw new AppError(404, 'PAGE_NOT_FOUND', 'Page not found');
    }

    if (input.blocks !== undefined && this.governanceRepo) {
      await this.governanceRepo.recordPageRevision({
        tenantId,
        pageId: updated.id,
        blocks: updated.blocks,
        createdBy: actorUserId,
      });
    }

    return updated;
  }

  async deletePage(tenantId: string, pageId: string, actorUserId: string): Promise<void> {
    const deleted = await this.repo.softDelete(tenantId, pageId, actorUserId);
    if (!deleted) {
      throw new AppError(404, 'PAGE_NOT_FOUND', 'Page not found');
    }
  }

  async publishPage(tenantId: string, pageId: string, actorUserId: string): Promise<PageRecord> {
    const published = await this.repo.publishPage(tenantId, pageId, actorUserId);
    if (!published) {
      throw new AppError(404, 'PAGE_NOT_FOUND', 'Page not found');
    }
    return published;
  }

  async schedulePage(
    tenantId: string,
    pageId: string,
    actorUserId: string,
    input: SchedulePageInput,
  ): Promise<PageRecord> {
    let publishAtDate: Date | null = null;
    if (input.publishAt !== null) {
      publishAtDate = new Date(input.publishAt);
      if (publishAtDate.getTime() <= Date.now()) {
        throw new AppError(400, 'INVALID_SCHEDULE_TIME', 'publishAt must be in the future');
      }
    }

    const scheduled = await this.repo.schedulePage(tenantId, pageId, actorUserId, publishAtDate);
    if (!scheduled) {
      throw new AppError(404, 'PAGE_NOT_FOUND', 'Page not found');
    }
    return scheduled;
  }

  async createPreviewToken(
    tenantId: string,
    pageId: string,
  ): Promise<{ previewToken: string; expiresInSeconds: number }> {
    if (!this.env) {
      throw new AppError(500, 'SERVER_MISCONFIGURED', 'JWT configuration unavailable');
    }
    const page = await this.repo.findById(tenantId, pageId);
    if (!page) {
      throw new AppError(404, 'PAGE_NOT_FOUND', 'Page not found');
    }
    const previewToken = await signPreviewToken({ pageId: page.id, tenantId }, this.env, '15m');
    return { previewToken, expiresInSeconds: 900 };
  }

  async publishDuePages(now: Date = new Date()): Promise<number> {
    return this.repo.publishDuePages(now);
  }

  async listTranslations(tenantId: string, pageId: string): Promise<PageTranslationRecord[]> {
    const page = await this.repo.findById(tenantId, pageId);
    if (!page) {
      throw new AppError(404, 'PAGE_NOT_FOUND', 'Page not found');
    }
    if (!this.repo.listTranslations) {
      return [];
    }
    return this.repo.listTranslations(tenantId, pageId);
  }

  async upsertTranslation(
    tenantId: string,
    pageId: string,
    locale: string,
    actorUserId: string,
    input: UpsertPageTranslationInput,
  ): Promise<PageTranslationRecord> {
    const page = await this.repo.findById(tenantId, pageId);
    if (!page) {
      throw new AppError(404, 'PAGE_NOT_FOUND', 'Page not found');
    }
    if (!this.repo.upsertTranslation) {
      throw new AppError(500, 'NOT_IMPLEMENTED', 'Page translations not supported');
    }
    return this.repo.upsertTranslation({
      tenantId,
      siteId: page.siteId,
      pageId: page.id,
      actorUserId,
      locale,
      title: input.title,
      seoTitle: input.seoTitle ?? null,
      seoDescription: input.seoDescription ?? null,
      blocks: input.blocks,
      publish: input.publish,
    });
  }

  async deleteTranslation(
    tenantId: string,
    pageId: string,
    locale: string,
    actorUserId: string,
  ): Promise<void> {
    const page = await this.repo.findById(tenantId, pageId);
    if (!page) {
      throw new AppError(404, 'PAGE_NOT_FOUND', 'Page not found');
    }
    if (!this.repo.deleteTranslation) {
      throw new AppError(500, 'NOT_IMPLEMENTED', 'Page translations not supported');
    }
    const deleted = await this.repo.deleteTranslation(tenantId, pageId, locale, actorUserId);
    if (!deleted) {
      throw new AppError(404, 'TRANSLATION_NOT_FOUND', 'Page translation not found');
    }
  }
}

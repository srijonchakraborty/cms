import { and, asc, count, eq, isNotNull, isNull, lte } from 'drizzle-orm';
import { withDbRetry, type Database } from '../../db/client.js';
import { auditLogs, pages, pageTranslations, sites, tenants } from '../../db/schema.js';
import { withTenantFilter, withTenantTransaction } from '../../db/tenant-scope.js';
import type { PageBlock, PageStatus } from '../../db/types.js';

export interface PageTranslationRecord {
  id: string;
  tenantId: string;
  siteId: string;
  pageId: string;
  locale: string;
  title: string;
  seoTitle: string | null;
  seoDescription: string | null;
  blocks: PageBlock[];
  publishedBlocks: PageBlock[];
  createdAt: Date;
  updatedAt: Date;
}

export interface PageRecord {
  id: string;
  tenantId: string;
  siteId: string;
  slug: string;
  title: string;
  seoTitle: string | null;
  seoDescription: string | null;
  seoImageUrl: string | null;
  canonicalUrl: string | null;
  status: PageStatus;
  sortOrder: number;
  blocks: PageBlock[];
  publishedBlocks: PageBlock[];
  publishAt: Date | null;
  publishedAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface PagesRepository {
  siteExistsForTenant(tenantId: string, siteId: string): Promise<boolean>;
  listBySite(
    tenantId: string,
    siteId: string,
    limit: number,
    offset: number,
  ): Promise<{ items: PageRecord[]; total: number }>;
  findById(tenantId: string, pageId: string): Promise<PageRecord | null>;
  findBySiteAndSlug(tenantId: string, siteId: string, slug: string): Promise<PageRecord | null>;
  create(params: {
    tenantId: string;
    siteId: string;
    actorUserId: string;
    slug: string;
    title: string;
    seoTitle: string | null;
    seoDescription: string | null;
    seoImageUrl: string | null;
    canonicalUrl: string | null;
    sortOrder: number;
    blocks: PageBlock[];
  }): Promise<PageRecord>;
  update(
    tenantId: string,
    pageId: string,
    actorUserId: string,
    patch: {
      slug?: string;
      title?: string;
      seoTitle?: string | null;
      seoDescription?: string | null;
      seoImageUrl?: string | null;
      canonicalUrl?: string | null;
      sortOrder?: number;
      blocks?: PageBlock[];
    },
  ): Promise<PageRecord | null>;
  softDelete(tenantId: string, pageId: string, actorUserId: string): Promise<boolean>;
  publishPage(tenantId: string, pageId: string, actorUserId: string): Promise<PageRecord | null>;
  schedulePage(
    tenantId: string,
    pageId: string,
    actorUserId: string,
    publishAt: Date | null,
  ): Promise<PageRecord | null>;
  publishDuePages(now: Date): Promise<number>;
  listTranslations?(tenantId: string, pageId: string): Promise<PageTranslationRecord[]>;
  upsertTranslation?(params: {
    tenantId: string;
    siteId: string;
    pageId: string;
    actorUserId: string;
    locale: string;
    title: string;
    seoTitle: string | null;
    seoDescription: string | null;
    blocks: PageBlock[];
    publish?: boolean;
  }): Promise<PageTranslationRecord>;
  deleteTranslation?(
    tenantId: string,
    pageId: string,
    locale: string,
    actorUserId: string,
  ): Promise<boolean>;
}

export class DrizzlePagesRepository implements PagesRepository {
  constructor(private readonly db: Database) {}

  async siteExistsForTenant(tenantId: string, siteId: string): Promise<boolean> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const rows = await tx
          .select({ id: sites.id })
          .from(sites)
          .where(withTenantFilter(sites, tenantId, and(eq(sites.id, siteId), isNull(sites.deletedAt))))
          .limit(1);
        return rows.length > 0;
      }),
    );
  }

  async listBySite(
    tenantId: string,
    siteId: string,
    limit: number,
    offset: number,
  ): Promise<{ items: PageRecord[]; total: number }> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const whereClause = withTenantFilter(
          pages,
          tenantId,
          and(eq(pages.siteId, siteId), isNull(pages.deletedAt)),
        );
        const [items, totalRows] = await Promise.all([
          tx
            .select()
            .from(pages)
            .where(whereClause)
            .orderBy(asc(pages.sortOrder), asc(pages.createdAt))
            .limit(limit)
            .offset(offset),
          tx.select({ total: count() }).from(pages).where(whereClause),
        ]);
        return { items, total: totalRows[0]?.total ?? 0 };
      }),
    );
  }

  async findById(tenantId: string, pageId: string): Promise<PageRecord | null> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const rows = await tx
          .select()
          .from(pages)
          .where(withTenantFilter(pages, tenantId, and(eq(pages.id, pageId), isNull(pages.deletedAt))))
          .limit(1);
        return rows[0] ?? null;
      }),
    );
  }

  async findBySiteAndSlug(
    tenantId: string,
    siteId: string,
    slug: string,
  ): Promise<PageRecord | null> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const rows = await tx
          .select()
          .from(pages)
          .where(
            withTenantFilter(
              pages,
              tenantId,
              and(eq(pages.siteId, siteId), eq(pages.slug, slug)),
            ),
          )
          .limit(1);
        return rows[0] ?? null;
      }),
    );
  }

  async create(params: {
    tenantId: string;
    siteId: string;
    actorUserId: string;
    slug: string;
    title: string;
    seoTitle: string | null;
    seoDescription: string | null;
    seoImageUrl: string | null;
    canonicalUrl: string | null;
    sortOrder: number;
    blocks: PageBlock[];
  }): Promise<PageRecord> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, params.tenantId, async (tx) => {
        const tenantRows = await tx
          .select({ maxPagesPerSite: tenants.maxPagesPerSite })
          .from(tenants)
          .where(eq(tenants.id, params.tenantId))
          .limit(1);
        const maxPages = tenantRows[0]?.maxPagesPerSite ?? 50;

        const pageCountRows = await tx
          .select({ total: count() })
          .from(pages)
          .where(
            withTenantFilter(
              pages,
              params.tenantId,
              and(eq(pages.siteId, params.siteId), isNull(pages.deletedAt)),
            ),
          );
        if ((pageCountRows[0]?.total ?? 0) >= maxPages) {
          throw new Error('TENANT_PAGE_LIMIT_REACHED');
        }

        const inserted = await tx
          .insert(pages)
          .values({
            tenantId: params.tenantId,
            siteId: params.siteId,
            slug: params.slug,
            title: params.title,
            seoTitle: params.seoTitle,
            seoDescription: params.seoDescription,
            seoImageUrl: params.seoImageUrl,
            canonicalUrl: params.canonicalUrl,
            status: 'draft',
            sortOrder: params.sortOrder,
            blocks: params.blocks,
            publishedBlocks: [],
          })
          .returning();

        const created = inserted[0];
        if (!created) {
          throw new Error('Failed to create page');
        }

        await tx.insert(auditLogs).values({
          tenantId: params.tenantId,
          userId: params.actorUserId,
          action: 'page.created',
          entity: 'page',
          entityId: created.id,
          metadata: { siteId: params.siteId, slug: created.slug },
        });

        return created;
      }),
    );
  }

  async update(
    tenantId: string,
    pageId: string,
    actorUserId: string,
    patch: {
      slug?: string;
      title?: string;
      seoTitle?: string | null;
      seoDescription?: string | null;
      seoImageUrl?: string | null;
      canonicalUrl?: string | null;
      sortOrder?: number;
      blocks?: PageBlock[];
    },
  ): Promise<PageRecord | null> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const updated = await tx
          .update(pages)
          .set({
            ...patch,
            updatedAt: new Date(),
          })
          .where(withTenantFilter(pages, tenantId, and(eq(pages.id, pageId), isNull(pages.deletedAt))))
          .returning();

        const page = updated[0] ?? null;
        if (!page) {
          return null;
        }

        await tx.insert(auditLogs).values({
          tenantId,
          userId: actorUserId,
          action: 'page.updated',
          entity: 'page',
          entityId: page.id,
          metadata: { updatedFields: Object.keys(patch) },
        });

        return page;
      }),
    );
  }

  async softDelete(tenantId: string, pageId: string, actorUserId: string): Promise<boolean> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const now = new Date();
        const updated = await tx
          .update(pages)
          .set({ deletedAt: now, status: 'draft', updatedAt: now })
          .where(withTenantFilter(pages, tenantId, and(eq(pages.id, pageId), isNull(pages.deletedAt))))
          .returning({ id: pages.id });

        if (updated.length === 0) {
          return false;
        }

        await tx.insert(auditLogs).values({
          tenantId,
          userId: actorUserId,
          action: 'page.soft_deleted',
          entity: 'page',
          entityId: pageId,
        });

        return true;
      }),
    );
  }

  async publishPage(
    tenantId: string,
    pageId: string,
    actorUserId: string,
  ): Promise<PageRecord | null> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const existingRows = await tx
          .select()
          .from(pages)
          .where(withTenantFilter(pages, tenantId, and(eq(pages.id, pageId), isNull(pages.deletedAt))))
          .limit(1);

        const existing = existingRows[0];
        if (!existing) {
          return null;
        }

        const now = new Date();
        const updated = await tx
          .update(pages)
          .set({
            status: 'published',
            publishedBlocks: existing.blocks,
            publishedAt: now,
            publishAt: null,
            updatedAt: now,
          })
          .where(withTenantFilter(pages, tenantId, eq(pages.id, pageId)))
          .returning();

        const published = updated[0] ?? null;
        if (!published) {
          return null;
        }

        const existingTranslations = await tx
          .select()
          .from(pageTranslations)
          .where(withTenantFilter(pageTranslations, tenantId, eq(pageTranslations.pageId, pageId)));
        for (const tr of existingTranslations) {
          await tx
            .update(pageTranslations)
            .set({ publishedBlocks: tr.blocks, updatedAt: now })
            .where(withTenantFilter(pageTranslations, tenantId, eq(pageTranslations.id, tr.id)));
        }

        await tx.insert(auditLogs).values({
          tenantId,
          userId: actorUserId,
          action: 'page.published',
          entity: 'page',
          entityId: pageId,
          metadata: { siteId: published.siteId, slug: published.slug },
        });

        return published;
      }),
    );
  }

  async schedulePage(
    tenantId: string,
    pageId: string,
    actorUserId: string,
    publishAt: Date | null,
  ): Promise<PageRecord | null> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const updated = await tx
          .update(pages)
          .set({ publishAt, updatedAt: new Date() })
          .where(withTenantFilter(pages, tenantId, and(eq(pages.id, pageId), isNull(pages.deletedAt))))
          .returning();

        const scheduled = updated[0] ?? null;
        if (!scheduled) {
          return null;
        }

        await tx.insert(auditLogs).values({
          tenantId,
          userId: actorUserId,
          action: publishAt ? 'page.scheduled' : 'page.schedule_cleared',
          entity: 'page',
          entityId: pageId,
          metadata: { publishAt: publishAt ? publishAt.toISOString() : null },
        });

        return scheduled;
      }),
    );
  }

  async publishDuePages(now: Date): Promise<number> {
    return withDbRetry(async () => {
      const duePages = await this.db
        .select()
        .from(pages)
        .where(and(isNotNull(pages.publishAt), lte(pages.publishAt, now), isNull(pages.deletedAt)));

      let countPublished = 0;
      for (const page of duePages) {
        await withTenantTransaction(this.db, page.tenantId, async (tx) => {
          await tx
            .update(pages)
            .set({
              status: 'published',
              publishedBlocks: page.blocks,
              publishedAt: now,
              publishAt: null,
              updatedAt: now,
            })
            .where(withTenantFilter(pages, page.tenantId, eq(pages.id, page.id)));

          await tx.insert(auditLogs).values({
            tenantId: page.tenantId,
            userId: null,
            action: 'page.scheduled_published',
            entity: 'page',
            entityId: page.id,
            metadata: { siteId: page.siteId, slug: page.slug },
          });
        });
        countPublished += 1;
      }

      return countPublished;
    });
  }

  async listTranslations(tenantId: string, pageId: string): Promise<PageTranslationRecord[]> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) =>
        tx
          .select()
          .from(pageTranslations)
          .where(withTenantFilter(pageTranslations, tenantId, eq(pageTranslations.pageId, pageId)))
          .orderBy(asc(pageTranslations.locale)),
      ),
    );
  }

  async upsertTranslation(params: {
    tenantId: string;
    siteId: string;
    pageId: string;
    actorUserId: string;
    locale: string;
    title: string;
    seoTitle: string | null;
    seoDescription: string | null;
    blocks: PageBlock[];
    publish?: boolean;
  }): Promise<PageTranslationRecord> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, params.tenantId, async (tx) => {
        const existing = await tx
          .select()
          .from(pageTranslations)
          .where(
            withTenantFilter(
              pageTranslations,
              params.tenantId,
              and(eq(pageTranslations.pageId, params.pageId), eq(pageTranslations.locale, params.locale)),
            ),
          )
          .limit(1);

        const now = new Date();
        let record: PageTranslationRecord | undefined;
        if (existing[0]) {
          const updated = await tx
            .update(pageTranslations)
            .set({
              title: params.title,
              seoTitle: params.seoTitle,
              seoDescription: params.seoDescription,
              blocks: params.blocks,
              ...(params.publish ? { publishedBlocks: params.blocks } : {}),
              updatedAt: now,
            })
            .where(withTenantFilter(pageTranslations, params.tenantId, eq(pageTranslations.id, existing[0].id)))
            .returning();
          record = updated[0];
        } else {
          const inserted = await tx
            .insert(pageTranslations)
            .values({
              tenantId: params.tenantId,
              siteId: params.siteId,
              pageId: params.pageId,
              locale: params.locale,
              title: params.title,
              seoTitle: params.seoTitle,
              seoDescription: params.seoDescription,
              blocks: params.blocks,
              publishedBlocks: params.publish ? params.blocks : [],
            })
            .returning();
          record = inserted[0];
        }

        if (!record) {
          throw new Error('Failed to save page translation');
        }

        await tx.insert(auditLogs).values({
          tenantId: params.tenantId,
          userId: params.actorUserId,
          action: 'page.translation_upserted',
          entity: 'page_translation',
          entityId: record.id,
          metadata: { pageId: params.pageId, locale: params.locale, published: Boolean(params.publish) },
        });

        return record;
      }),
    );
  }

  async deleteTranslation(
    tenantId: string,
    pageId: string,
    locale: string,
    actorUserId: string,
  ): Promise<boolean> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const deleted = await tx
          .delete(pageTranslations)
          .where(
            withTenantFilter(
              pageTranslations,
              tenantId,
              and(eq(pageTranslations.pageId, pageId), eq(pageTranslations.locale, locale)),
            ),
          )
          .returning({ id: pageTranslations.id });
        const removed = deleted[0];
        if (!removed) return false;

        await tx.insert(auditLogs).values({
          tenantId,
          userId: actorUserId,
          action: 'page.translation_deleted',
          entity: 'page_translation',
          entityId: removed.id,
          metadata: { pageId, locale },
        });
        return true;
      }),
    );
  }
}

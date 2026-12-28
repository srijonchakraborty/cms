import { and, desc, eq, inArray, isNotNull, isNull, lt } from 'drizzle-orm';
import { withDbRetry, type Database } from '../../db/client.js';
import { auditLogs, pageRevisions, pages, sites, tenants } from '../../db/schema.js';
import { withTenantFilter, withTenantTransaction } from '../../db/tenant-scope.js';
import type { PageBlock } from '../../db/types.js';

export const MAX_REVISIONS_PER_PAGE = 20;

export interface PageRevisionRecord {
  id: string;
  tenantId: string;
  pageId: string;
  blocks: PageBlock[];
  createdBy: string | null;
  createdAt: Date;
}

export interface TrashSiteSummary {
  id: string;
  slug: string;
  title: string;
  deletedAt: Date;
}

export interface TrashPageSummary {
  id: string;
  siteId: string;
  slug: string;
  title: string;
  deletedAt: Date;
}

export interface AuditLogRecord {
  id: string;
  tenantId: string;
  userId: string | null;
  action: string;
  entity: string;
  entityId: string | null;
  metadata: Record<string, unknown>;
  createdAt: Date;
}

export interface GovernanceRepository {
  recordPageRevision(params: {
    tenantId: string;
    pageId: string;
    blocks: PageBlock[];
    createdBy: string;
  }): Promise<PageRevisionRecord>;
  listPageRevisions(tenantId: string, pageId: string): Promise<PageRevisionRecord[] | null>;
  restorePageRevision(params: {
    tenantId: string;
    pageId: string;
    revisionId: string;
    actorUserId: string;
  }): Promise<{ pageId: string; blocks: PageBlock[] } | null>;
  listTrash(tenantId: string): Promise<{ sites: TrashSiteSummary[]; pages: TrashPageSummary[] }>;
  restoreSite(tenantId: string, siteId: string, actorUserId: string): Promise<boolean>;
  restorePage(tenantId: string, pageId: string, actorUserId: string): Promise<boolean>;
  purgeExpiredTrash(cutoffDate: Date): Promise<{ deletedSites: number; deletedPages: number }>;
  listAuditLogs(
    tenantId: string,
    filters: { entity?: string; action?: string; limit: number; offset: number },
  ): Promise<{ items: AuditLogRecord[]; total: number }>;
}

export class DrizzleGovernanceRepository implements GovernanceRepository {
  constructor(private readonly db: Database) {}

  async recordPageRevision(params: {
    tenantId: string;
    pageId: string;
    blocks: PageBlock[];
    createdBy: string;
  }): Promise<PageRevisionRecord> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, params.tenantId, async (tx) => {
        const inserted = await tx
          .insert(pageRevisions)
          .values({
            tenantId: params.tenantId,
            pageId: params.pageId,
            blocks: params.blocks,
            createdBy: params.createdBy,
          })
          .returning();

        const created = inserted[0];
        if (!created) {
          throw new Error('Failed to create page revision');
        }

        const allIds = await tx
          .select({ id: pageRevisions.id })
          .from(pageRevisions)
          .where(withTenantFilter(pageRevisions, params.tenantId, eq(pageRevisions.pageId, params.pageId)))
          .orderBy(desc(pageRevisions.createdAt));

        if (allIds.length > MAX_REVISIONS_PER_PAGE) {
          const idsToDelete = allIds.slice(MAX_REVISIONS_PER_PAGE).map((r) => r.id);
          await tx
            .delete(pageRevisions)
            .where(withTenantFilter(pageRevisions, params.tenantId, inArray(pageRevisions.id, idsToDelete)));
        }

        return created;
      }),
    );
  }

  async listPageRevisions(tenantId: string, pageId: string): Promise<PageRevisionRecord[] | null> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const pageRows = await tx
          .select({ id: pages.id })
          .from(pages)
          .where(withTenantFilter(pages, tenantId, and(eq(pages.id, pageId), isNull(pages.deletedAt))))
          .limit(1);
        if (pageRows.length === 0) {
          return null;
        }

        return tx
          .select()
          .from(pageRevisions)
          .where(withTenantFilter(pageRevisions, tenantId, eq(pageRevisions.pageId, pageId)))
          .orderBy(desc(pageRevisions.createdAt))
          .limit(MAX_REVISIONS_PER_PAGE);
      }),
    );
  }

  async restorePageRevision(params: {
    tenantId: string;
    pageId: string;
    revisionId: string;
    actorUserId: string;
  }): Promise<{ pageId: string; blocks: PageBlock[] } | null> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, params.tenantId, async (tx) => {
        const revRows = await tx
          .select()
          .from(pageRevisions)
          .where(
            withTenantFilter(
              pageRevisions,
              params.tenantId,
              and(eq(pageRevisions.id, params.revisionId), eq(pageRevisions.pageId, params.pageId)),
            ),
          )
          .limit(1);

        const revision = revRows[0];
        if (!revision) {
          return null;
        }

        const updated = await tx
          .update(pages)
          .set({ blocks: revision.blocks, updatedAt: new Date() })
          .where(
            withTenantFilter(
              pages,
              params.tenantId,
              and(eq(pages.id, params.pageId), isNull(pages.deletedAt)),
            ),
          )
          .returning({ id: pages.id, blocks: pages.blocks });

        const page = updated[0];
        if (!page) {
          return null;
        }

        await tx.insert(auditLogs).values({
          tenantId: params.tenantId,
          userId: params.actorUserId,
          action: 'page.revision_restored',
          entity: 'page',
          entityId: params.pageId,
          metadata: { revisionId: params.revisionId },
        });

        return { pageId: page.id, blocks: page.blocks };
      }),
    );
  }

  async listTrash(
    tenantId: string,
  ): Promise<{ sites: TrashSiteSummary[]; pages: TrashPageSummary[] }> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const [deletedSites, deletedPages] = await Promise.all([
          tx
            .select({ id: sites.id, slug: sites.slug, title: sites.title, deletedAt: sites.deletedAt })
            .from(sites)
            .where(withTenantFilter(sites, tenantId, isNotNull(sites.deletedAt)))
            .orderBy(desc(sites.deletedAt)),
          tx
            .select({
              id: pages.id,
              siteId: pages.siteId,
              slug: pages.slug,
              title: pages.title,
              deletedAt: pages.deletedAt,
            })
            .from(pages)
            .where(withTenantFilter(pages, tenantId, isNotNull(pages.deletedAt)))
            .orderBy(desc(pages.deletedAt)),
        ]);

        return {
          sites: deletedSites.filter((s): s is TrashSiteSummary => s.deletedAt !== null),
          pages: deletedPages.filter((p): p is TrashPageSummary => p.deletedAt !== null),
        };
      }),
    );
  }

  async restoreSite(tenantId: string, siteId: string, actorUserId: string): Promise<boolean> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const tenantRows = await tx
          .select({ maxSites: tenants.maxSites })
          .from(tenants)
          .where(eq(tenants.id, tenantId))
          .limit(1);
        const maxSites = tenantRows[0]?.maxSites ?? 3;

        const activeSites = await tx
          .select({ id: sites.id })
          .from(sites)
          .where(withTenantFilter(sites, tenantId, isNull(sites.deletedAt)));
        if (activeSites.length >= maxSites) {
          throw new Error('TENANT_SITE_LIMIT_REACHED');
        }

        const updated = await tx
          .update(sites)
          .set({ deletedAt: null, updatedAt: new Date() })
          .where(withTenantFilter(sites, tenantId, and(eq(sites.id, siteId), isNotNull(sites.deletedAt))))
          .returning({ id: sites.id });

        if (updated.length === 0) {
          return false;
        }

        await tx.insert(auditLogs).values({
          tenantId,
          userId: actorUserId,
          action: 'site.restored',
          entity: 'site',
          entityId: siteId,
        });

        return true;
      }),
    );
  }

  async restorePage(tenantId: string, pageId: string, actorUserId: string): Promise<boolean> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const target = await tx
          .select({ id: pages.id, siteId: pages.siteId })
          .from(pages)
          .where(withTenantFilter(pages, tenantId, and(eq(pages.id, pageId), isNotNull(pages.deletedAt))))
          .limit(1);

        const pageRow = target[0];
        if (!pageRow) {
          return false;
        }

        const parentSite = await tx
          .select({ id: sites.id })
          .from(sites)
          .where(
            withTenantFilter(
              sites,
              tenantId,
              and(eq(sites.id, pageRow.siteId), isNull(sites.deletedAt)),
            ),
          )
          .limit(1);
        if (parentSite.length === 0) {
          throw new Error('PARENT_SITE_DELETED');
        }

        const updated = await tx
          .update(pages)
          .set({ deletedAt: null, updatedAt: new Date() })
          .where(withTenantFilter(pages, tenantId, eq(pages.id, pageId)))
          .returning({ id: pages.id });

        if (updated.length === 0) {
          return false;
        }

        await tx.insert(auditLogs).values({
          tenantId,
          userId: actorUserId,
          action: 'page.restored',
          entity: 'page',
          entityId: pageId,
        });

        return true;
      }),
    );
  }

  async purgeExpiredTrash(
    cutoffDate: Date,
  ): Promise<{ deletedSites: number; deletedPages: number }> {
    return withDbRetry(async () => {
      const purgedPages = await this.db
        .delete(pages)
        .where(and(isNotNull(pages.deletedAt), lt(pages.deletedAt, cutoffDate)))
        .returning({ id: pages.id });

      const purgedSites = await this.db
        .delete(sites)
        .where(and(isNotNull(sites.deletedAt), lt(sites.deletedAt, cutoffDate)))
        .returning({ id: sites.id });

      return {
        deletedSites: purgedSites.length,
        deletedPages: purgedPages.length,
      };
    });
  }

  async listAuditLogs(
    tenantId: string,
    filters: { entity?: string; action?: string; limit: number; offset: number },
  ): Promise<{ items: AuditLogRecord[]; total: number }> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const extraConditions = [];
        if (filters.entity) {
          extraConditions.push(eq(auditLogs.entity, filters.entity));
        }
        if (filters.action) {
          extraConditions.push(eq(auditLogs.action, filters.action));
        }
        const combinedExtra =
          extraConditions.length === 2
            ? and(extraConditions[0], extraConditions[1])
            : extraConditions[0];

        const whereClause = withTenantFilter(auditLogs, tenantId, combinedExtra);

        const [items, allMatching] = await Promise.all([
          tx
            .select()
            .from(auditLogs)
            .where(whereClause)
            .orderBy(desc(auditLogs.createdAt))
            .limit(filters.limit)
            .offset(filters.offset),
          tx.select({ id: auditLogs.id }).from(auditLogs).where(whereClause),
        ]);

        return { items, total: allMatching.length };
      }),
    );
  }
}

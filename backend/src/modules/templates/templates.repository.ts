import { asc, count, eq, isNull } from 'drizzle-orm';
import { withDbRetry, type Database } from '../../db/client.js';
import { auditLogs, pages, siteTemplates, sites, tenants } from '../../db/schema.js';
import { withTenantFilter, withTenantTransaction } from '../../db/tenant-scope.js';
import type { SiteSettings, SiteTheme, TemplatePageDefinition } from '../../db/types.js';
import type { SiteRecord } from '../sites/sites.repository.js';

export interface SiteTemplateRecord {
  id: string;
  name: string;
  description: string;
  pages: TemplatePageDefinition[];
  createdAt: Date;
}

export interface TemplatesRepository {
  listTemplates(): Promise<SiteTemplateRecord[]>;
  findTemplateById(id: string): Promise<SiteTemplateRecord | null>;
  findSiteBySlug(slug: string): Promise<{ id: string } | null>;
  createSiteFromTemplate(params: {
    tenantId: string;
    actorUserId: string;
    template: SiteTemplateRecord;
    title: string;
    slug: string;
    theme: SiteTheme;
    settings: SiteSettings;
  }): Promise<{ site: SiteRecord; createdPagesCount: number }>;
}

export class DrizzleTemplatesRepository implements TemplatesRepository {
  constructor(private readonly db: Database) {}

  async listTemplates(): Promise<SiteTemplateRecord[]> {
    return withDbRetry(() => this.db.select().from(siteTemplates).orderBy(asc(siteTemplates.name)));
  }

  async findTemplateById(id: string): Promise<SiteTemplateRecord | null> {
    return withDbRetry(async () => {
      const rows = await this.db
        .select()
        .from(siteTemplates)
        .where(eq(siteTemplates.id, id))
        .limit(1);
      return rows[0] ?? null;
    });
  }

  async findSiteBySlug(slug: string): Promise<{ id: string } | null> {
    return withDbRetry(async () => {
      const rows = await this.db
        .select({ id: sites.id })
        .from(sites)
        .where(eq(sites.slug, slug))
        .limit(1);
      return rows[0] ?? null;
    });
  }

  async createSiteFromTemplate(params: {
    tenantId: string;
    actorUserId: string;
    template: SiteTemplateRecord;
    title: string;
    slug: string;
    theme: SiteTheme;
    settings: SiteSettings;
  }): Promise<{ site: SiteRecord; createdPagesCount: number }> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, params.tenantId, async (tx) => {
        const tenantRows = await tx
          .select({ maxSites: tenants.maxSites })
          .from(tenants)
          .where(eq(tenants.id, params.tenantId))
          .limit(1);
        const maxSites = tenantRows[0]?.maxSites ?? 3;

        const siteCountRows = await tx
          .select({ total: count() })
          .from(sites)
          .where(withTenantFilter(sites, params.tenantId, isNull(sites.deletedAt)));
        if ((siteCountRows[0]?.total ?? 0) >= maxSites) {
          throw new Error('TENANT_SITE_LIMIT_REACHED');
        }

        const insertedSites = await tx
          .insert(sites)
          .values({
            tenantId: params.tenantId,
            title: params.title,
            slug: params.slug,
            theme: params.theme,
            settings: params.settings,
          })
          .returning();

        const site = insertedSites[0];
        if (!site) {
          throw new Error('Failed to create site from template');
        }

        let createdPagesCount = 0;
        for (const tplPage of params.template.pages) {
          await tx.insert(pages).values({
            tenantId: params.tenantId,
            siteId: site.id,
            slug: tplPage.slug,
            title: tplPage.title,
            sortOrder: tplPage.sortOrder,
            status: 'draft',
            blocks: tplPage.blocks,
            publishedBlocks: [],
          });
          createdPagesCount += 1;
        }

        await tx.insert(auditLogs).values({
          tenantId: params.tenantId,
          userId: params.actorUserId,
          action: 'site.created_from_template',
          entity: 'site',
          entityId: site.id,
          metadata: { templateId: params.template.id, slug: site.slug, createdPagesCount },
        });

        return { site, createdPagesCount };
      }),
    );
  }
}

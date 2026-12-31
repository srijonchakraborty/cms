import { asc, count, eq, isNull } from 'drizzle-orm';
import { withDbRetry, type Database } from '../../db/client.js';
import { auditLogs, categories, pages, siteTemplates, sites, tenants } from '../../db/schema.js';
import { withTenantFilter, withTenantTransaction } from '../../db/tenant-scope.js';
import type { SiteSettings, SiteTheme, TemplatePageDefinition } from '../../db/types.js';
import type { SiteRecord } from '../sites/sites.repository.js';

function toCategorySlug(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

function extractTemplateCategories(templatePages: TemplatePageDefinition[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  const add = (raw: unknown): void => {
    if (typeof raw !== 'string') return;
    const trimmed = raw.trim();
    if (!trimmed || seen.has(trimmed.toLowerCase())) return;
    seen.add(trimmed.toLowerCase());
    result.push(trimmed);
  };

  for (const page of templatePages) {
    for (const block of page.blocks) {
      if (block.type !== 'gallery') continue;
      const cats = block.props['categories'];
      if (Array.isArray(cats)) {
        for (const c of cats) add(c);
      }
      const imgs = block.props['images'];
      if (Array.isArray(imgs)) {
        for (const img of imgs) {
          if (img && typeof img === 'object') {
            add((img as Record<string, unknown>)['category']);
          }
        }
      }
    }
  }
  return result;
}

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

        const normalizedSettings: SiteSettings = {
          defaultLocale: 'en',
          showLanguageSwitcher: true,
          supportedLocales: [{ code: 'en', name: 'English', nativeName: 'English', dir: 'ltr' }],
          ...params.settings,
        };

        const insertedSites = await tx
          .insert(sites)
          .values({
            tenantId: params.tenantId,
            title: params.title,
            slug: params.slug,
            theme: params.theme,
            settings: normalizedSettings,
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

        const templateCategoryNames = extractTemplateCategories(params.template.pages);
        const usedSlugs = new Set<string>();
        let sortOrder = 0;
        for (const categoryName of templateCategoryNames) {
          const slug = toCategorySlug(categoryName);
          if (!slug || usedSlugs.has(slug)) continue;
          usedSlugs.add(slug);
          await tx.insert(categories).values({
            tenantId: params.tenantId,
            siteId: site.id,
            name: categoryName,
            slug,
            description: `${categoryName} collection`,
            sortOrder: sortOrder++,
          });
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

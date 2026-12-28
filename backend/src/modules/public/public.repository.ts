import { and, asc, eq, isNull } from 'drizzle-orm';
import { withDbRetry, type Database } from '../../db/client.js';
import { menus, pages, sites } from '../../db/schema.js';
import { withTenantFilter, withTenantTransaction } from '../../db/tenant-scope.js';
import type { MenuItem, PageBlock, SiteSettings, SiteTheme } from '../../db/types.js';

export interface PublicSiteData {
  slug: string;
  title: string;
  theme: SiteTheme;
  settings: SiteSettings;
  pages: Array<{
    slug: string;
    title: string;
    sortOrder: number;
    updatedAt?: Date;
  }>;
  menus: Array<{
    name: string;
    items: MenuItem[];
  }>;
}

export interface PublicPageData {
  site: {
    slug: string;
    title: string;
    theme: SiteTheme;
    settings: SiteSettings;
  };
  page: {
    slug: string;
    title: string;
    seoTitle: string | null;
    seoDescription: string | null;
    seoImageUrl: string | null;
    canonicalUrl: string | null;
    publishedAt: Date | null;
    blocks: PageBlock[];
  };
  menus: Array<{
    name: string;
    items: MenuItem[];
  }>;
}

export interface PublicRepository {
  findPublishedSiteBySlug(slug: string): Promise<PublicSiteData | null>;
  findPublishedPage(siteSlug: string, pageSlug: string): Promise<PublicPageData | null>;
  findDraftPreviewPage(tenantId: string, pageId: string): Promise<PublicPageData | null>;
}

export class DrizzlePublicRepository implements PublicRepository {
  constructor(private readonly db: Database) {}

  async findPublishedSiteBySlug(slug: string): Promise<PublicSiteData | null> {
    return withDbRetry(async () => {
      const siteRows = await this.db
        .select({
          id: sites.id,
          slug: sites.slug,
          title: sites.title,
          theme: sites.theme,
          settings: sites.settings,
        })
        .from(sites)
        .where(and(eq(sites.slug, slug), eq(sites.isPublished, true), isNull(sites.deletedAt)))
        .limit(1);

      const site = siteRows[0];
      if (!site) {
        return null;
      }

      const [publishedPages, siteMenus] = await Promise.all([
        this.db
          .select({
            slug: pages.slug,
            title: pages.title,
            sortOrder: pages.sortOrder,
            updatedAt: pages.updatedAt,
          })
          .from(pages)
          .where(
            and(
              eq(pages.siteId, site.id),
              eq(pages.status, 'published'),
              isNull(pages.deletedAt),
            ),
          )
          .orderBy(asc(pages.sortOrder), asc(pages.createdAt)),
        this.db
          .select({
            name: menus.name,
            items: menus.items,
          })
          .from(menus)
          .where(eq(menus.siteId, site.id))
          .orderBy(asc(menus.createdAt)),
      ]);

      return {
        slug: site.slug,
        title: site.title,
        theme: site.theme,
        settings: site.settings,
        pages: publishedPages,
        menus: siteMenus,
      };
    });
  }

  async findPublishedPage(siteSlug: string, pageSlug: string): Promise<PublicPageData | null> {
    return withDbRetry(async () => {
      const siteRows = await this.db
        .select({
          id: sites.id,
          slug: sites.slug,
          title: sites.title,
          theme: sites.theme,
          settings: sites.settings,
        })
        .from(sites)
        .where(and(eq(sites.slug, siteSlug), eq(sites.isPublished, true), isNull(sites.deletedAt)))
        .limit(1);

      const site = siteRows[0];
      if (!site) {
        return null;
      }

      const [pageRows, siteMenus] = await Promise.all([
        this.db
          .select({
            slug: pages.slug,
            title: pages.title,
            seoTitle: pages.seoTitle,
            seoDescription: pages.seoDescription,
            seoImageUrl: pages.seoImageUrl,
            canonicalUrl: pages.canonicalUrl,
            publishedAt: pages.publishedAt,
            blocks: pages.publishedBlocks,
          })
          .from(pages)
          .where(
            and(
              eq(pages.siteId, site.id),
              eq(pages.slug, pageSlug),
              eq(pages.status, 'published'),
              isNull(pages.deletedAt),
            ),
          )
          .limit(1),
        this.db
          .select({
            name: menus.name,
            items: menus.items,
          })
          .from(menus)
          .where(eq(menus.siteId, site.id))
          .orderBy(asc(menus.createdAt)),
      ]);

      const page = pageRows[0];
      if (!page) {
        return null;
      }

      return {
        site: {
          slug: site.slug,
          title: site.title,
          theme: site.theme,
          settings: site.settings,
        },
        page,
        menus: siteMenus,
      };
    });
  }

  async findDraftPreviewPage(tenantId: string, pageId: string): Promise<PublicPageData | null> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const pageRows = await tx
          .select({
            siteId: pages.siteId,
            slug: pages.slug,
            title: pages.title,
            seoTitle: pages.seoTitle,
            seoDescription: pages.seoDescription,
            seoImageUrl: pages.seoImageUrl,
            canonicalUrl: pages.canonicalUrl,
            publishedAt: pages.publishedAt,
            blocks: pages.blocks,
          })
          .from(pages)
          .where(withTenantFilter(pages, tenantId, and(eq(pages.id, pageId), isNull(pages.deletedAt))))
          .limit(1);

        const page = pageRows[0];
        if (!page) {
          return null;
        }

        const [siteRows, siteMenus] = await Promise.all([
          tx
            .select({
              slug: sites.slug,
              title: sites.title,
              theme: sites.theme,
              settings: sites.settings,
            })
            .from(sites)
            .where(
              withTenantFilter(
                sites,
                tenantId,
                and(eq(sites.id, page.siteId), isNull(sites.deletedAt)),
              ),
            )
            .limit(1),
          tx
            .select({
              name: menus.name,
              items: menus.items,
            })
            .from(menus)
            .where(withTenantFilter(menus, tenantId, eq(menus.siteId, page.siteId)))
            .orderBy(asc(menus.createdAt)),
        ]);

        const site = siteRows[0];
        if (!site) {
          return null;
        }

        return {
          site,
          page: {
            slug: page.slug,
            title: page.title,
            seoTitle: page.seoTitle,
            seoDescription: page.seoDescription,
            seoImageUrl: page.seoImageUrl,
            canonicalUrl: page.canonicalUrl,
            publishedAt: page.publishedAt,
            blocks: page.blocks,
          },
          menus: siteMenus,
        };
      }),
    );
  }
}

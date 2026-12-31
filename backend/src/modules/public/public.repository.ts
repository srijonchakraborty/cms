import { and, asc, eq, isNull } from 'drizzle-orm';
import { withDbRetry, type Database } from '../../db/client.js';
import {
  categories,
  localizationEntries,
  menus,
  pages,
  pageTranslations,
  sites,
} from '../../db/schema.js';
import { withTenantFilter, withTenantTransaction } from '../../db/tenant-scope.js';
import type {
  CategoryTranslation,
  MenuItem,
  PageBlock,
  SiteLocaleDefinition,
  SiteSettings,
  SiteTheme,
} from '../../db/types.js';

export interface PublicCategoryItem {
  name: string;
  slug: string;
  description: string;
  sortOrder: number;
}

export interface PublicSiteData {
  slug: string;
  title: string;
  theme: SiteTheme;
  settings: SiteSettings;
  locale?: string;
  defaultLocale?: string;
  supportedLocales?: SiteLocaleDefinition[];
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
  categories?: PublicCategoryItem[];
  localization?: Record<string, string>;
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
  categories?: PublicCategoryItem[];
  localization?: Record<string, string>;
  locale?: string;
  defaultLocale?: string;
  supportedLocales?: SiteLocaleDefinition[];
}

export interface PublicRepository {
  findPublishedSiteBySlug(slug: string, lang?: string): Promise<PublicSiteData | null>;
  findPublishedPage(siteSlug: string, pageSlug: string, lang?: string): Promise<PublicPageData | null>;
  findDraftPreviewPage(tenantId: string, pageId: string, lang?: string): Promise<PublicPageData | null>;
  findPublishedSiteLocalization?(
    slug: string,
    lang?: string,
  ): Promise<{
    locale: string;
    defaultLocale: string;
    supportedLocales: SiteLocaleDefinition[];
    messages: Record<string, string>;
  } | null>;
}

const DEFAULT_LOCALE_FALLBACK: SiteLocaleDefinition = {
  code: 'en',
  name: 'English',
  nativeName: 'English',
  dir: 'ltr',
};

function resolveLocaleContext(settings: SiteSettings, requestedLang?: string) {
  const defaultLocale = (settings.defaultLocale ?? 'en').trim().toLowerCase();
  const configured = settings.supportedLocales ?? [];
  const supportedLocales =
    configured.length > 0 ? configured : [{ ...DEFAULT_LOCALE_FALLBACK, code: defaultLocale }];

  const reqClean = requestedLang?.trim().toLowerCase();
  const matched = reqClean
    ? supportedLocales.find((l) => l.code.toLowerCase() === reqClean)?.code
    : undefined;
  const activeLocale = matched ?? defaultLocale;

  return { activeLocale, defaultLocale, supportedLocales };
}

function applyLocalizedSiteOverlay(
  title: string,
  settings: SiteSettings,
  activeLocale: string,
): { title: string; settings: SiteSettings } {
  const localizedMap = settings.localizedSettings
    ? new Map(Object.entries(settings.localizedSettings))
    : null;
  const overlay = localizedMap?.get(activeLocale);
  if (!overlay) {
    return { title, settings };
  }
  return {
    title: overlay.title?.trim() || title,
    settings: {
      ...settings,
      ...(overlay.footerText?.trim() ? { footerText: overlay.footerText.trim() } : {}),
      ...(overlay.defaultSeoTitle?.trim()
        ? { defaultSeoTitle: overlay.defaultSeoTitle.trim() }
        : {}),
      ...(overlay.defaultSeoDescription?.trim()
        ? { defaultSeoDescription: overlay.defaultSeoDescription.trim() }
        : {}),
    },
  };
}

function localizeMenuItems(items: MenuItem[], activeLocale: string): MenuItem[] {
  return items.map((item) => {
    const labelMap = item.labelTranslations
      ? new Map(Object.entries(item.labelTranslations))
      : null;
    const translated = labelMap?.get(activeLocale)?.trim();
    return {
      ...item,
      label: translated || item.label,
      ...(item.children ? { children: localizeMenuItems(item.children, activeLocale) } : {}),
    };
  });
}

function localizeCategories(
  rows: Array<{
    name: string;
    slug: string;
    description: string;
    translations?: Record<string, CategoryTranslation>;
    sortOrder: number;
  }>,
  activeLocale: string,
): PublicCategoryItem[] {
  return rows.map((cat) => {
    const trMap = cat.translations ? new Map(Object.entries(cat.translations)) : null;
    const tr = trMap?.get(activeLocale);
    return {
      name: tr?.name?.trim() || cat.name,
      slug: cat.slug,
      description: tr?.description?.trim() ?? cat.description,
      sortOrder: cat.sortOrder,
    };
  });
}

function resolveSiteLocalizationMap(
  rows: Array<{ key: string; publishedValues: Record<string, string> }>,
  activeLocale: string,
  defaultLocale: string,
): Record<string, string> {
  const result = new Map<string, string>();
  for (const row of rows) {
    const valMap = new Map(Object.entries(row.publishedValues));
    const localized = valMap.get(activeLocale) ?? valMap.get(defaultLocale);
    if (typeof localized === 'string' && localized.length > 0) {
      result.set(row.key, localized);
    }
  }
  return Object.fromEntries(result);
}

const TOKEN_PATTERN = /\{\{t:([a-zA-Z0-9._-]+)\}\}/g;

function interpolateLocalizationTokens(
  value: unknown,
  msgMap: Map<string, string>,
): unknown {
  if (typeof value === 'string') {
    if (!value.includes('{{t:')) return value;
    return value.replace(TOKEN_PATTERN, (full, key: string) => msgMap.get(key) ?? full);
  }
  if (Array.isArray(value)) {
    return value.map((item) => interpolateLocalizationTokens(item, msgMap));
  }
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).map(([k, v]) => [
      k,
      interpolateLocalizationTokens(v, msgMap),
    ]);
    return Object.fromEntries(entries);
  }
  return value;
}

function applyLocalizationToBlocks(
  blocks: PageBlock[],
  messages: Record<string, string>,
): PageBlock[] {
  const msgMap = new Map(Object.entries(messages));
  if (msgMap.size === 0) return blocks;
  return blocks.map((block) => ({
    ...block,
    props: interpolateLocalizationTokens(block.props, msgMap) as Record<string, unknown>,
  }));
}

export class DrizzlePublicRepository implements PublicRepository {
  constructor(private readonly db: Database) {}

  async findPublishedSiteBySlug(slug: string, lang?: string): Promise<PublicSiteData | null> {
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

      const { activeLocale, defaultLocale, supportedLocales } = resolveLocaleContext(
        site.settings,
        lang,
      );
      const localizedSite = applyLocalizedSiteOverlay(site.title, site.settings, activeLocale);

      const [publishedPages, siteMenus, siteCategories, siteLocalizationRows, siteTranslations] =
        await Promise.all([
        this.db
          .select({
            id: pages.id,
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
        this.db
          .select({
            name: categories.name,
            slug: categories.slug,
            description: categories.description,
            translations: categories.translations,
            sortOrder: categories.sortOrder,
          })
          .from(categories)
          .where(eq(categories.siteId, site.id))
          .orderBy(asc(categories.sortOrder), asc(categories.name)),
        this.db
          .select({
            key: localizationEntries.key,
            publishedValues: localizationEntries.publishedValues,
          })
          .from(localizationEntries)
          .where(
            and(
              eq(localizationEntries.siteId, site.id),
              eq(localizationEntries.scope, 'site'),
              eq(localizationEntries.status, 'published'),
            ),
          ),
        this.db
          .select({ pageId: pageTranslations.pageId, title: pageTranslations.title })
          .from(pageTranslations)
          .where(
            and(
              eq(pageTranslations.siteId, site.id),
              eq(pageTranslations.locale, activeLocale),
            ),
          ),
      ]);

      const titleMap = new Map(siteTranslations.map((t) => [t.pageId, t.title]));
      const localization = resolveSiteLocalizationMap(
        siteLocalizationRows,
        activeLocale,
        defaultLocale,
      );

      return {
        slug: site.slug,
        title: localizedSite.title,
        theme: site.theme,
        settings: localizedSite.settings,
        locale: activeLocale,
        defaultLocale,
        supportedLocales,
        pages: publishedPages.map((p) => ({
          slug: p.slug,
          title: titleMap.get(p.id) ?? p.title,
          sortOrder: p.sortOrder,
          updatedAt: p.updatedAt,
        })),
        menus: siteMenus.map((m) => ({
          name: m.name,
          items: localizeMenuItems(m.items, activeLocale),
        })),
        categories: localizeCategories(siteCategories, activeLocale),
        localization,
      };
    });
  }

  async findPublishedPage(
    siteSlug: string,
    pageSlug: string,
    lang?: string,
  ): Promise<PublicPageData | null> {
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

      const { activeLocale, defaultLocale, supportedLocales } = resolveLocaleContext(
        site.settings,
        lang,
      );
      const localizedSite = applyLocalizedSiteOverlay(site.title, site.settings, activeLocale);

      const [pageRows, siteMenus, siteCategories, siteLocalizationRows] = await Promise.all([
        this.db
          .select({
            id: pages.id,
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
        this.db
          .select({
            name: categories.name,
            slug: categories.slug,
            description: categories.description,
            translations: categories.translations,
            sortOrder: categories.sortOrder,
          })
          .from(categories)
          .where(eq(categories.siteId, site.id))
          .orderBy(asc(categories.sortOrder), asc(categories.name)),
        this.db
          .select({
            key: localizationEntries.key,
            publishedValues: localizationEntries.publishedValues,
          })
          .from(localizationEntries)
          .where(
            and(
              eq(localizationEntries.siteId, site.id),
              eq(localizationEntries.scope, 'site'),
              eq(localizationEntries.status, 'published'),
            ),
          ),
      ]);

      const page = pageRows[0];
      if (!page) {
        return null;
      }

      let resolvedPage = {
        slug: page.slug,
        title: page.title,
        seoTitle: page.seoTitle,
        seoDescription: page.seoDescription,
        seoImageUrl: page.seoImageUrl,
        canonicalUrl: page.canonicalUrl,
        publishedAt: page.publishedAt,
        blocks: page.blocks,
      };

      const trRows = await this.db
        .select()
        .from(pageTranslations)
        .where(
          and(
            eq(pageTranslations.pageId, page.id),
            eq(pageTranslations.locale, activeLocale),
          ),
        )
        .limit(1);
      const tr = trRows[0];
      if (tr) {
        resolvedPage = {
          ...resolvedPage,
          title: tr.title || resolvedPage.title,
          seoTitle: tr.seoTitle ?? resolvedPage.seoTitle,
          seoDescription: tr.seoDescription ?? resolvedPage.seoDescription,
          blocks: tr.publishedBlocks.length > 0 ? tr.publishedBlocks : resolvedPage.blocks,
        };
      }

      const localization = resolveSiteLocalizationMap(
        siteLocalizationRows,
        activeLocale,
        defaultLocale,
      );
      resolvedPage = {
        ...resolvedPage,
        blocks: applyLocalizationToBlocks(resolvedPage.blocks, localization),
      };

      return {
        site: {
          slug: site.slug,
          title: localizedSite.title,
          theme: site.theme,
          settings: localizedSite.settings,
        },
        page: resolvedPage,
        menus: siteMenus.map((m) => ({
          name: m.name,
          items: localizeMenuItems(m.items, activeLocale),
        })),
        categories: localizeCategories(siteCategories, activeLocale),
        localization,
        locale: activeLocale,
        defaultLocale,
        supportedLocales,
      };
    });
  }

  async findDraftPreviewPage(
    tenantId: string,
    pageId: string,
    lang?: string,
  ): Promise<PublicPageData | null> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const pageRows = await tx
          .select({
            id: pages.id,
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

        const [siteRows, siteMenus, siteCategories, siteLocalizationRows] = await Promise.all([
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
          tx
            .select({
              name: categories.name,
              slug: categories.slug,
              description: categories.description,
              translations: categories.translations,
              sortOrder: categories.sortOrder,
            })
            .from(categories)
            .where(withTenantFilter(categories, tenantId, eq(categories.siteId, page.siteId)))
            .orderBy(asc(categories.sortOrder), asc(categories.name)),
          tx
            .select({
              key: localizationEntries.key,
              publishedValues: localizationEntries.values,
            })
            .from(localizationEntries)
            .where(
              withTenantFilter(
                localizationEntries,
                tenantId,
                and(
                  eq(localizationEntries.siteId, page.siteId),
                  eq(localizationEntries.scope, 'site'),
                ),
              ),
            ),
        ]);

        const site = siteRows[0];
        if (!site) {
          return null;
        }

        const { activeLocale, defaultLocale, supportedLocales } = resolveLocaleContext(
          site.settings,
          lang,
        );
        const localizedSite = applyLocalizedSiteOverlay(site.title, site.settings, activeLocale);

        let resolvedPage = {
          slug: page.slug,
          title: page.title,
          seoTitle: page.seoTitle,
          seoDescription: page.seoDescription,
          seoImageUrl: page.seoImageUrl,
          canonicalUrl: page.canonicalUrl,
          publishedAt: page.publishedAt,
          blocks: page.blocks,
        };

        const trRows = await tx
          .select()
          .from(pageTranslations)
          .where(
            withTenantFilter(
              pageTranslations,
              tenantId,
              and(eq(pageTranslations.pageId, page.id), eq(pageTranslations.locale, activeLocale)),
            ),
          )
          .limit(1);
        const tr = trRows[0];
        if (tr) {
          resolvedPage = {
            ...resolvedPage,
            title: tr.title || resolvedPage.title,
            seoTitle: tr.seoTitle ?? resolvedPage.seoTitle,
            seoDescription: tr.seoDescription ?? resolvedPage.seoDescription,
            blocks: tr.blocks.length > 0 ? tr.blocks : resolvedPage.blocks,
          };
        }

        const localization = resolveSiteLocalizationMap(
          siteLocalizationRows,
          activeLocale,
          defaultLocale,
        );
        resolvedPage = {
          ...resolvedPage,
          blocks: applyLocalizationToBlocks(resolvedPage.blocks, localization),
        };

        return {
          site: {
            slug: site.slug,
            title: localizedSite.title,
            theme: site.theme,
            settings: localizedSite.settings,
          },
          page: resolvedPage,
          menus: siteMenus.map((m) => ({
            name: m.name,
            items: localizeMenuItems(m.items, activeLocale),
          })),
          categories: localizeCategories(siteCategories, activeLocale),
          localization,
          locale: activeLocale,
          defaultLocale,
          supportedLocales,
        };
      }),
    );
  }

  async findPublishedSiteLocalization(slug: string, lang?: string) {
    return withDbRetry(async () => {
      const siteRows = await this.db
        .select({
          id: sites.id,
          settings: sites.settings,
        })
        .from(sites)
        .where(and(eq(sites.slug, slug), eq(sites.isPublished, true), isNull(sites.deletedAt)))
        .limit(1);

      const site = siteRows[0];
      if (!site) return null;

      const { activeLocale, defaultLocale, supportedLocales } = resolveLocaleContext(
        site.settings,
        lang,
      );
      const rows = await this.db
        .select({
          key: localizationEntries.key,
          publishedValues: localizationEntries.publishedValues,
        })
        .from(localizationEntries)
        .where(
          and(
            eq(localizationEntries.siteId, site.id),
            eq(localizationEntries.scope, 'site'),
            eq(localizationEntries.status, 'published'),
          ),
        );

      return {
        locale: activeLocale,
        defaultLocale,
        supportedLocales,
        messages: resolveSiteLocalizationMap(rows, activeLocale, defaultLocale),
      };
    });
  }
}

import { and, asc, eq, isNull } from 'drizzle-orm';
import { withDbRetry, type Database } from '../../db/client.js';
import {
  auditLogs,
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
  LocalizedSiteStrings,
  MenuItem,
  PageBlock,
  SiteLocaleDefinition,
} from '../../db/types.js';
import type { ImportSiteLanguagePackInput } from './languages.schema.js';

export interface SiteLanguagePack {
  format: 'cms-language-pack-v1';
  exportedAt: string;
  site: { slug: string; title: string };
  defaultLocale: string;
  showLanguageSwitcher: boolean;
  supportedLocales: SiteLocaleDefinition[];
  localizedSettings: Record<string, LocalizedSiteStrings>;
  menus: Array<{
    name: string;
    items: Array<{ id: string; labelTranslations?: Record<string, string> }>;
  }>;
  categories: Array<{
    slug: string;
    translations: Record<string, CategoryTranslation>;
  }>;
  pages: Array<{
    slug: string;
    title: string;
    translations: Record<
      string,
      {
        title: string;
        seoTitle: string | null;
        seoDescription: string | null;
        blocks: PageBlock[];
      }
    >;
  }>;
  localizationEntries: Array<{
    key: string;
    description: string;
    values: Record<string, string>;
  }>;
}

export interface ImportLanguagePackResult {
  localesCount: number;
  updatedMenusCount: number;
  updatedCategoriesCount: number;
  updatedPagesCount: number;
  importedKeysCount: number;
}

export interface LanguagesRepository {
  siteExistsForTenant(tenantId: string, siteId: string): Promise<boolean>;
  exportLanguagePack(
    tenantId: string,
    siteId: string,
    localeFilter?: string,
  ): Promise<SiteLanguagePack | null>;
  importLanguagePack(
    tenantId: string,
    siteId: string,
    actorUserId: string,
    pack: ImportSiteLanguagePackInput,
  ): Promise<ImportLanguagePackResult | null>;
}

const ENGLISH_LOCALE: SiteLocaleDefinition = {
  code: 'en',
  name: 'English',
  nativeName: 'English',
  dir: 'ltr',
};

function filterMapByLocale<T>(
  record: Record<string, T> | undefined,
  localeFilter?: string,
): Record<string, T> {
  if (!record) return {};
  const map = new Map(Object.entries(record));
  if (!localeFilter) return Object.fromEntries(map);
  const val = map.get(localeFilter);
  return val !== undefined ? Object.fromEntries([[localeFilter, val]]) : {};
}

export class DrizzleLanguagesRepository implements LanguagesRepository {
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

  async exportLanguagePack(
    tenantId: string,
    siteId: string,
    localeFilter?: string,
  ): Promise<SiteLanguagePack | null> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const siteRows = await tx
          .select()
          .from(sites)
          .where(withTenantFilter(sites, tenantId, and(eq(sites.id, siteId), isNull(sites.deletedAt))))
          .limit(1);
        const site = siteRows[0];
        if (!site) return null;

        const [siteMenus, siteCategories, sitePages, sitePageTrs, siteLocEntries] =
          await Promise.all([
            tx
              .select()
              .from(menus)
              .where(withTenantFilter(menus, tenantId, eq(menus.siteId, siteId)))
              .orderBy(asc(menus.createdAt)),
            tx
              .select()
              .from(categories)
              .where(withTenantFilter(categories, tenantId, eq(categories.siteId, siteId)))
              .orderBy(asc(categories.sortOrder), asc(categories.name)),
            tx
              .select()
              .from(pages)
              .where(
                withTenantFilter(
                  pages,
                  tenantId,
                  and(eq(pages.siteId, siteId), isNull(pages.deletedAt)),
                ),
              )
              .orderBy(asc(pages.sortOrder), asc(pages.createdAt)),
            tx
              .select()
              .from(pageTranslations)
              .where(
                withTenantFilter(
                  pageTranslations,
                  tenantId,
                  eq(pageTranslations.siteId, siteId),
                ),
              ),
            tx
              .select()
              .from(localizationEntries)
              .where(
                withTenantFilter(
                  localizationEntries,
                  tenantId,
                  and(
                    eq(localizationEntries.siteId, siteId),
                    eq(localizationEntries.scope, 'site'),
                  ),
                ),
              )
              .orderBy(asc(localizationEntries.key)),
          ]);

        const allLocales =
          site.settings.supportedLocales && site.settings.supportedLocales.length > 0
            ? site.settings.supportedLocales
            : [ENGLISH_LOCALE];
        const exportedLocales = localeFilter
          ? allLocales.filter((l) => l.code === localeFilter)
          : allLocales;

        const trByPageId = new Map<string, Map<string, typeof sitePageTrs[number]>>();
        for (const tr of sitePageTrs) {
          if (localeFilter && tr.locale !== localeFilter) continue;
          let pageMap = trByPageId.get(tr.pageId);
          if (!pageMap) {
            pageMap = new Map();
            trByPageId.set(tr.pageId, pageMap);
          }
          pageMap.set(tr.locale, tr);
        }

        return {
          format: 'cms-language-pack-v1',
          exportedAt: new Date().toISOString(),
          site: { slug: site.slug, title: site.title },
          defaultLocale: site.settings.defaultLocale ?? 'en',
          showLanguageSwitcher: site.settings.showLanguageSwitcher !== false,
          supportedLocales: exportedLocales,
          localizedSettings: filterMapByLocale(site.settings.localizedSettings, localeFilter),
          menus: siteMenus.map((m) => ({
            name: m.name,
            items: m.items.map((item) => ({
              id: item.id,
              labelTranslations: filterMapByLocale(item.labelTranslations, localeFilter),
            })),
          })),
          categories: siteCategories.map((c) => ({
            slug: c.slug,
            translations: filterMapByLocale(c.translations, localeFilter),
          })),
          pages: sitePages.map((p) => {
            const pMap = trByPageId.get(p.id) ?? new Map();
            const trEntries = [...pMap.entries()].map(([loc, tr]) => [
              loc,
              {
                title: tr.title,
                seoTitle: tr.seoTitle,
                seoDescription: tr.seoDescription,
                blocks: tr.blocks,
              },
            ]);
            return {
              slug: p.slug,
              title: p.title,
              translations: Object.fromEntries(trEntries),
            };
          }),
          localizationEntries: siteLocEntries.map((e) => ({
            key: e.key,
            description: e.description,
            values: filterMapByLocale(e.values, localeFilter),
          })),
        };
      }),
    );
  }

  async importLanguagePack(
    tenantId: string,
    siteId: string,
    actorUserId: string,
    pack: ImportSiteLanguagePackInput,
  ): Promise<ImportLanguagePackResult | null> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const siteRows = await tx
          .select()
          .from(sites)
          .where(withTenantFilter(sites, tenantId, and(eq(sites.id, siteId), isNull(sites.deletedAt))))
          .limit(1);
        const site = siteRows[0];
        if (!site) return null;

        const now = new Date();
        const existingLocales = site.settings.supportedLocales ?? [ENGLISH_LOCALE];
        const localeMap = new Map<string, SiteLocaleDefinition>();
        localeMap.set('en', ENGLISH_LOCALE);
        for (const loc of existingLocales) localeMap.set(loc.code, loc);
        for (const loc of pack.supportedLocales ?? []) localeMap.set(loc.code, loc);

        const nextLocalizedSettings = {
          ...(site.settings.localizedSettings ?? {}),
          ...(pack.localizedSettings ?? {}),
        };

        await tx
          .update(sites)
          .set({
            settings: {
              ...site.settings,
              defaultLocale: pack.defaultLocale ?? site.settings.defaultLocale ?? 'en',
              showLanguageSwitcher:
                pack.showLanguageSwitcher ?? site.settings.showLanguageSwitcher ?? true,
              supportedLocales: [...localeMap.values()],
              localizedSettings: nextLocalizedSettings,
            },
            updatedAt: now,
          })
          .where(withTenantFilter(sites, tenantId, eq(sites.id, siteId)));

        let updatedMenusCount = 0;
        if (pack.menus && pack.menus.length > 0) {
          const existingMenus = await tx
            .select()
            .from(menus)
            .where(withTenantFilter(menus, tenantId, eq(menus.siteId, siteId)));
          const menuByName = new Map(existingMenus.map((m) => [m.name, m]));
          for (const incomingMenu of pack.menus) {
            const targetMenu = menuByName.get(incomingMenu.name);
            if (!targetMenu) continue;
            const incomingById = new Map(incomingMenu.items.map((it) => [it.id, it]));
            const mergedItems: MenuItem[] = targetMenu.items.map((item) => {
              const inc = incomingById.get(item.id);
              if (!inc?.labelTranslations) return item;
              return {
                ...item,
                labelTranslations: { ...(item.labelTranslations ?? {}), ...inc.labelTranslations },
              };
            });
            await tx
              .update(menus)
              .set({ items: mergedItems, updatedAt: now })
              .where(withTenantFilter(menus, tenantId, eq(menus.id, targetMenu.id)));
            updatedMenusCount += 1;
          }
        }

        let updatedCategoriesCount = 0;
        if (pack.categories && pack.categories.length > 0) {
          const existingCats = await tx
            .select()
            .from(categories)
            .where(withTenantFilter(categories, tenantId, eq(categories.siteId, siteId)));
          const catBySlug = new Map(existingCats.map((c) => [c.slug, c]));
          for (const incCat of pack.categories) {
            const targetCat = catBySlug.get(incCat.slug);
            if (!targetCat) continue;
            await tx
              .update(categories)
              .set({
                translations: { ...(targetCat.translations ?? {}), ...incCat.translations },
                updatedAt: now,
              })
              .where(withTenantFilter(categories, tenantId, eq(categories.id, targetCat.id)));
            updatedCategoriesCount += 1;
          }
        }

        let updatedPagesCount = 0;
        if (pack.pages && pack.pages.length > 0) {
          const existingPages = await tx
            .select()
            .from(pages)
            .where(
              withTenantFilter(
                pages,
                tenantId,
                and(eq(pages.siteId, siteId), isNull(pages.deletedAt)),
              ),
            );
          const pageBySlug = new Map(existingPages.map((p) => [p.slug, p]));
          for (const incPage of pack.pages) {
            const targetPage = pageBySlug.get(incPage.slug);
            if (!targetPage) continue;
            for (const [locale, trInput] of Object.entries(incPage.translations)) {
              const blocksToSave = trInput.blocks ?? targetPage.blocks;
              const existingTrRows = await tx
                .select()
                .from(pageTranslations)
                .where(
                  withTenantFilter(
                    pageTranslations,
                    tenantId,
                    and(
                      eq(pageTranslations.pageId, targetPage.id),
                      eq(pageTranslations.locale, locale),
                    ),
                  ),
                )
                .limit(1);
              if (existingTrRows[0]) {
                await tx
                  .update(pageTranslations)
                  .set({
                    title: trInput.title,
                    seoTitle: trInput.seoTitle ?? existingTrRows[0].seoTitle,
                    seoDescription: trInput.seoDescription ?? existingTrRows[0].seoDescription,
                    blocks: blocksToSave,
                    ...(pack.publish ? { publishedBlocks: blocksToSave } : {}),
                    updatedAt: now,
                  })
                  .where(
                    withTenantFilter(
                      pageTranslations,
                      tenantId,
                      eq(pageTranslations.id, existingTrRows[0].id),
                    ),
                  );
              } else {
                await tx.insert(pageTranslations).values({
                  tenantId,
                  siteId,
                  pageId: targetPage.id,
                  locale,
                  title: trInput.title,
                  seoTitle: trInput.seoTitle ?? null,
                  seoDescription: trInput.seoDescription ?? null,
                  blocks: blocksToSave,
                  publishedBlocks: pack.publish ? blocksToSave : [],
                });
              }
            }
            updatedPagesCount += 1;
          }
        }

        let importedKeysCount = 0;
        if (pack.localizationEntries && pack.localizationEntries.length > 0) {
          const existingEntries = await tx
            .select()
            .from(localizationEntries)
            .where(
              withTenantFilter(
                localizationEntries,
                tenantId,
                and(
                  eq(localizationEntries.siteId, siteId),
                  eq(localizationEntries.scope, 'site'),
                ),
              ),
            );
          const entryByKey = new Map(existingEntries.map((e) => [e.key, e]));
          for (const incEntry of pack.localizationEntries) {
            const existing = entryByKey.get(incEntry.key);
            if (existing) {
              const merged = { ...existing.values, ...incEntry.values };
              await tx
                .update(localizationEntries)
                .set({
                  description: incEntry.description || existing.description,
                  values: merged,
                  ...(pack.publish
                    ? { publishedValues: merged, status: 'published', publishedAt: now }
                    : {}),
                  updatedAt: now,
                })
                .where(
                  withTenantFilter(
                    localizationEntries,
                    tenantId,
                    eq(localizationEntries.id, existing.id),
                  ),
                );
            } else {
              await tx.insert(localizationEntries).values({
                tenantId,
                siteId,
                scope: 'site',
                key: incEntry.key,
                description: incEntry.description ?? '',
                values: incEntry.values,
                publishedValues: pack.publish ? incEntry.values : {},
                status: pack.publish ? 'published' : 'draft',
                publishedAt: pack.publish ? now : null,
              });
            }
            importedKeysCount += 1;
          }
        }

        await tx.insert(auditLogs).values({
          tenantId,
          userId: actorUserId,
          action: 'site.languages_imported',
          entity: 'site',
          entityId: siteId,
          metadata: {
            localesCount: localeMap.size,
            updatedMenusCount,
            updatedCategoriesCount,
            updatedPagesCount,
            importedKeysCount,
          },
        });

        return {
          localesCount: localeMap.size,
          updatedMenusCount,
          updatedCategoriesCount,
          updatedPagesCount,
          importedKeysCount,
        };
      }),
    );
  }
}

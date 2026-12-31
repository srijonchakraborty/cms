import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import { withDbRetry, type Database } from '../../db/client.js';
import { auditLogs, localizationEntries, sites } from '../../db/schema.js';
import { withTenantFilter, withTenantTransaction } from '../../db/tenant-scope.js';
import type { PageStatus } from '../../db/types.js';
import type { LocalizationScope } from './localization.schema.js';

export interface LocalizationEntryRecord {
  id: string;
  tenantId: string;
  siteId: string | null;
  scope: string;
  key: string;
  description: string;
  values: Record<string, string>;
  publishedValues: Record<string, string>;
  status: PageStatus;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface LocalizationRepository {
  siteExistsForTenant(tenantId: string, siteId: string): Promise<boolean>;
  listEntries(
    tenantId: string,
    filters: { scope?: LocalizationScope; siteId?: string },
  ): Promise<LocalizationEntryRecord[]>;
  upsertEntry(params: {
    tenantId: string;
    siteId: string | null;
    actorUserId: string;
    scope: LocalizationScope;
    key: string;
    description: string;
    values: Record<string, string>;
    publish: boolean;
  }): Promise<LocalizationEntryRecord>;
  importEntries(params: {
    tenantId: string;
    siteId: string | null;
    actorUserId: string;
    scope: LocalizationScope;
    entries: Array<{ key: string; description: string; values: Record<string, string> }>;
    publish: boolean;
    overwriteExisting: boolean;
  }): Promise<{ createdCount: number; updatedCount: number }>;
  publishEntries(
    tenantId: string,
    actorUserId: string,
    filters: { scope?: LocalizationScope; siteId?: string; ids?: string[] },
  ): Promise<number>;
  deleteEntry(tenantId: string, entryId: string, actorUserId: string): Promise<boolean>;
  getPublishedCmsBundles(tenantId: string): Promise<Record<string, Record<string, string>>>;
}

function buildBundleMap(
  rows: Array<{ key: string; publishedValues: Record<string, string> }>,
): Record<string, Record<string, string>> {
  const byLocale = new Map<string, Map<string, string>>();
  for (const row of rows) {
    for (const [locale, val] of Object.entries(row.publishedValues)) {
      if (typeof val !== 'string' || val.length === 0) continue;
      let localeMap = byLocale.get(locale);
      if (!localeMap) {
        localeMap = new Map<string, string>();
        byLocale.set(locale, localeMap);
      }
      localeMap.set(row.key, val);
    }
  }
  return Object.fromEntries(
    [...byLocale.entries()].map(([loc, map]) => [loc, Object.fromEntries(map)]),
  );
}

export class DrizzleLocalizationRepository implements LocalizationRepository {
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

  async listEntries(
    tenantId: string,
    filters: { scope?: LocalizationScope; siteId?: string },
  ): Promise<LocalizationEntryRecord[]> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const conditions = [];
        if (filters.scope) {
          conditions.push(eq(localizationEntries.scope, filters.scope));
        }
        if (filters.siteId) {
          conditions.push(eq(localizationEntries.siteId, filters.siteId));
        } else if (filters.scope === 'cms') {
          conditions.push(isNull(localizationEntries.siteId));
        }
        const predicate = conditions.length > 0 ? and(...conditions) : undefined;
        return tx
          .select()
          .from(localizationEntries)
          .where(withTenantFilter(localizationEntries, tenantId, predicate))
          .orderBy(asc(localizationEntries.scope), asc(localizationEntries.key));
      }),
    );
  }

  async upsertEntry(params: {
    tenantId: string;
    siteId: string | null;
    actorUserId: string;
    scope: LocalizationScope;
    key: string;
    description: string;
    values: Record<string, string>;
    publish: boolean;
  }): Promise<LocalizationEntryRecord> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, params.tenantId, async (tx) => {
        const siteCondition = params.siteId
          ? eq(localizationEntries.siteId, params.siteId)
          : isNull(localizationEntries.siteId);
        const existingRows = await tx
          .select()
          .from(localizationEntries)
          .where(
            withTenantFilter(
              localizationEntries,
              params.tenantId,
              and(
                eq(localizationEntries.scope, params.scope),
                siteCondition,
                eq(localizationEntries.key, params.key),
              ),
            ),
          )
          .limit(1);

        const now = new Date();
        let record: LocalizationEntryRecord | undefined;
        const existing = existingRows[0];

        if (existing) {
          const mergedValues = { ...existing.values, ...params.values };
          const updated = await tx
            .update(localizationEntries)
            .set({
              description: params.description || existing.description,
              values: mergedValues,
              ...(params.publish
                ? { publishedValues: mergedValues, status: 'published', publishedAt: now }
                : {}),
              updatedAt: now,
            })
            .where(
              withTenantFilter(
                localizationEntries,
                params.tenantId,
                eq(localizationEntries.id, existing.id),
              ),
            )
            .returning();
          record = updated[0];
        } else {
          const inserted = await tx
            .insert(localizationEntries)
            .values({
              tenantId: params.tenantId,
              siteId: params.siteId,
              scope: params.scope,
              key: params.key,
              description: params.description,
              values: params.values,
              publishedValues: params.publish ? params.values : {},
              status: params.publish ? 'published' : 'draft',
              publishedAt: params.publish ? now : null,
            })
            .returning();
          record = inserted[0];
        }

        if (!record) {
          throw new Error('Failed to upsert localization entry');
        }

        await tx.insert(auditLogs).values({
          tenantId: params.tenantId,
          userId: params.actorUserId,
          action: params.publish ? 'localization.published' : 'localization.upserted',
          entity: 'localization_entry',
          entityId: record.id,
          metadata: { scope: params.scope, siteId: params.siteId, key: params.key },
        });

        return record;
      }),
    );
  }

  async importEntries(params: {
    tenantId: string;
    siteId: string | null;
    actorUserId: string;
    scope: LocalizationScope;
    entries: Array<{ key: string; description: string; values: Record<string, string> }>;
    publish: boolean;
    overwriteExisting: boolean;
  }): Promise<{ createdCount: number; updatedCount: number }> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, params.tenantId, async (tx) => {
        const siteCondition = params.siteId
          ? eq(localizationEntries.siteId, params.siteId)
          : isNull(localizationEntries.siteId);
        const existingRows = await tx
          .select()
          .from(localizationEntries)
          .where(
            withTenantFilter(
              localizationEntries,
              params.tenantId,
              and(eq(localizationEntries.scope, params.scope), siteCondition),
            ),
          );

        const existingByKey = new Map(existingRows.map((r) => [r.key, r]));
        const now = new Date();
        let createdCount = 0;
        let updatedCount = 0;

        for (const entry of params.entries) {
          const existing = existingByKey.get(entry.key);
          if (!existing) {
            await tx.insert(localizationEntries).values({
              tenantId: params.tenantId,
              siteId: params.siteId,
              scope: params.scope,
              key: entry.key,
              description: entry.description,
              values: entry.values,
              publishedValues: params.publish ? entry.values : {},
              status: params.publish ? 'published' : 'draft',
              publishedAt: params.publish ? now : null,
            });
            createdCount += 1;
          } else {
            const mergedValues = params.overwriteExisting
              ? { ...existing.values, ...entry.values }
              : { ...entry.values, ...existing.values };
            await tx
              .update(localizationEntries)
              .set({
                description: existing.description || entry.description,
                values: mergedValues,
                ...(params.publish
                  ? { publishedValues: mergedValues, status: 'published', publishedAt: now }
                  : {}),
                updatedAt: now,
              })
              .where(
                withTenantFilter(
                  localizationEntries,
                  params.tenantId,
                  eq(localizationEntries.id, existing.id),
                ),
              );
            updatedCount += 1;
          }
        }

        await tx.insert(auditLogs).values({
          tenantId: params.tenantId,
          userId: params.actorUserId,
          action: 'localization.imported',
          entity: 'localization_entry',
          entityId: params.siteId,
          metadata: {
            scope: params.scope,
            createdCount,
            updatedCount,
            published: params.publish,
          },
        });

        return { createdCount, updatedCount };
      }),
    );
  }

  async publishEntries(
    tenantId: string,
    actorUserId: string,
    filters: { scope?: LocalizationScope; siteId?: string; ids?: string[] },
  ): Promise<number> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const conditions = [];
        if (filters.scope) {
          conditions.push(eq(localizationEntries.scope, filters.scope));
        }
        if (filters.siteId) {
          conditions.push(eq(localizationEntries.siteId, filters.siteId));
        } else if (filters.scope === 'cms') {
          conditions.push(isNull(localizationEntries.siteId));
        }
        if (filters.ids && filters.ids.length > 0) {
          conditions.push(inArray(localizationEntries.id, filters.ids));
        }

        const rows = await tx
          .select()
          .from(localizationEntries)
          .where(
            withTenantFilter(
              localizationEntries,
              tenantId,
              conditions.length > 0 ? and(...conditions) : undefined,
            ),
          );

        const now = new Date();
        let publishedCount = 0;
        for (const row of rows) {
          await tx
            .update(localizationEntries)
            .set({
              publishedValues: row.values,
              status: 'published',
              publishedAt: now,
              updatedAt: now,
            })
            .where(
              withTenantFilter(localizationEntries, tenantId, eq(localizationEntries.id, row.id)),
            );
          publishedCount += 1;
        }

        await tx.insert(auditLogs).values({
          tenantId,
          userId: actorUserId,
          action: 'localization.batch_published',
          entity: 'localization_entry',
          entityId: filters.siteId ?? null,
          metadata: { scope: filters.scope ?? 'all', publishedCount },
        });

        return publishedCount;
      }),
    );
  }

  async deleteEntry(tenantId: string, entryId: string, actorUserId: string): Promise<boolean> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const deleted = await tx
          .delete(localizationEntries)
          .where(withTenantFilter(localizationEntries, tenantId, eq(localizationEntries.id, entryId)))
          .returning({
            id: localizationEntries.id,
            key: localizationEntries.key,
            scope: localizationEntries.scope,
          });
        const removed = deleted[0];
        if (!removed) return false;

        await tx.insert(auditLogs).values({
          tenantId,
          userId: actorUserId,
          action: 'localization.deleted',
          entity: 'localization_entry',
          entityId: removed.id,
          metadata: { scope: removed.scope, key: removed.key },
        });
        return true;
      }),
    );
  }

  async getPublishedCmsBundles(tenantId: string): Promise<Record<string, Record<string, string>>> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const rows = await tx
          .select({
            key: localizationEntries.key,
            publishedValues: localizationEntries.publishedValues,
          })
          .from(localizationEntries)
          .where(
            withTenantFilter(
              localizationEntries,
              tenantId,
              and(
                eq(localizationEntries.scope, 'cms'),
                eq(localizationEntries.status, 'published'),
              ),
            ),
          );
        return buildBundleMap(rows);
      }),
    );
  }
}

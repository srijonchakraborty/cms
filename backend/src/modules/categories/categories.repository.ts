import { and, asc, eq, isNull, ne } from 'drizzle-orm';
import { withDbRetry, type Database } from '../../db/client.js';
import { auditLogs, categories, sites } from '../../db/schema.js';
import { withTenantFilter, withTenantTransaction } from '../../db/tenant-scope.js';
import type { CategoryTranslation } from '../../db/types.js';

export interface CategoryRecord {
  id: string;
  tenantId: string;
  siteId: string;
  name: string;
  slug: string;
  description: string;
  translations?: Record<string, CategoryTranslation>;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface CategoriesRepository {
  siteExistsForTenant(tenantId: string, siteId: string): Promise<boolean>;
  listBySite(tenantId: string, siteId: string): Promise<CategoryRecord[]>;
  findById(tenantId: string, categoryId: string): Promise<CategoryRecord | null>;
  findBySiteAndSlug(
    tenantId: string,
    siteId: string,
    slug: string,
    excludeCategoryId?: string,
  ): Promise<CategoryRecord | null>;
  create(params: {
    tenantId: string;
    siteId: string;
    actorUserId: string;
    name: string;
    slug: string;
    description: string;
    translations?: Record<string, CategoryTranslation>;
    sortOrder: number;
  }): Promise<CategoryRecord>;
  update(
    tenantId: string,
    categoryId: string,
    actorUserId: string,
    patch: {
      name?: string;
      slug?: string;
      description?: string;
      translations?: Record<string, CategoryTranslation>;
      sortOrder?: number;
    },
  ): Promise<CategoryRecord | null>;
  delete(tenantId: string, categoryId: string, actorUserId: string): Promise<boolean>;
}

export class DrizzleCategoriesRepository implements CategoriesRepository {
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

  async listBySite(tenantId: string, siteId: string): Promise<CategoryRecord[]> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) =>
        tx
          .select()
          .from(categories)
          .where(withTenantFilter(categories, tenantId, eq(categories.siteId, siteId)))
          .orderBy(asc(categories.sortOrder), asc(categories.name)),
      ),
    );
  }

  async findById(tenantId: string, categoryId: string): Promise<CategoryRecord | null> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const rows = await tx
          .select()
          .from(categories)
          .where(withTenantFilter(categories, tenantId, eq(categories.id, categoryId)))
          .limit(1);
        return rows[0] ?? null;
      }),
    );
  }

  async findBySiteAndSlug(
    tenantId: string,
    siteId: string,
    slug: string,
    excludeCategoryId?: string,
  ): Promise<CategoryRecord | null> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const predicate = excludeCategoryId
          ? and(
              eq(categories.siteId, siteId),
              eq(categories.slug, slug),
              ne(categories.id, excludeCategoryId),
            )
          : and(eq(categories.siteId, siteId), eq(categories.slug, slug));
        const rows = await tx
          .select()
          .from(categories)
          .where(withTenantFilter(categories, tenantId, predicate))
          .limit(1);
        return rows[0] ?? null;
      }),
    );
  }

  async create(params: {
    tenantId: string;
    siteId: string;
    actorUserId: string;
    name: string;
    slug: string;
    description: string;
    translations?: Record<string, CategoryTranslation>;
    sortOrder: number;
  }): Promise<CategoryRecord> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, params.tenantId, async (tx) => {
        const inserted = await tx
          .insert(categories)
          .values({
            tenantId: params.tenantId,
            siteId: params.siteId,
            name: params.name,
            slug: params.slug,
            description: params.description,
            translations: params.translations ?? {},
            sortOrder: params.sortOrder,
          })
          .returning();

        const category = inserted[0];
        if (!category) {
          throw new Error('Failed to create category');
        }

        await tx.insert(auditLogs).values({
          tenantId: params.tenantId,
          userId: params.actorUserId,
          action: 'category.created',
          entity: 'category',
          entityId: category.id,
          metadata: { siteId: params.siteId, name: category.name, slug: category.slug },
        });

        return category;
      }),
    );
  }

  async update(
    tenantId: string,
    categoryId: string,
    actorUserId: string,
    patch: {
      name?: string;
      slug?: string;
      description?: string;
      translations?: Record<string, CategoryTranslation>;
      sortOrder?: number;
    },
  ): Promise<CategoryRecord | null> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const updated = await tx
          .update(categories)
          .set({
            ...patch,
            updatedAt: new Date(),
          })
          .where(withTenantFilter(categories, tenantId, eq(categories.id, categoryId)))
          .returning();

        const category = updated[0];
        if (!category) {
          return null;
        }

        await tx.insert(auditLogs).values({
          tenantId,
          userId: actorUserId,
          action: 'category.updated',
          entity: 'category',
          entityId: category.id,
          metadata: { siteId: category.siteId, name: category.name, slug: category.slug },
        });

        return category;
      }),
    );
  }

  async delete(tenantId: string, categoryId: string, actorUserId: string): Promise<boolean> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const deleted = await tx
          .delete(categories)
          .where(withTenantFilter(categories, tenantId, eq(categories.id, categoryId)))
          .returning({ id: categories.id, siteId: categories.siteId, slug: categories.slug });

        const removed = deleted[0];
        if (!removed) {
          return false;
        }

        await tx.insert(auditLogs).values({
          tenantId,
          userId: actorUserId,
          action: 'category.deleted',
          entity: 'category',
          entityId: removed.id,
          metadata: { siteId: removed.siteId, slug: removed.slug },
        });

        return true;
      }),
    );
  }
}

import { and, count, desc, eq, isNull } from 'drizzle-orm';
import { withDbRetry, type Database } from '../../db/client.js';
import { auditLogs, sites, tenants } from '../../db/schema.js';
import { withTenantFilter, withTenantTransaction } from '../../db/tenant-scope.js';
import type { SiteSettings, SiteTheme } from '../../db/types.js';

export interface SiteRecord {
  id: string;
  tenantId: string;
  tenantName?: string;
  tenantSlug?: string;
  slug: string;
  title: string;
  theme: SiteTheme;
  settings: SiteSettings;
  isPublished: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface SitesRepository {
  list(
    tenantId: string,
    limit: number,
    offset: number,
  ): Promise<{ items: SiteRecord[]; total: number }>;
  listAllTenants?(
    limit: number,
    offset: number,
  ): Promise<{ items: SiteRecord[]; total: number }>;
  findById(tenantId: string, siteId: string): Promise<SiteRecord | null>;
  findByIdAcrossTenants?(siteId: string): Promise<SiteRecord | null>;
  findBySlug(slug: string): Promise<SiteRecord | null>;
  create(params: {
    tenantId: string;
    actorUserId: string;
    title: string;
    slug: string;
    theme: SiteTheme;
    settings: SiteSettings;
  }): Promise<SiteRecord>;
  update(
    tenantId: string,
    siteId: string,
    actorUserId: string,
    patch: {
      title?: string;
      slug?: string;
      theme?: SiteTheme;
      settings?: SiteSettings;
      isPublished?: boolean;
    },
  ): Promise<SiteRecord | null>;
  softDelete(tenantId: string, siteId: string, actorUserId: string): Promise<boolean>;
}

export class DrizzleSitesRepository implements SitesRepository {
  constructor(private readonly db: Database) {}

  async list(
    tenantId: string,
    limit: number,
    offset: number,
  ): Promise<{ items: SiteRecord[]; total: number }> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const whereClause = withTenantFilter(sites, tenantId, isNull(sites.deletedAt));
        const [items, totalRows] = await Promise.all([
          tx
            .select()
            .from(sites)
            .where(whereClause)
            .orderBy(desc(sites.createdAt))
            .limit(limit)
            .offset(offset),
          tx.select({ total: count() }).from(sites).where(whereClause),
        ]);
        return { items, total: totalRows[0]?.total ?? 0 };
      }),
    );
  }

  async findById(tenantId: string, siteId: string): Promise<SiteRecord | null> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const rows = await tx
          .select()
          .from(sites)
          .where(withTenantFilter(sites, tenantId, and(eq(sites.id, siteId), isNull(sites.deletedAt))))
          .limit(1);
        return rows[0] ?? null;
      }),
    );
  }

  async listAllTenants(
    limit: number,
    offset: number,
  ): Promise<{ items: SiteRecord[]; total: number }> {
    return withDbRetry(async () => {
      const [rows, totalRows] = await Promise.all([
        this.db
          .select({
            id: sites.id,
            tenantId: sites.tenantId,
            tenantName: tenants.name,
            tenantSlug: tenants.slug,
            slug: sites.slug,
            title: sites.title,
            theme: sites.theme,
            settings: sites.settings,
            isPublished: sites.isPublished,
            deletedAt: sites.deletedAt,
            createdAt: sites.createdAt,
            updatedAt: sites.updatedAt,
          })
          .from(sites)
          .innerJoin(tenants, eq(sites.tenantId, tenants.id))
          .where(isNull(sites.deletedAt))
          .orderBy(desc(sites.createdAt))
          .limit(limit)
          .offset(offset),
        this.db.select({ total: count() }).from(sites).where(isNull(sites.deletedAt)),
      ]);
      return { items: rows, total: totalRows[0]?.total ?? 0 };
    });
  }

  async findByIdAcrossTenants(siteId: string): Promise<SiteRecord | null> {
    return withDbRetry(async () => {
      const rows = await this.db
        .select({
          id: sites.id,
          tenantId: sites.tenantId,
          tenantName: tenants.name,
          tenantSlug: tenants.slug,
          slug: sites.slug,
          title: sites.title,
          theme: sites.theme,
          settings: sites.settings,
          isPublished: sites.isPublished,
          deletedAt: sites.deletedAt,
          createdAt: sites.createdAt,
          updatedAt: sites.updatedAt,
        })
        .from(sites)
        .innerJoin(tenants, eq(sites.tenantId, tenants.id))
        .where(and(eq(sites.id, siteId), isNull(sites.deletedAt)))
        .limit(1);
      return rows[0] ?? null;
    });
  }

  async findBySlug(slug: string): Promise<SiteRecord | null> {
    return withDbRetry(async () => {
      const rows = await this.db.select().from(sites).where(eq(sites.slug, slug)).limit(1);
      return rows[0] ?? null;
    });
  }

  async create(params: {
    tenantId: string;
    actorUserId: string;
    title: string;
    slug: string;
    theme: SiteTheme;
    settings: SiteSettings;
  }): Promise<SiteRecord> {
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

        const defaultSettings: SiteSettings = {
          defaultLocale: 'en',
          showLanguageSwitcher: true,
          supportedLocales: [{ code: 'en', name: 'English', nativeName: 'English', dir: 'ltr' }],
          ...params.settings,
        };

        const inserted = await tx
          .insert(sites)
          .values({
            tenantId: params.tenantId,
            title: params.title,
            slug: params.slug,
            theme: params.theme,
            settings: defaultSettings,
          })
          .returning();

        const created = inserted[0];
        if (!created) {
          throw new Error('Failed to create site');
        }

        await tx.insert(auditLogs).values({
          tenantId: params.tenantId,
          userId: params.actorUserId,
          action: 'site.created',
          entity: 'site',
          entityId: created.id,
          metadata: { slug: created.slug },
        });

        return created;
      }),
    );
  }

  async update(
    tenantId: string,
    siteId: string,
    actorUserId: string,
    patch: {
      title?: string;
      slug?: string;
      theme?: SiteTheme;
      settings?: SiteSettings;
      isPublished?: boolean;
    },
  ): Promise<SiteRecord | null> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const updated = await tx
          .update(sites)
          .set({
            ...patch,
            updatedAt: new Date(),
          })
          .where(withTenantFilter(sites, tenantId, and(eq(sites.id, siteId), isNull(sites.deletedAt))))
          .returning();

        const site = updated[0] ?? null;
        if (!site) {
          return null;
        }

        await tx.insert(auditLogs).values({
          tenantId,
          userId: actorUserId,
          action: 'site.updated',
          entity: 'site',
          entityId: site.id,
          metadata: { updatedFields: Object.keys(patch) },
        });

        return site;
      }),
    );
  }

  async softDelete(tenantId: string, siteId: string, actorUserId: string): Promise<boolean> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const now = new Date();
        const updated = await tx
          .update(sites)
          .set({ deletedAt: now, isPublished: false, updatedAt: now })
          .where(withTenantFilter(sites, tenantId, and(eq(sites.id, siteId), isNull(sites.deletedAt))))
          .returning({ id: sites.id });

        if (updated.length === 0) {
          return false;
        }

        await tx.insert(auditLogs).values({
          tenantId,
          userId: actorUserId,
          action: 'site.soft_deleted',
          entity: 'site',
          entityId: siteId,
        });

        return true;
      }),
    );
  }
}

import { and, count, desc, eq, isNull, sql } from 'drizzle-orm';
import { withDbRetry, type Database } from '../../db/client.js';
import { auditLogs, media, sites, tenants } from '../../db/schema.js';
import { withTenantFilter, withTenantTransaction } from '../../db/tenant-scope.js';

export interface MediaRecord {
  id: string;
  tenantId: string;
  siteId: string;
  folder: string;
  altText: string;
  url: string;
  publicId: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: Date;
}

export interface MediaRepository {
  siteExistsForTenant(tenantId: string, siteId: string): Promise<boolean>;
  getTenantStorageQuota(
    tenantId: string,
  ): Promise<{ storageUsedBytes: number; maxStorageBytes: number } | null>;
  listBySite(
    tenantId: string,
    siteId: string,
    filters: { folder?: string; limit: number; offset: number },
  ): Promise<{ items: MediaRecord[]; total: number }>;
  findById(tenantId: string, mediaId: string): Promise<MediaRecord | null>;
  create(params: {
    tenantId: string;
    siteId: string;
    actorUserId: string;
    folder: string;
    altText: string;
    url: string;
    publicId: string;
    mimeType: string;
    sizeBytes: number;
  }): Promise<MediaRecord>;
  update(
    tenantId: string,
    mediaId: string,
    actorUserId: string,
    patch: { folder?: string; altText?: string },
  ): Promise<MediaRecord | null>;
  delete(tenantId: string, mediaId: string, actorUserId: string): Promise<MediaRecord | null>;
}

export class DrizzleMediaRepository implements MediaRepository {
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

  async getTenantStorageQuota(
    tenantId: string,
  ): Promise<{ storageUsedBytes: number; maxStorageBytes: number } | null> {
    return withDbRetry(async () => {
      const rows = await this.db
        .select({
          storageUsedBytes: tenants.storageUsedBytes,
          maxStorageBytes: tenants.maxStorageBytes,
        })
        .from(tenants)
        .where(eq(tenants.id, tenantId))
        .limit(1);
      return rows[0] ?? null;
    });
  }

  async listBySite(
    tenantId: string,
    siteId: string,
    filters: { folder?: string; limit: number; offset: number },
  ): Promise<{ items: MediaRecord[]; total: number }> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const extra = filters.folder
          ? and(eq(media.siteId, siteId), eq(media.folder, filters.folder))
          : eq(media.siteId, siteId);
        const whereClause = withTenantFilter(media, tenantId, extra);

        const [items, totalRows] = await Promise.all([
          tx
            .select()
            .from(media)
            .where(whereClause)
            .orderBy(desc(media.createdAt))
            .limit(filters.limit)
            .offset(filters.offset),
          tx.select({ total: count() }).from(media).where(whereClause),
        ]);
        return { items, total: totalRows[0]?.total ?? 0 };
      }),
    );
  }

  async findById(tenantId: string, mediaId: string): Promise<MediaRecord | null> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const rows = await tx
          .select()
          .from(media)
          .where(withTenantFilter(media, tenantId, eq(media.id, mediaId)))
          .limit(1);
        return rows[0] ?? null;
      }),
    );
  }

  async create(params: {
    tenantId: string;
    siteId: string;
    actorUserId: string;
    folder: string;
    altText: string;
    url: string;
    publicId: string;
    mimeType: string;
    sizeBytes: number;
  }): Promise<MediaRecord> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, params.tenantId, async (tx) => {
        const inserted = await tx
          .insert(media)
          .values({
            tenantId: params.tenantId,
            siteId: params.siteId,
            folder: params.folder,
            altText: params.altText,
            url: params.url,
            publicId: params.publicId,
            mimeType: params.mimeType,
            sizeBytes: params.sizeBytes,
          })
          .returning();

        const created = inserted[0];
        if (!created) {
          throw new Error('Failed to insert media record');
        }

        await tx
          .update(tenants)
          .set({
            storageUsedBytes: sql`${tenants.storageUsedBytes} + ${params.sizeBytes}`,
            updatedAt: new Date(),
          })
          .where(eq(tenants.id, params.tenantId));

        await tx.insert(auditLogs).values({
          tenantId: params.tenantId,
          userId: params.actorUserId,
          action: 'media.uploaded',
          entity: 'media',
          entityId: created.id,
          metadata: { siteId: params.siteId, mimeType: params.mimeType, sizeBytes: params.sizeBytes },
        });

        return created;
      }),
    );
  }

  async update(
    tenantId: string,
    mediaId: string,
    actorUserId: string,
    patch: { folder?: string; altText?: string },
  ): Promise<MediaRecord | null> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const updated = await tx
          .update(media)
          .set(patch)
          .where(withTenantFilter(media, tenantId, eq(media.id, mediaId)))
          .returning();

        const item = updated[0] ?? null;
        if (!item) {
          return null;
        }

        await tx.insert(auditLogs).values({
          tenantId,
          userId: actorUserId,
          action: 'media.updated',
          entity: 'media',
          entityId: mediaId,
        });

        return item;
      }),
    );
  }

  async delete(
    tenantId: string,
    mediaId: string,
    actorUserId: string,
  ): Promise<MediaRecord | null> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const deleted = await tx
          .delete(media)
          .where(withTenantFilter(media, tenantId, eq(media.id, mediaId)))
          .returning();

        const removed = deleted[0] ?? null;
        if (!removed) {
          return null;
        }

        await tx
          .update(tenants)
          .set({
            storageUsedBytes: sql`GREATEST(0, ${tenants.storageUsedBytes} - ${removed.sizeBytes})`,
            updatedAt: new Date(),
          })
          .where(eq(tenants.id, tenantId));

        await tx.insert(auditLogs).values({
          tenantId,
          userId: actorUserId,
          action: 'media.deleted',
          entity: 'media',
          entityId: mediaId,
        });

        return removed;
      }),
    );
  }
}

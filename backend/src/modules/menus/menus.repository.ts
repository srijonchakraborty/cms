import { and, asc, eq, isNull } from 'drizzle-orm';
import { withDbRetry, type Database } from '../../db/client.js';
import { auditLogs, menus, sites } from '../../db/schema.js';
import { withTenantFilter, withTenantTransaction } from '../../db/tenant-scope.js';
import type { MenuItem } from '../../db/types.js';

export interface MenuRecord {
  id: string;
  tenantId: string;
  siteId: string;
  name: string;
  items: MenuItem[];
  createdAt: Date;
  updatedAt: Date;
}

export interface MenusRepository {
  siteExistsForTenant(tenantId: string, siteId: string): Promise<boolean>;
  listBySite(tenantId: string, siteId: string): Promise<MenuRecord[]>;
  upsert(params: {
    tenantId: string;
    siteId: string;
    actorUserId: string;
    name: string;
    items: MenuItem[];
  }): Promise<MenuRecord>;
}

export class DrizzleMenusRepository implements MenusRepository {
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

  async listBySite(tenantId: string, siteId: string): Promise<MenuRecord[]> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) =>
        tx
          .select()
          .from(menus)
          .where(withTenantFilter(menus, tenantId, eq(menus.siteId, siteId)))
          .orderBy(asc(menus.createdAt)),
      ),
    );
  }

  async upsert(params: {
    tenantId: string;
    siteId: string;
    actorUserId: string;
    name: string;
    items: MenuItem[];
  }): Promise<MenuRecord> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, params.tenantId, async (tx) => {
        const existing = await tx
          .select()
          .from(menus)
          .where(
            withTenantFilter(
              menus,
              params.tenantId,
              and(eq(menus.siteId, params.siteId), eq(menus.name, params.name)),
            ),
          )
          .limit(1);

        let record: MenuRecord | undefined;
        if (existing[0]) {
          const updated = await tx
            .update(menus)
            .set({ items: params.items, updatedAt: new Date() })
            .where(withTenantFilter(menus, params.tenantId, eq(menus.id, existing[0].id)))
            .returning();
          record = updated[0];
        } else {
          const inserted = await tx
            .insert(menus)
            .values({
              tenantId: params.tenantId,
              siteId: params.siteId,
              name: params.name,
              items: params.items,
            })
            .returning();
          record = inserted[0];
        }

        if (!record) {
          throw new Error('Failed to save menu');
        }

        await tx.insert(auditLogs).values({
          tenantId: params.tenantId,
          userId: params.actorUserId,
          action: 'menu.upserted',
          entity: 'menu',
          entityId: record.id,
          metadata: { siteId: params.siteId, name: params.name },
        });

        return record;
      }),
    );
  }
}

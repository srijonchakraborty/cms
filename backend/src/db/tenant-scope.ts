import { and, eq, sql, type SQL } from 'drizzle-orm';
import type { PgColumn } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import { AppError } from '../middleware/error-handler.js';
import type { Database } from './client.js';

const uuidSchema = z.string().uuid();

export interface TenantScopedTable {
  tenantId: PgColumn;
}

export function parseTenantId(tenantId: string): string {
  const parsed = uuidSchema.safeParse(tenantId);
  if (!parsed.success) {
    throw new AppError(400, 'INVALID_TENANT_ID', 'Invalid tenant identifier');
  }
  return parsed.data;
}

/**
 * Central tenant-scoping filter helper.
 * Always injects `tenant_id = <authenticated tenantId>` so tenant isolation
 * does not depend on individual callers remembering the filter.
 */
export function withTenantFilter<T extends TenantScopedTable>(
  table: T,
  tenantId: string,
  extraCondition?: SQL,
): SQL {
  const validTenantId = parseTenantId(tenantId);
  const tenantCondition = eq(table.tenantId, validTenantId);
  return extraCondition ? (and(tenantCondition, extraCondition) ?? tenantCondition) : tenantCondition;
}

/**
 * Runs a callback inside a PostgreSQL transaction with `app.current_tenant_id`
 * set transaction-locally via `set_config(..., true)`, activating database-level
 * Row-Level Security policies as a second layer of tenant isolation.
 */
export async function withTenantTransaction<R>(
  db: Database,
  tenantId: string,
  fn: (tx: Parameters<Parameters<Database['transaction']>[0]>[0]) => Promise<R>,
): Promise<R> {
  const validTenantId = parseTenantId(tenantId);
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT set_config('app.current_tenant_id', ${validTenantId}, true)`);
    return fn(tx);
  });
}

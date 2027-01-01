import fs from 'node:fs';
import { eq } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it, vi } from 'vitest';
import {
  getMigrationConnectionString,
  isTransientDbError,
  withDbRetry,
  type Database,
} from '../src/db/client.js';
import {
  auditLogs,
  categories,
  domains,
  fcAiExtractions,
  fcChannelConnections,
  fcConversations,
  fcCourierAccounts,
  fcCustomers,
  fcFraudScoreCache,
  fcInboundEvents,
  fcMessages,
  fcOrders,
  fcPayouts,
  fcProducts,
  fcQuickReplies,
  fcShopMembers,
  fcShops,
  fcSubscriptions,
  fcWebhookEvents,
  formSubmissions,
  localizationEntries,
  media,
  menus,
  pageRevisions,
  pageTranslations,
  pages,
  sites,
  userInvites,
  users,
} from '../src/db/schema.js';
import {
  assertSeedAllowed,
  DEMO_OWNER_EMAIL,
  DEMO_OWNER_PASSWORD,
  SYSTEM_ADMIN_EMAIL,
  SYSTEM_ADMIN_PASSWORD,
  seedDatabase,
} from '../src/db/seed.js';
import { bootstrapProductionUsers } from '../src/db/bootstrap-admin.js';
import { parseTenantId, withTenantFilter, withTenantTransaction } from '../src/db/tenant-scope.js';

const TENANT_A = '11111111-1111-4111-8111-111111111111';
const SITE_1 = '22222222-2222-4222-8222-222222222222';
const pgDialect = new PgDialect();

describe('Database schema & migrations', () => {
  it('includes tenantId column on every tenant-owned table', () => {
    const tenantTables = [
      users,
      userInvites,
      sites,
      pages,
      pageTranslations,
      pageRevisions,
      media,
      menus,
      categories,
      localizationEntries,
      formSubmissions,
      domains,
      auditLogs,
      fcShops,
      fcShopMembers,
      fcCourierAccounts,
      fcCustomers,
      fcFraudScoreCache,
      fcOrders,
      fcPayouts,
      fcWebhookEvents,
      fcSubscriptions,
      fcChannelConnections,
      fcInboundEvents,
      fcConversations,
      fcMessages,
      fcAiExtractions,
      fcQuickReplies,
      fcProducts,
    ];
    for (const table of tenantTables) {
      expect(table.tenantId).toBeDefined();
    }
  });

  it('has initial schema and RLS migrations covering all tenant tables', () => {
    const files = fs.readdirSync('./src/db/migrations').filter((f) => f.endsWith('.sql'));
    expect(files.length).toBeGreaterThanOrEqual(3);

    const rlsSql = [
      fs.readFileSync('./src/db/migrations/0001_enable_tenant_rls.sql', 'utf8'),
      fs.readFileSync('./src/db/migrations/0002_legal_stark_industries.sql', 'utf8'),
      fs.readFileSync('./src/db/migrations/0003_new_dark_beast.sql', 'utf8'),
      fs.readFileSync('./src/db/migrations/0004_strange_klaw.sql', 'utf8'),
      fs.readFileSync('./src/db/migrations/0005_odd_lionheart.sql', 'utf8'),
      fs.readFileSync('./src/db/migrations/0007_modern_dust.sql', 'utf8'),
    ].join('\n');
    for (const tableName of [
      'users',
      'user_invites',
      'sites',
      'pages',
      'page_translations',
      'page_revisions',
      'media',
      'menus',
      'categories',
      'localization_entries',
      'form_submissions',
      'domains',
      'audit_logs',
      'fc_shops',
      'fc_shop_members',
      'fc_courier_accounts',
      'fc_customers',
      'fc_fraud_score_cache',
      'fc_orders',
      'fc_payouts',
      'fc_webhook_events',
      'fc_subscriptions',
      'fc_channel_connections',
      'fc_inbound_events',
      'fc_conversations',
      'fc_messages',
      'fc_ai_extractions',
      'fc_quick_replies',
      'fc_products',
    ]) {
      expect(rlsSql).toContain(`ALTER TABLE "${tableName}" ENABLE ROW LEVEL SECURITY`);
      expect(rlsSql).toContain(`ALTER TABLE "${tableName}" FORCE ROW LEVEL SECURITY`);
    }
  });
});

describe('Tenant-scoping helpers', () => {
  it('validates UUID tenant IDs and rejects malformed or SQL-injection inputs', () => {
    expect(parseTenantId(TENANT_A)).toBe(TENANT_A);
    expect(() => parseTenantId('not-a-uuid')).toThrow(/Invalid tenant identifier/);
    expect(() => parseTenantId("' OR 1=1 --")).toThrow(/Invalid tenant identifier/);
  });

  it('injects parameterized tenant_id filter via withTenantFilter', () => {
    const condition = withTenantFilter(pages, TENANT_A, eq(pages.id, SITE_1));
    const built = pgDialect.sqlToQuery(condition);
    expect(built.sql).toContain('"pages"."tenant_id" = $1');
    expect(built.sql).toContain('"pages"."id" = $2');
    expect(built.params).toEqual([TENANT_A, SITE_1]);
  });

  it('sets transaction-local app.current_tenant_id in withTenantTransaction', async () => {
    const execute = vi.fn().mockResolvedValue(undefined);
    const mockDb = {
      transaction: vi.fn(async (cb: (tx: { execute: typeof execute }) => Promise<unknown>) => {
        return cb({ execute });
      }),
    } as unknown as Database;

    const result = await withTenantTransaction(mockDb, TENANT_A, async () => 'ok');
    expect(result).toBe('ok');
    expect(execute).toHaveBeenCalledTimes(1);
    const sqlArg = execute.mock.calls[0]?.[0];
    const query = pgDialect.sqlToQuery(sqlArg);
    expect(query.sql).toContain("set_config('app.current_tenant_id'");
    expect(query.params).toEqual([TENANT_A]);
  });

  it('rejects invalid tenantId before starting transaction', async () => {
    const transaction = vi.fn();
    const mockDb = { transaction } as unknown as Database;

    await expect(withTenantTransaction(mockDb, 'bad-id', async () => 'ok')).rejects.toThrow(
      /Invalid tenant identifier/,
    );
    expect(transaction).not.toHaveBeenCalled();
  });
});

describe('DB connection helpers & Neon cold-start retry', () => {
  it('prefers DATABASE_URL_DIRECT for migrations when available', () => {
    expect(
      getMigrationConnectionString({
        DATABASE_URL: 'postgres://pooled',
        DATABASE_URL_DIRECT: 'postgres://direct',
      }),
    ).toBe('postgres://direct');

    expect(
      getMigrationConnectionString({
        DATABASE_URL: 'postgres://pooled',
      }),
    ).toBe('postgres://pooled');
  });

  it('retries once on transient connection errors and succeeds', async () => {
    const op = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(Object.assign(new Error('cannot connect now'), { code: '57P03' }))
      .mockResolvedValueOnce('connected');

    const res = await withDbRetry(op, 1, 0);
    expect(res).toBe('connected');
    expect(op).toHaveBeenCalledTimes(2);
  });

  it('does not retry non-transient database errors', async () => {
    const op = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(Object.assign(new Error('duplicate key'), { code: '23505' }));

    await expect(withDbRetry(op, 1, 0)).rejects.toThrow(/duplicate key/);
    expect(op).toHaveBeenCalledTimes(1);
    expect(isTransientDbError({ code: '23505' })).toBe(false);
    expect(isTransientDbError({ message: 'Connection terminated unexpectedly' })).toBe(true);
  });
});

describe('Database seed guard & idempotent seeding', () => {
  it('refuses to run seed when NODE_ENV is production', () => {
    expect(() => assertSeedAllowed('production')).toThrow(/NODE_ENV is production/);
    expect(() => assertSeedAllowed('development')).not.toThrow();
    expect(() => assertSeedAllowed('test')).not.toThrow();
  });

  it('rejects seedDatabase in production before touching the database', async () => {
    const mockDb = {} as Database;
    await expect(seedDatabase(mockDb, 'production')).rejects.toThrow(/NODE_ENV is production/);
  });

  it('hashes demo owner and system admin passwords with argon2id during seed', async () => {
    const insertedValues: Array<Record<string, unknown>> = [];
    const ids = {
      tenants: '11111111-1111-4111-8111-111111111111',
      users: '22222222-2222-4222-8222-222222222222',
      sites: '33333333-3333-4333-8333-333333333333',
      pages: '44444444-4444-4444-8444-444444444444',
      menu: '55555555-5555-4555-8555-555555555555',
      template: '66666666-6666-4666-8666-666666666666',
      systemTenant: '77777777-7777-4777-8777-777777777777',
      systemAdmin: '88888888-8888-4888-8888-888888888888',
    };
    let insertCount = 0;
    const idOrder = [
      ids.tenants,
      ids.users,
      ids.sites,
      ids.pages,
      ids.menu,
      ids.template,
      ids.systemTenant,
      ids.systemAdmin,
    ];

    const mockDb = {
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () => [],
          }),
        }),
      }),
      insert: () => ({
        values: (vals: Record<string, unknown>) => {
          insertedValues.push(vals);
          const id = idOrder[insertCount++] ?? '99999999-9999-4999-8999-999999999999';
          return {
            returning: async () => [{ id, ...vals }],
            onConflictDoNothing: async () => [],
            onConflictDoUpdate: async () => [],
          };
        },
      }),
    } as unknown as Database;

    const seeded = await seedDatabase(mockDb, 'development');
    expect(seeded).toEqual({
      tenantId: ids.tenants,
      ownerId: ids.users,
      siteId: ids.sites,
      pageId: ids.pages,
      systemTenantId: ids.systemTenant,
      systemAdminId: ids.systemAdmin,
    });

    const userRecord = insertedValues.find((v) => v['email'] === DEMO_OWNER_EMAIL);
    expect(userRecord).toBeDefined();
    expect(userRecord?.['role']).toBe('owner');
    expect(String(userRecord?.['passwordHash'])).toMatch(/^\$argon2id\$/);
    expect(userRecord?.['passwordHash']).not.toBe(DEMO_OWNER_PASSWORD);

    const adminRecord = insertedValues.find((v) => v['email'] === SYSTEM_ADMIN_EMAIL);
    expect(adminRecord).toBeDefined();
    expect(adminRecord?.['role']).toBe('platform_admin');
    expect(String(adminRecord?.['passwordHash'])).toMatch(/^\$argon2id\$/);
    expect(adminRecord?.['passwordHash']).not.toBe(SYSTEM_ADMIN_PASSWORD);

    const realEstateTpl = insertedValues.find((v) => v['name'] === 'Real Estate Portal');
    expect(realEstateTpl).toBeDefined();
  });
});

describe('Production user bootstrap', () => {
  it('skips cleanly when bootstrap env vars are not set', async () => {
    const mockDb = {} as Database;
    const result = await bootstrapProductionUsers(mockDb, {});
    expect(result).toEqual({
      skipped: true,
      systemAdminCreated: false,
      defaultOwnerCreated: false,
    });
  });

  it('rejects partial credentials or weak passwords', async () => {
    const mockDb = {} as Database;
    await expect(
      bootstrapProductionUsers(mockDb, {
        BOOTSTRAP_ADMIN_EMAIL: 'admin@example.com',
      }),
    ).rejects.toThrow(/must both be set together/);

    await expect(
      bootstrapProductionUsers(mockDb, {
        BOOTSTRAP_ADMIN_EMAIL: 'admin@example.com',
        BOOTSTRAP_ADMIN_PASSWORD: 'weak',
      }),
    ).rejects.toThrow(/BOOTSTRAP_ADMIN_PASSWORD/);
  });

  it('creates platform_admin and default owner idempotently with argon2id in production', async () => {
    const insertedValues: Array<Record<string, unknown>> = [];
    let counter = 0;
    const mockDb = {
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () => [],
          }),
        }),
      }),
      insert: () => ({
        values: (vals: Record<string, unknown>) => {
          insertedValues.push(vals);
          counter += 1;
          return {
            returning: async () => [
              { id: `00000000-0000-4000-8000-00000000000${counter}`, ...vals },
            ],
          };
        },
      }),
    } as unknown as Database;

    const result = await bootstrapProductionUsers(mockDb, {
      NODE_ENV: 'production',
      BOOTSTRAP_ADMIN_EMAIL: 'SysAdmin@Example.com',
      BOOTSTRAP_ADMIN_PASSWORD: 'ProdSystemAdmin!2026',
      BOOTSTRAP_DEFAULT_OWNER_EMAIL: 'Owner@Example.com',
      BOOTSTRAP_DEFAULT_OWNER_PASSWORD: 'ProdDefaultOwner!2026',
    });

    expect(result).toEqual({
      skipped: false,
      systemAdminCreated: true,
      defaultOwnerCreated: true,
    });

    const sysAdmin = insertedValues.find((v) => v['email'] === 'sysadmin@example.com');
    expect(sysAdmin?.['role']).toBe('platform_admin');
    expect(String(sysAdmin?.['passwordHash'])).toMatch(/^\$argon2id\$/);

    const defOwner = insertedValues.find((v) => v['email'] === 'owner@example.com');
    expect(defOwner?.['role']).toBe('owner');
    expect(String(defOwner?.['passwordHash'])).toMatch(/^\$argon2id\$/);
  });
});

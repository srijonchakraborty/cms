import { pathToFileURL } from 'node:url';
import { z } from 'zod';
import { parseEnv } from '../config/env.js';
import { passwordPolicySchema } from '../modules/auth/auth.schema.js';
import { logger } from '../utils/logger.js';
import { createDb, getMigrationConnectionString, type Database } from './client.js';
import {
  SYSTEM_TENANT_NAME,
  SYSTEM_TENANT_SLUG,
  ensureTenant,
  ensureUser,
} from './bootstrap-helpers.js';

const slugPattern = /^[a-z0-9-]+$/;

const optionalNonEmpty = z
  .string()
  .trim()
  .optional()
  .transform((val) => (val && val.length > 0 ? val : undefined));

const bootstrapEnvSchema = z
  .object({
    BOOTSTRAP_ADMIN_EMAIL: optionalNonEmpty,
    BOOTSTRAP_ADMIN_PASSWORD: optionalNonEmpty,
    BOOTSTRAP_DEFAULT_OWNER_EMAIL: optionalNonEmpty,
    BOOTSTRAP_DEFAULT_OWNER_PASSWORD: optionalNonEmpty,
    BOOTSTRAP_DEFAULT_TENANT_SLUG: optionalNonEmpty,
    BOOTSTRAP_DEFAULT_TENANT_NAME: optionalNonEmpty,
  })
  .superRefine((val, ctx) => {
    if (Boolean(val.BOOTSTRAP_ADMIN_EMAIL) !== Boolean(val.BOOTSTRAP_ADMIN_PASSWORD)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD must both be set together',
      });
    }
    if (
      Boolean(val.BOOTSTRAP_DEFAULT_OWNER_EMAIL) !== Boolean(val.BOOTSTRAP_DEFAULT_OWNER_PASSWORD)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          'BOOTSTRAP_DEFAULT_OWNER_EMAIL and BOOTSTRAP_DEFAULT_OWNER_PASSWORD must both be set together',
      });
    }
    if (val.BOOTSTRAP_ADMIN_EMAIL) {
      const emailRes = z.string().email().max(255).safeParse(val.BOOTSTRAP_ADMIN_EMAIL);
      if (!emailRes.success) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'BOOTSTRAP_ADMIN_EMAIL must be a valid email address',
        });
      }
    }
    if (val.BOOTSTRAP_ADMIN_PASSWORD) {
      const pwRes = passwordPolicySchema.safeParse(val.BOOTSTRAP_ADMIN_PASSWORD);
      if (!pwRes.success) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `BOOTSTRAP_ADMIN_PASSWORD: ${pwRes.error.issues.map((i) => i.message).join(', ')}`,
        });
      }
    }
    if (val.BOOTSTRAP_DEFAULT_OWNER_EMAIL) {
      const emailRes = z.string().email().max(255).safeParse(val.BOOTSTRAP_DEFAULT_OWNER_EMAIL);
      if (!emailRes.success) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'BOOTSTRAP_DEFAULT_OWNER_EMAIL must be a valid email address',
        });
      }
    }
    if (val.BOOTSTRAP_DEFAULT_OWNER_PASSWORD) {
      const pwRes = passwordPolicySchema.safeParse(val.BOOTSTRAP_DEFAULT_OWNER_PASSWORD);
      if (!pwRes.success) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `BOOTSTRAP_DEFAULT_OWNER_PASSWORD: ${pwRes.error.issues.map((i) => i.message).join(', ')}`,
        });
      }
    }
    if (val.BOOTSTRAP_DEFAULT_TENANT_SLUG) {
      const slug = val.BOOTSTRAP_DEFAULT_TENANT_SLUG.toLowerCase();
      if (!slugPattern.test(slug) || slug.startsWith('-') || slug.endsWith('-')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'BOOTSTRAP_DEFAULT_TENANT_SLUG must be lowercase alphanumeric with hyphens',
        });
      }
    }
  });

export interface BootstrapResult {
  skipped: boolean;
  systemAdminCreated: boolean;
  defaultOwnerCreated: boolean;
}

export async function bootstrapProductionUsers(
  db: Database,
  rawEnv: NodeJS.ProcessEnv = process.env,
): Promise<BootstrapResult> {
  const parsed = bootstrapEnvSchema.safeParse(rawEnv);
  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => issue.message).join('; ');
    throw new Error(`Invalid bootstrap user configuration: ${details}`);
  }

  const cfg = parsed.data;
  if (!cfg.BOOTSTRAP_ADMIN_EMAIL && !cfg.BOOTSTRAP_DEFAULT_OWNER_EMAIL) {
    logger.info(
      'Skipping production user bootstrap: BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_DEFAULT_OWNER_EMAIL are not configured',
    );
    return {
      skipped: true,
      systemAdminCreated: false,
      defaultOwnerCreated: false,
    };
  }

  let systemAdminCreated = false;
  let defaultOwnerCreated = false;

  if (cfg.BOOTSTRAP_ADMIN_EMAIL && cfg.BOOTSTRAP_ADMIN_PASSWORD) {
    const { tenant: systemTenant } = await ensureTenant(
      db,
      SYSTEM_TENANT_SLUG,
      SYSTEM_TENANT_NAME,
    );
    const { user: adminUser, created } = await ensureUser(db, {
      tenantId: systemTenant.id,
      email: cfg.BOOTSTRAP_ADMIN_EMAIL,
      password: cfg.BOOTSTRAP_ADMIN_PASSWORD,
      role: 'platform_admin',
    });
    systemAdminCreated = created;
    logger.info(
      { userId: adminUser.id, tenantId: systemTenant.id, created },
      'Production system admin bootstrap checked',
    );
  }

  if (cfg.BOOTSTRAP_DEFAULT_OWNER_EMAIL && cfg.BOOTSTRAP_DEFAULT_OWNER_PASSWORD) {
    const tenantSlug = (cfg.BOOTSTRAP_DEFAULT_TENANT_SLUG ?? 'default-workspace').toLowerCase();
    const tenantName = cfg.BOOTSTRAP_DEFAULT_TENANT_NAME ?? 'Default Workspace';
    const { tenant: defaultTenant } = await ensureTenant(db, tenantSlug, tenantName);
    const { user: ownerUser, created } = await ensureUser(db, {
      tenantId: defaultTenant.id,
      email: cfg.BOOTSTRAP_DEFAULT_OWNER_EMAIL,
      password: cfg.BOOTSTRAP_DEFAULT_OWNER_PASSWORD,
      role: 'owner',
    });
    defaultOwnerCreated = created;
    logger.info(
      { userId: ownerUser.id, tenantId: defaultTenant.id, created },
      'Production default owner bootstrap checked',
    );
  }

  return {
    skipped: false,
    systemAdminCreated,
    defaultOwnerCreated,
  };
}

async function main(): Promise<void> {
  const env = parseEnv(process.env);
  const connectionString = getMigrationConnectionString(env);
  const { db, pool } = createDb(connectionString, 1);

  try {
    await bootstrapProductionUsers(db, process.env);
  } finally {
    await pool.end();
  }
}

const isDirectRun =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  main().catch((err: unknown) => {
    logger.error({ err }, 'Production user bootstrap failed');
    process.exit(1);
  });
}

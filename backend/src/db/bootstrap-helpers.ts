import argon2 from 'argon2';
import { eq } from 'drizzle-orm';
import type { Database } from './client.js';
import { tenants, users } from './schema.js';
import type { UserRole } from './types.js';

export const SYSTEM_TENANT_SLUG = 'platform-system';
export const SYSTEM_TENANT_NAME = 'Platform System';

export async function ensureTenant(
  db: Database,
  slug: string,
  name: string,
): Promise<{ tenant: typeof tenants.$inferSelect; created: boolean }> {
  const existing = await db.select().from(tenants).where(eq(tenants.slug, slug)).limit(1);
  if (existing[0]) {
    return { tenant: existing[0], created: false };
  }

  const inserted = await db.insert(tenants).values({ name, slug }).returning();
  if (!inserted[0]) {
    throw new Error(`Failed to create or load tenant ${slug}`);
  }
  return { tenant: inserted[0], created: true };
}

export async function ensureUser(
  db: Database,
  params: {
    tenantId: string;
    email: string;
    password: string;
    role: UserRole;
  },
): Promise<{ user: typeof users.$inferSelect; created: boolean }> {
  const normalizedEmail = params.email.trim().toLowerCase();
  const existing = await db
    .select()
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1);
  if (existing[0]) {
    return { user: existing[0], created: false };
  }

  const inserted = await db
    .insert(users)
    .values({
      tenantId: params.tenantId,
      email: normalizedEmail,
      passwordHash: await argon2.hash(params.password, { type: argon2.argon2id }),
      role: params.role,
      isActive: true,
    })
    .returning();
  if (!inserted[0]) {
    throw new Error(`Failed to create or load user ${normalizedEmail}`);
  }
  return { user: inserted[0], created: true };
}

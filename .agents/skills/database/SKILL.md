---
name: database
description: >-
  Use this skill whenever changing the PostgreSQL schema, generating or
  reviewing Drizzle migrations, writing Row-Level Security policies, or updating
  seed scripts in backend/src/db/.
---

# Database Skill

Follow these rules on every database change in `backend/src/db/`:

1. **Migration-Only Changes**: Change the schema exclusively in `backend/src/db/schema.ts` and generate SQL migrations via `npm --prefix backend run db:generate`; never edit live databases manually. Every migration must apply cleanly to an empty database from `0000`.
2. **Tenant Isolation & RLS**: Every tenant-owned table must include `tenant_id` (UUID FK to `tenants.id` with a btree index) and have `ENABLE` + `FORCE ROW LEVEL SECURITY` policies in migrations.
3. **Column Discipline**: Use `jsonb` only for flexible block content, theme settings, site settings, menus, template pages, form payloads, and audit metadata. Use normal typed columns for every field filtered, joined, or sorted on.
4. **Neon Connections & Timeouts**: Use the Neon pooled connection string (`DATABASE_URL`) for runtime API queries and the direct string (`DATABASE_URL_DIRECT`) for migrations. Keep query timeouts and `withDbRetry` active for scale-to-zero recovery.
5. **Safe Seeding**: Seeds must be idempotent and strictly refuse to run when `NODE_ENV === 'production'`.
6. **Safe Branching**: Never run destructive database commands against the Neon production `main` branch; test risky migrations on a Neon `dev` or temporary branch first.

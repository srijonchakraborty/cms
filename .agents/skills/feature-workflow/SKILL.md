---
name: feature-workflow
description: >-
  Use this skill to follow the standardized end-to-end engineering workflow for
  every CMS feature (Sites/Themes, Pages/Blocks, Categories, Media, Menus/Forms,
  SEO, Multi-Language i18n, and Auth/Governance).
---

# Feature Development Workflow Skill

Every feature in this CMS follows a repeatable 7-stage pipeline across database, backend, frontend, localization, security, and verification.

## Standard 7-Stage Feature Pipeline

1. **Scope & Data Contract**:
   - Define typed models in `backend/src/db/types.ts` and `frontend/src/app/core/models/cms.models.ts`.
   - Define strict Zod schemas (`.strict()` on write payloads) in `backend/src/modules/<feature>/<feature>.schema.ts`.
2. **Database & RLS Migration** *(if schema changes)*:
   - Edit `backend/src/db/schema.ts` only; run `npm --prefix backend run db:generate`.
   - Add `ENABLE ROW LEVEL SECURITY`, `FORCE ROW LEVEL SECURITY`, and `tenant_isolation_<table>` policy to the migration SQL.
   - Verify `backend/tests/db.test.ts` covers the new table and apply via `npm --prefix backend run db:migrate`.
3. **Backend Module (`routes -> controller -> service -> repository`)**:
   - Enforce `requireAuth` + `requireRole(...)`, derive `tenantId` solely from `req.auth.tenantId`, wrap DB queries in `withTenantTransaction` + `withTenantFilter` + `withDbRetry`, and record `audit_logs`.
   - Register routes in `backend/src/app.ts` with optional repository dependency injection for tests.
4. **Frontend Service & Control Panel UI**:
   - Add typed methods in `frontend/src/app/core/services/cms-api.service.ts`.
   - Build standalone `OnPush` components with signals, reactive/template forms, loading/empty/error states, and explicit `<label>` accessibility.
5. **Public SSR & Multi-Language (`i18n`)**:
   - Wire public rendering in `PublicRepository` / `PublicPageComponent` (supporting `?lang=` locale overlays and safe URL/HTML sanitization).
   - Add `en` + `bn` UI keys in `frontend/src/app/core/i18n/locales/`.
6. **Tests (Positive + Negative Security)**:
   - Backend Vitest/Supertest: happy path, role restrictions (`403`), cross-tenant isolation (`404`), duplicate conflicts (`409`), and mass-assignment/XSS rejection (`400`).
   - Frontend Vitest: service calls, component state transitions, and SSR/public rendering.
7. **Verification Gate**:
   - Run `npm run lint`, `npm run test`, `npm run build`, and `npm run audit` before completion.

## Per-Feature Workflow Playbooks

See the detailed step-by-step workflow file for each CMS feature under `.agents/workflows/`:
- [Feature Workflows Index](../../workflows/README.md)
- [Sites & Themes Workflow](../../workflows/sites-themes-workflow.md)
- [Pages & Blocks Workflow](../../workflows/pages-blocks-workflow.md)
- [Categories Workflow](../../workflows/categories-workflow.md)
- [Media Library Workflow](../../workflows/media-workflow.md)
- [Menus & Forms Workflow](../../workflows/menus-forms-workflow.md)
- [SEO Optimization Workflow](../../workflows/seo-workflow.md)
- [Multi-Language (i18n) Workflow](../../workflows/i18n-workflow.md)
- [Auth & Governance Workflow](../../workflows/auth-governance-workflow.md)
- [F-Commerce & COD Tracker Workflow](../../workflows/fcommerce-workflow.md)

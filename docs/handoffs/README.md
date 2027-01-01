# Handoff Notes Index

All taskwise handoff notes are maintained in `docs/handoffs/` in order, one file per task.
Before starting a new task, read the latest completed task handoff file and [Website Builder CMS Project Plan.md](../../Website%20Builder%20CMS%20Project%20Plan.md).

## Task Handoffs

| Task | Status | Handoff File | Summary |
| --- | --- | --- | --- |
| Task 1: Project setup | Done (local setup & docs complete; push to GitHub when authenticated) | [task-01-project-setup.md](./task-01-project-setup.md) | Monorepo layout, Express TS backend, Angular 22 SSR frontend, ESLint/Vitest/security audit, `.env.example` & local `.env`, user guide |
| Task 2: Database | Done (schema, RLS migrations, unit tests & live Neon `dev` migrate/seed verified) | [task-02-database.md](./task-02-database.md) | 14-table Drizzle schema, SQL + RLS migrations, `withTenantFilter`/`withTenantTransaction`, cold-start retry, guarded dev seed |
| Task 3: Auth | Done | [task-03-auth.md](./task-03-auth.md) | Invite-only auth, login lockout, JWT cookies, rotating hashed refresh tokens, CSRF, RBAC, Staff Engineer skill |
| Task 3b: Accounts | Done | [task-03b-accounts.md](./task-03b-accounts.md) | Tenant provisioning, user invites & management, password change/reset, TOTP 2FA, plan skills |
| Task 4: Sites and pages API | Done | [task-04-sites-pages-api.md](./task-04-sites-pages-api.md) | Sites, pages & menus CRUD, strict Zod block schemas, `sanitize-html`, tenant quotas |
| Task 4b: Revisions & audit | Done | [task-04b-revisions-and-audit.md](./task-04b-revisions-and-audit.md) | Page revisions (last 20), trash/restore, 30-day purge, audit logs API, tenant JSON export |
| Task 5: Publish and public API | Done | [task-05-publish-and-public-api.md](./task-05-publish-and-public-api.md) | `POST /pages/:id/publish`, public published-only API, `Cache-Control` headers |
| Task 5b: Scheduled publishing | Done | [task-05b-scheduled-publishing.md](./task-05b-scheduled-publishing.md) | Scheduled publishing, signed preview tokens, `sitemap.xml`, `robots.txt` |
| Task 6: Media upload | Done | [task-06-media-upload.md](./task-06-media-upload.md) | Magic-byte validation, Cloudinary adapter, 5 MB limit, tenant storage quota |
| Task 6b: Media improvements | Done | [task-06-media-upload.md](./task-06-media-upload.md) | Folders, alt text updates, responsive resize URLs (combined with Task 6) |
| Task 6b (BE): Forms & templates API | Done | [task-06b-forms-templates-api.md](./task-06b-forms-templates-api.md) | Public form submissions + spam/HMAC IP, tenant submissions, site templates cloning |
| Task 7: Angular shell | Done | [task-07-angular-shell.md](./task-07-angular-shell.md) | Studio design system, `AuthService`, CSRF/401 interceptor, guards, login/invite/reset screens, 12 unit tests |
| Task 8: Admin screens | Done | [task-08-admin-screens.md](./task-08-admin-screens.md) | Block registry, 7 block components, block editor (undo/autosave/revisions), media, menus |
| Task 8b: Forms & templates | Done | [task-08-admin-screens.md](./task-08-admin-screens.md) | Form submissions view, template cloning UI, site theme & settings UI |
| Task 9: Public renderer & SSR | Done | [task-09-public-renderer-ssr.md](./task-09-public-renderer-ssr.md) | `PublicPageComponent`, `RenderMode.Server` SSR routes, dynamic SEO tags, draft preview banner |
| Task 10: Security review | Done | [task-10-security-review.md](./task-10-security-review.md) | Section 18 audit, PG `23505` -> `409` handler, SSR security headers, canonical SEO tag |
| Task 11: Deployment | Partly done (CI/CD workflows ready; awaiting owner Neon/Render/Vercel setup & secrets) | [task-11-deployment.md](./task-11-deployment.md) | `.github/workflows/ci.yml` & `deploy.yml`, credential safety guide |
| Task 12: F-Commerce DB & crypto vault | Done (schema, RLS migration `0005_odd_lionheart.sql` applied on dev DB, AES-256-GCM vault & tests) | [task-12-fc-db-and-vault.md](./task-12-fc-db-and-vault.md) | 9 `fc_*` Drizzle tables with tenant RLS, `env.ts` keys, `crypto.service.ts` AES-256-GCM & webhook hash helpers |
| Task 13: F-Commerce shop, settings & team API | Done | [task-13-fc-shop-and-team-api.md](./task-13-fc-shop-and-team-api.md) | `fc-shop-context.ts`, `/api/v1/fc` shop onboarding, encrypted Steadfast settings, webhook token rotation, team RBAC |
| Task 14: Angular F-Commerce shell & settings UI | Done | [task-14-fc-admin-shell-and-settings.md](./task-14-fc-admin-shell-and-settings.md) | Lazy `/admin/fc/*`, `fcOwnerGuard`, collapsible nav group, onboarding/settings screens, EN/BN i18n, 3 frontend specs |
| Task 15: BD normalizer, AI parser & orders UI | Done | [task-15-fc-ai-parser-and-orders.md](./task-15-fc-ai-parser-and-orders.md) | BD phone/district normalizer, offline-safe AI chat parser, website `form_submissions` bridge, Quick Order & Orders List + Packing Slip |
| Task 16: Steadfast client, risk engine & webhooks | Done | [task-16-fc-steadfast-fraud-and-webhooks.md](./task-16-fc-steadfast-fraud-and-webhooks.md) | Steadfast API client, 3x `401` breaker, 14d risk cache, Red advance/override gate, CSRF-exempt Bearer webhooks, Risk/Advance UI |
| Task 17: COD money tracker, stats & billing | Done | [task-17-fc-finance-team-and-billing.md](./task-17-fc-finance-team-and-billing.md) | Owner COD Money Tracker, Steadfast payout sync, CSV formula guard, moderator stats, bKash/Nagad request & admin approval |
| Task 18: Public COD tools, i18n & workflow | Done | [task-18-fc-public-tools-and-i18n.md](./task-18-fc-public-tools-and-i18n.md) | Public `/fc/calculator`, privacy-safe `/fc/track` + `/api/v1/public/fc/track`, 1:1 EN/BN parity, `.agents/workflows/fcommerce-workflow.md` |
| Task 19: F-Commerce security audit & QA | Done | [task-19-fc-security-audit-and-qa.md](./task-19-fc-security-audit-and-qa.md) | Full F-Commerce security/regression audit (`logger.ts` secret redaction, CSRF/CORS/mass-assignment/`429` tests, all CMS & FC checks green) |
| Task 20: F-Commerce menu permission control | Done | [task-20-fc-menu-permission.md](./task-20-fc-menu-permission.md) | `0006` migration (`fc_menu_enabled` on tenants & users), Admin Give/Hide controls in Workspaces & Team, backend `403` + `fcMenuAccessGuard` |
| Task 21: Full EN/BN i18n translation | Done | [task-21-full-i18n-translation.md](./task-21-full-i18n-translation.md) | 140 matched EN/BN keys in `en.ts` / `bn.ts`, `TranslatePipe` wired across CMS Admin, Auth, Workspaces, SEO, Forms & F-Commerce UI, parity spec |
| Task 22: F-Commerce setup guide & onboarding UX | Done | [task-22-fc-onboarding-guide-and-ux.md](./task-22-fc-onboarding-guide-and-ux.md) | `FCOMMERCE_USER_GUIDE.md`, interactive 4-step setup checklist on `/admin/fc`, 1-click webhook copy/guide, sample chat helper, auth recovery EN/BN i18n |

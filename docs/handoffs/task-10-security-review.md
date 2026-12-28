# Task 10: Security review and hardening, 2026-12-28

- **Status**: done
- **What was built / fixed**:
  - Performed a full Staff Engineer & Section 18 vulnerability audit across `backend/` and `frontend/`.
  - `backend/src/middleware/error-handler.ts` — Mapped PostgreSQL `23505` unique constraint violations to `409 CONFLICT` so concurrent slug/email races never leak internal DB errors or return `500`.
  - `backend/tests/health.test.ts` — Added unit test verifying PostgreSQL `23505` -> `409 CONFLICT` error mapping.
  - `frontend/src/server.ts` — Added baseline HTTP security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`) to the Angular SSR Express server.
  - `frontend/src/app/public/public-page.component.ts` — Added safe `<link rel="canonical">` SEO tag handling validated through `safeImageUrl` (`http(s)` only).
- **Decisions made and why**:
  - **SSR security headers in `frontend/src/server.ts`**: Applied headers directly at the Express SSR layer so deployments on Vercel or any Node host consistently enforce clickjacking and MIME-sniffing protections.
- **Environment variables added or changed**:
  - None.
- **How to run and test it**:
  - Run full verification gate: `npm run lint && npm run test && npm run build && npm run audit`
- **Tests**:
  - Backend: 11 test files, **44/44** tests passing.
  - Frontend: 11 test files, **22/22** tests passing.
  - Lint: 0 errors, 0 warnings across `backend` and `frontend`.
  - Build: backend `tsc` + Angular browser & SSR builds succeed.
  - Audit: 0 high/critical vulnerabilities in `backend` and `frontend`.
- **Security findings** (Section 18 full checklist):
  1. **Broken access control & tenant leaks**: Every tenant-owned route uses `withTenantFilter` + `withTenantTransaction` (`app.current_tenant_id` PostgreSQL `FORCE ROW LEVEL SECURITY`) with `tenantId` from verified JWT cookies only; cross-tenant lookups return `404`.
  2. **Injection**: Drizzle parameterized queries only; zero `sql.raw` or string-concatenated SQL.
  3. **XSS**: `sanitize-html` allowlist on backend `text` blocks and form submissions; Angular `DomSanitizer` (`SecurityContext.HTML`) on frontend; zero `bypassSecurityTrust*`; `safeHref`/`safeImageUrl` block `javascript:`/`data:`.
  4. **CSRF**: Origin/Referer verification + double-submit `X-CSRF-Token` verified via `crypto.timingSafeEqual` on all session state-changing routes.
  5. **Authentication & sessions**: Invite-only onboarding, `argon2id` hashing, 5-attempt lockout, timing-equalized login errors, short-lived JWT access cookies, rotating SHA-256 hashed refresh tokens with reuse revocation, `httpOnly` + `secure` + `sameSite: 'none'` in production, zero `localStorage` tokens.
  6. **File uploads**: Magic-byte detection (JPEG/PNG/GIF/WebP/PDF), SVG blocked, 5 MB file limit, UUID-renamed storage keys, tenant storage quota enforcement.
  7. **Mass assignment & DoS**: `.strict()` Zod schemas on write inputs, pagination capped at `max 100`, 1 MB JSON body limit, 15s PG `statement_timeout`, global & auth/form/upload rate limiters.
  8. **Unique constraint error leak (fixed)**: Added PG `23505` -> `409 CONFLICT` handler in `error-handler.ts`.
  9. **Missing SSR headers (fixed)**: Added security headers middleware in `frontend/src/server.ts`.
- **Known problems and open questions**:
  - Live header scan (`curl -I`) on Render and Vercel will be executed after Task 11 first production deployment.
- **Next task and what it needs from this one**:
  - **Task 11 (Deployment)**: Owner sets up Neon, Render, Vercel, and GitHub repository secrets/vars per Section 16 before triggering `.github/workflows/deploy.yml`.

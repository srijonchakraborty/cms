---
name: staff-engineer
description: >-
  Use this skill to perform a staff-engineer-level code, architecture, security,
  and reliability review and immediately fix any issues found—after completing a
  task, before committing, or when debugging failures in the CMS repository.
---

# Staff Engineer Check & Fix Skill

Follow this runbook systematically whenever checking code quality, reviewing a task before commit, or fixing bugs and regressions.

## 1. Diff & Spec Alignment Check

1. Inspect `git status` and `git diff` for the current branch (`task-N-short-name`).
2. Compare changes against [Website Builder CMS Project Plan.md](../../../Website%20Builder%20CMS%20Project%20Plan.md) (including Section 17 overrides and Section 18 security checks) and the previous task handoff in [docs/handoffs/README.md](../../../docs/handoffs/README.md).
3. Flag and remove dead code, unused variables, leftover `.gitkeep` files in populated folders, or accidental modifications outside task scope.

## 2. Architecture, Multi-Tenancy & Code Quality Check

1. **Layering**: Routes declare middleware/rate limits only; controllers stay thin (validate with Zod, call service, format `{ data }`); business logic lives in services; DB access uses Drizzle repositories/helpers.
2. **Tenant Isolation**: Every query on a tenant-owned table uses `withTenantFilter` / `withTenantTransaction` with `tenantId` from the verified auth context (`req.auth.tenantId`), never from `req.body`, `req.query`, or `req.params`.
3. **Type Safety & Error Handling**: No `any` types; validate inputs/outputs with strict Zod schemas (`.strict()` on POST/PATCH/PUT bodies to block mass assignment); throw `AppError` with consistent codes; never leak stack traces or internal details in production.
4. **DRY & Simplicity**: Extract duplicated logic into focused helpers; keep functions single-purpose with shallow nesting and early returns.

## 3. Security & Reliability Check (Section 18)

1. **Secrets & Logs**: Confirm `.env` is untracked, no secrets/tokens/passwords appear in code, tests, logs, or handoffs, and logger redaction covers sensitive fields.
2. **Auth, Cookies & CSRF**: Confirm `httpOnly` + `secure` + `sameSite` cookie settings, short-lived access tokens, rotating hashed refresh tokens with reuse revocation, `Origin`/`Referer` + `X-CSRF-Token` verification on state-changing routes, and constant-time comparisons (`crypto.timingSafeEqual`).
3. **Resilience**: Confirm DB queries have timeouts and `withDbRetry` handles Neon cold-start transient failures; confirm rate limits are attached to auth, form, and upload endpoints.

## 4. Verification Gate (Must Pass After Every Fix)

Run all four root checks:

```bash
npm run lint
npm run test
npm run build
npm run audit
```

Require:
- `eslint`: 0 errors and 0 warnings across `backend` and `frontend`.
- `vitest` / `ng test`: 100% passing, including negative/security test cases (cross-tenant, CSRF, expired/reused tokens, mass assignment, role limits).
- `build`: clean `tsc` and Angular browser + SSR builds.
- `audit`: 0 high or critical vulnerabilities.

## 5. Fix Loop & Handoff

1. For any bug or security gap found, write or update a regression test that catches it, fix the root cause (never disable a check or relax an assertion), and re-run the Verification Gate.
2. Record findings and fixes under `Security findings` in `docs/handoffs/task-XX-short-name.md` and update `docs/handoffs/README.md`.
3. Commit with a clear conventional commit message (`feat(...)`, `fix(...)`, `chore(...)`, `docs(...)`).

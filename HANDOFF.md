# Handoff Notes

## Task 1: Project setup, 2026-12-28

- **Status**: partly done (all local repository setup, tooling, linting, tests, and builds are complete and passing; external GitHub repository and Neon project require owner action as the agent cannot create accounts or secrets)
- **What was built**:
  - Root workspace configuration: `.gitignore`, `.editorconfig`, `.prettierrc`, `package.json` (unified `lint`, `test`, `build`, `audit`, `dev:backend`, `dev:frontend` scripts), and `.github/workflows/.gitkeep` (ready for Task 11 CI/CD workflows).
  - Backend (`backend/`): Node.js + TypeScript (strict ESM) + Express 5 API scaffold with:
    - `backend/src/config/env.ts` — Zod environment validation (refuses startup on missing/invalid vars, enforces `JWT_SECRET >= 48` chars).
    - `backend/src/utils/logger.ts` — `pino` logger with redaction for auth headers, cookies, passwords, tokens, and secrets.
    - `backend/src/middleware/error-handler.ts` — central `AppError` / `ZodError` handler returning `{ error: { code, message } }` without leaking stack traces in production.
    - `backend/src/app.ts` & `backend/src/server.ts` — Express app with `helmet` (CSP + production HSTS), strict CORS (`FRONTEND_URL` exact match with `credentials: true`), global rate limiter, 1 MB body size limits, `cookie-parser`, and `GET /api/v1/health`.
    - Planned empty directories: `src/db`, `src/modules/{auth,tenants,sites,pages,media,menus}`.
    - `backend/.env.example` with safe placeholder values.
    - Tooling: ESLint 9 flat config (`@typescript-eslint/no-explicit-any: error`, `no-console: error`, `eslint-plugin-security`), Vitest 5 + Supertest, Drizzle ORM (`drizzle-orm` + `drizzle-kit` + `pg`).
    - Tests: `backend/tests/env.test.ts` and `backend/tests/health.test.ts`.
  - Frontend (`frontend/`): Angular 22.3 standalone workspace with SSR (`@angular/ssr`), SCSS, Angular Router, and Vitest unit testing:
    - Planned directories: `src/app/{core,shared,admin,blocks,public}`.
    - Environment files: `src/environments/environment.ts` (production) and `src/environments/environment.development.ts` (development, wired via `angular.json` `fileReplacements`), holding only the public `apiBaseUrl`.
    - Tooling: ESLint flat config with `typescript-eslint` (`no-explicit-any: error`) and `eslint-plugin-security`.
- **Decisions made and why**:
  - **ORM**: Selected **Drizzle ORM** (`drizzle-orm` + `drizzle-kit` + `pg`) for strict TypeScript safety, native parameterized queries, clean JSONB support, and portability across Neon and any standard PostgreSQL server without vendor lock-in.
  - **Backend testing**: Selected **Vitest + Supertest** (matching Angular 22's built-in Vitest test runner for consistent tooling across the repo).
  - **Git branching**: Initialized `main` with `.gitignore` and the project plan first so `.env` was ignored before any code commit, then created branch `task-1-project-setup`.
- **Environment variables added or changed**:
  - Defined in `backend/.env.example`: `NODE_ENV`, `PORT`, `DATABASE_URL` (Neon pooled), `DATABASE_URL_DIRECT` (Neon direct for migrations), `JWT_SECRET`, `JWT_EXPIRES_IN`, `REFRESH_TOKEN_EXPIRES_IN`, `COOKIE_DOMAIN`, `FRONTEND_URL`, `CLOUDINARY_URL`.
  - Frontend public config in `frontend/src/environments/environment.ts` and `environment.development.ts`: `production`, `apiBaseUrl`.
- **How to run and test it**:
  - Lint all: `npm run lint`
  - Test all: `npm run test`
  - Build all: `npm run build`
  - Security audit: `npm run audit`
  - Dev servers: `npm run dev:backend` (requires local `backend/.env` copied from `backend/.env.example`) and `npm run dev:frontend`
- **Tests**:
  - Backend: 2 test files, 7/7 tests passing (`env.test.ts`, `health.test.ts`).
  - Frontend: 1 test file, 2/2 tests passing (`app.spec.ts`).
  - Lint and production builds (including Angular SSR) pass with 0 errors and 0 warnings.
- **Security findings**:
  - Initial `npm audit` on `backend` flagged 2 critical (`tinypool` via `vitest@3`) and 2 high (`drizzle-orm <0.45.2` SQL identifier escaping, `zod <4.6.6` memory exhaustion) vulnerabilities.
  - **Fixed immediately**: upgraded `drizzle-orm` to `^0.45.4`, `zod` to `^4.6.7`, `vitest` and `@vitest/coverage-v8` to `^5.1.2`, and `drizzle-kit` to `^0.31.11`.
  - Re-ran `npm run audit` (`--audit-level=high`): 0 high/critical findings in both `backend` and `frontend`. (Remaining 4 moderate findings in `backend` are dev-only `esbuild` transitive dependencies inside `drizzle-kit` CLI.)
  - Verified no secrets are present in code or git history, `.env` is gitignored, CORS rejects non-`FRONTEND_URL` origins, Helmet CSP is active, and pino redacts credentials/tokens.
- **Known problems and open questions**:
  - **Owner action needed before Task 2**:
    1. Create the GitHub repository and push `main` and `task-1-project-setup` (optional for local Task 2, required before CI/deploy).
    2. Create a free **Neon** PostgreSQL project with a `main` branch (production) and a `dev` branch (development/testing), then copy `backend/.env.example` to `backend/.env` locally and set `DATABASE_URL` (pooled dev branch) and `DATABASE_URL_DIRECT` (direct dev branch) plus a local random 48+ char `JWT_SECRET`. Never paste secrets in chat.
- **Next task and what it needs from this one**:
  - **Task 2 (Database)**: Needs the `backend/src/db` folder, Drizzle ORM (`drizzle-orm`, `drizzle-kit`, `pg`) already installed, and a working dev `DATABASE_URL` / `DATABASE_URL_DIRECT` in local `backend/.env` to generate and run migrations and seed data (including Section 17 tables: `refresh_tokens`, `page_revisions`, `form_submissions`, `domains`, `audit_logs`, `site_templates`, `password_resets`, soft-delete columns, and tenant-scoped helper / RLS).

# Website Builder CMS — Project Use Guide

A multi-tenant Website Builder CMS built with **Angular 22 (SSR)**, **Node.js + Express + TypeScript**, **Drizzle ORM**, and **PostgreSQL (Neon)**.

---

## 1. Repository Layout

```text
cms/
├── backend/                 # Express + TypeScript API (Node.js)
│   ├── src/
│   │   ├── config/          # Zod-validated environment configuration
│   │   ├── db/              # Drizzle schema, DB client, migrations, seed
│   │   ├── middleware/      # Error handler, auth, RBAC, tenant scoping, CSRF
│   │   ├── modules/         # Feature modules (auth, tenants, sites, pages, media, menus)
│   │   └── utils/           # Logger, hashing, token helpers
│   ├── tests/               # Vitest + Supertest unit & integration tests
│   ├── .env.example         # Safe placeholder environment variables
│   └── .env                 # Local-only secrets (gitignored)
├── frontend/                # Angular 22 standalone + SSR workspace
│   ├── src/
│   │   ├── app/core/        # Auth service, guards, HTTP/CSRF interceptors
│   │   ├── app/shared/      # Reusable UI components, pipes, directives
│   │   ├── app/admin/       # Admin dashboard, site & page editor, media, settings
│   │   ├── app/blocks/      # Standalone block components & block registry
│   │   └── app/public/      # SSR public site renderer
│   └── src/environments/    # Public API base URL config (no secrets)
├── docs/
│   ├── USER_GUIDE.md        # This guide
│   └── handoffs/            # Taskwise handoff notes & status index
├── .github/workflows/       # CI/CD workflows (configured in Task 11)
└── package.json             # Root workspace scripts
```

---

## 2. Prerequisites

- **Node.js**: v20+ (tested on Node v26.15.1)
- **npm**: v10+ (tested on npm 11.21.3)
- **Git**: 2.40+
- **PostgreSQL database**: A free [Neon](https://neon.tech) project (with `main` and `dev` branches) or local PostgreSQL instance.

---

## 3. First-Time Local Setup

### Step 1: Install dependencies

```bash
npm --prefix backend install
npm --prefix frontend install
```

### Step 2: Configure backend environment variables

Copy `backend/.env.example` to `backend/.env` (never commit `backend/.env`):

```bash
cp backend/.env.example backend/.env
```

Fill in the required values in `backend/.env`:

| Variable | Description | Example / Notes |
| --- | --- | --- |
| `NODE_ENV` | Runtime mode | `development`, `test`, or `production` |
| `PORT` | API listen port | `3000` (Render sets this automatically in prod) |
| `DATABASE_URL` | Neon **pooled** connection string | Used by the runtime API server |
| `DATABASE_URL_DIRECT` | Neon **direct** (non-pooled) connection string | Used by `drizzle-kit` migrations |
| `JWT_SECRET` | Random secret (`>= 48` chars) | Generate via `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `JWT_EXPIRES_IN` | Access token lifetime | `15m` |
| `REFRESH_TOKEN_EXPIRES_IN` | Refresh token lifetime | `7d` |
| `COOKIE_DOMAIN` | Cookie domain | `localhost` in dev |
| `FRONTEND_URL` | Exact Angular origin for CORS | `http://localhost:4200` in dev |
| `CLOUDINARY_URL` | Cloudinary connection string | Optional until Task 6 (media upload) |

### Step 3: Push branches to GitHub (first time)

If Git Credential Manager prompts in your terminal, push from your interactive shell:

```bash
git push -u origin main
git push -u origin task-1-project-setup
```

---

## 4. Running the Application Locally

Start the backend API and the Angular frontend in two terminals:

```bash
# Terminal 1: Backend API (http://localhost:3000)
npm run dev:backend

# Terminal 2: Angular Frontend (http://localhost:4200)
npm run dev:frontend
```

Verify the API health endpoint:

```bash
curl http://localhost:3000/api/v1/health
```

Expected response:

```json
{
  "data": {
    "status": "ok",
    "timestamp": "2026-12-28T00:00:00.000Z"
  }
}
```

---

## 5. Quality Checks (Run Before Every Commit / PR)

Run all checks from the repository root:

| Command | What it runs |
| --- | --- |
| `npm run lint` | ESLint (with `eslint-plugin-security` & strict TypeScript) across `backend` and `frontend` |
| `npm run test` | Vitest + Supertest (`backend`) and Vitest + Angular (`frontend`) |
| `npm run build` | TypeScript compilation (`backend`) and Angular browser + SSR build (`frontend`) |
| `npm run audit` | `npm audit --audit-level=high` on both `backend` and `frontend` |

---

## 6. Database Commands (Available Starting Task 2)

Once `backend/.env` has valid `DATABASE_URL` and `DATABASE_URL_DIRECT` values:

- **Generate SQL migrations** from Drizzle schema: `npm --prefix backend run db:generate`
- **Apply migrations** (uses direct URL): `npm --prefix backend run db:migrate`
- **Seed development database** (refuses to run if `NODE_ENV=production`): `npm --prefix backend run db:seed`

---

## 7. Security & Multi-Tenancy Rules

- **Never commit secrets**: `.env` files are gitignored; only `.env.example` with fake placeholders belongs in Git.
- **Strict Tenant Isolation**: Every tenant-owned query filters by `tenant_id` extracted from the verified auth token (never from the request body) and is backed by PostgreSQL Row-Level Security policies.
- **Authentication & CSRF**: Invite-only onboarding by default, Argon2 password hashing, short-lived `httpOnly` access tokens, rotating hashed `refresh_tokens`, and CSRF protection for cross-site cookies.
- **Input & Rich Text**: All API inputs and block props are validated with strict Zod schemas; rich text is sanitized server-side and never injected via raw `innerHTML` in Angular.

---

## 8. Development Workflow & Task Handoffs

- Work one task at a time on a branch named `task-N-short-name`.
- Check [docs/handoffs/README.md](./handoffs/README.md) and the latest task file in `docs/handoffs/` before starting any task.
- A task is complete only when `npm run lint`, `npm run test`, `npm run build`, and `npm run audit` pass and a new taskwise handoff note is added to `docs/handoffs/`.

---

## 9. Deployment, F-Commerce & Credential Setup

- Follow [docs/FCOMMERCE_USER_GUIDE.md](./FCOMMERCE_USER_GUIDE.md) to enable F-Commerce workspace permissions, connect Steadfast keys/webhooks, parse chat orders, manage fraud risk, and reconcile COD payouts.
- Follow [docs/DEPLOYMENT_AND_CREDENTIAL_SETUP_GUIDE.md](./DEPLOYMENT_AND_CREDENTIAL_SETUP_GUIDE.md) step by step when provisioning Neon, Render, Vercel, Cloudinary, and GitHub Secrets.

# Deployment & Credential Setup Guide

This guide walks step by step through configuring **Neon PostgreSQL**, **Render**, **Vercel**, **Cloudinary**, and **GitHub Actions** without exposing secrets in code, commits, logs, or chat.

---

## 1. Credential Safety Rules

1. **Never commit secrets to Git**: `.env` is ignored by [.gitignore](../.gitignore). Only [backend/.env.example](../backend/.env.example) with placeholder values is tracked.
2. **Never paste secrets in chat or screenshots**: Enter database URLs, API keys, JWT secrets, and deploy hooks directly inside each platform's settings UI.
3. **Separate development and production**: Use the Neon `dev` branch and a local `JWT_SECRET` in `backend/.env`; use the Neon `main` branch and freshly generated secrets on Render and GitHub.
4. **Rotate immediately if leaked**: If any secret is accidentally committed or shared, rotate it on the provider right away and update Render / GitHub Secrets.

---

## 2. Master Checklist

| Platform | Item | Where to Store | Secret? |
| --- | --- | --- | --- |
| **Neon (Dev)** | `DATABASE_URL` (Pooled) | Local `backend/.env` | Yes |
| **Neon (Dev)** | `DATABASE_URL_DIRECT` (Direct) | Local `backend/.env` | Yes |
| **Neon (Prod)** | `DATABASE_URL` (Pooled) | Render Environment Variables | Yes |
| **Neon (Prod)** | `DATABASE_URL_DIRECT` (Direct) | GitHub Secret `DATABASE_URL_DIRECT` | Yes |
| **Neon** | `NEON_API_KEY` | GitHub Secret `NEON_API_KEY` | Yes |
| **Neon** | `NEON_PROJECT_ID` | GitHub Secret `NEON_PROJECT_ID` | Private |
| **Render** | `NODE_ENV=production` | Render Environment Variables | No |
| **Render** | `JWT_SECRET` (48+ random chars) | Render Environment Variables | Yes |
| **Render** | `JWT_EXPIRES_IN=15m` | Render Environment Variables | No |
| **Render** | `REFRESH_TOKEN_EXPIRES_IN=7d` | Render Environment Variables | No |
| **Render** | `FRONTEND_URL` (Vercel URL) | Render Environment Variables | No |
| **Render** | `CLOUDINARY_URL` | Render Environment Variables | Yes |
| **Render** | `RENDER_DEPLOY_HOOK_URL` | GitHub Secret `RENDER_DEPLOY_HOOK_URL` | Yes |
| **Vercel** | `VERCEL_TOKEN` | GitHub Secret `VERCEL_TOKEN` | Yes |
| **Vercel** | `VERCEL_ORG_ID` | GitHub Secret `VERCEL_ORG_ID` | Private |
| **Vercel** | `VERCEL_PROJECT_ID` | GitHub Secret `VERCEL_PROJECT_ID` | Private |
| **Bootstrap (Prod)** | `BOOTSTRAP_ADMIN_EMAIL` | GitHub Secret `BOOTSTRAP_ADMIN_EMAIL` | Private |
| **Bootstrap (Prod)** | `BOOTSTRAP_ADMIN_PASSWORD` | GitHub Secret `BOOTSTRAP_ADMIN_PASSWORD` | Yes |
| **Bootstrap (Prod)** | `BOOTSTRAP_DEFAULT_OWNER_EMAIL` | GitHub Secret `BOOTSTRAP_DEFAULT_OWNER_EMAIL` | Private |
| **Bootstrap (Prod)** | `BOOTSTRAP_DEFAULT_OWNER_PASSWORD` | GitHub Secret `BOOTSTRAP_DEFAULT_OWNER_PASSWORD` | Yes |
| **GitHub Vars** | `FRONTEND_URL` (Vercel URL) | GitHub Repository Variables | No |
| **GitHub Vars** | `BACKEND_HEALTH_URL` (`<render-url>/api/v1/health`) | GitHub Repository Variables | No |

---

## 3. Step-by-Step Setup

### Step 1: Neon PostgreSQL

1. Sign in to [neon.tech](https://neon.tech) and create a free project (no credit card required).
2. Confirm you have two branches:
   - `main` — production database
   - `dev` — local development and testing (create `dev` from `main` if not present)
3. Open **Connect** on the **`dev`** branch:
   - Toggle **Connection pooling ON** -> copy into local `backend/.env` as `DATABASE_URL`.
   - Toggle **Connection pooling OFF** -> copy into local `backend/.env` as `DATABASE_URL_DIRECT`.
4. Apply local dev migrations and seed demo data (seed refuses to run when `NODE_ENV=production`):
   ```bash
   npm --prefix backend run db:migrate
   npm --prefix backend run db:seed
   ```
5. Open **Neon -> Account Settings -> API Keys**, create an API key (`NEON_API_KEY`).
6. Open **Neon -> Project Settings -> General**, note the Project ID (`NEON_PROJECT_ID`).
7. Open **Connect** on the **`main`** (production) branch and keep:
   - **Pooled** connection string for Render (`DATABASE_URL`)
   - **Direct** connection string for GitHub Secrets (`DATABASE_URL_DIRECT`)

---

### Step 2: Cloudinary (Media Storage)

1. Sign in to [cloudinary.com](https://cloudinary.com) (free tier).
2. From the dashboard **API Keys / Programmable Media** section, copy your `CLOUDINARY_URL` (`cloudinary://<api_key>:<api_secret>@<cloud_name>`).
3. Keep this ready for Render's `CLOUDINARY_URL` environment variable (and local `backend/.env` when testing real uploads).

---

### Step 3: Render (Backend Express API)

1. Sign in to [render.com](https://render.com) -> **New + -> Web Service** -> connect `srijonchakraborty/cms`.
2. Configure build settings:
   - **Root Directory**: `backend`
   - **Build Command**: `npm ci --include=dev && npm run build` *(must use `npm` with `--include=dev` instead of Render's default `yarn`, because `NODE_ENV=production` otherwise skips TypeScript and `@types/*`)*
   - **Start Command**: `npm run start`
   - **Health Check Path**: `/api/v1/health`
3. Generate a fresh 96-character production `JWT_SECRET` locally (never share or commit it):
   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```
4. Under **Environment**, set:
   - `NODE_ENV` = `production`
   - `DATABASE_URL` = *(Neon `main` branch Pooled URL)*
   - `JWT_SECRET` = *(generated 96-char string)*
   - `JWT_EXPIRES_IN` = `15m`
   - `REFRESH_TOKEN_EXPIRES_IN` = `7d`
   - `FRONTEND_URL` = `http://localhost:4200` *(update to exact Vercel URL after Step 4)*
   - `CLOUDINARY_URL` = *(from Step 2)*
5. Under **Settings**:
   - Set **Auto-Deploy** to **Off** so deploys only happen through [.github/workflows/deploy.yml](../.github/workflows/deploy.yml) after tests and migrations pass.
   - Copy the **Deploy Hook URL** (`RENDER_DEPLOY_HOOK_URL`).
6. Note the **public Render service URL** at the top of the page (e.g., `https://cms-api-xxxx.onrender.com`).

---

### Step 4: Vercel (Frontend Angular SSR)

1. Sign in to [vercel.com](https://vercel.com) -> **Add New -> Project** -> import `srijonchakraborty/cms`.
2. Configure project settings:
   - **Root Directory**: `frontend`
   - **Framework Preset**: `Angular`
   - **Build Command**: `npm run build`
3. Under **Project Settings -> Git**, turn off automatic production Git deploys so GitHub Actions controls production releases.
4. Under **Project Settings -> General**, copy **Project ID** (`VERCEL_PROJECT_ID`).
5. Under **Account / Team Settings -> General**, copy **Org / Team ID** (`VERCEL_ORG_ID`).
6. Under **Account Settings -> Tokens**, create a token (`VERCEL_TOKEN`).
7. Update [frontend/src/environments/environment.ts](../frontend/src/environments/environment.ts) `apiBaseUrl` to `<your-render-url>/api/v1` and push to `main`.
8. Copy your **public Vercel URL** (e.g., `https://cms-xxxx.vercel.app`, no trailing slash) and update `FRONTEND_URL` in **Render -> Environment**.

---

### Step 5: GitHub Secrets, Variables & Production Environment

In `https://github.com/srijonchakraborty/cms` -> **Settings -> Secrets and variables -> Actions**:

1. **Secrets** (7 required + 4 optional bootstrap secrets for initial production logins):
   - `NEON_API_KEY`
   - `NEON_PROJECT_ID`
   - `DATABASE_URL_DIRECT` *(Neon `main` branch Direct URL)*
   - `RENDER_DEPLOY_HOOK_URL`
   - `VERCEL_TOKEN`
   - `VERCEL_ORG_ID`
   - `VERCEL_PROJECT_ID`
   - `BOOTSTRAP_ADMIN_EMAIL` *(initial `platform_admin` login email)*
   - `BOOTSTRAP_ADMIN_PASSWORD` *(initial `platform_admin` password: min 12 chars, upper/lower/number)*
   - `BOOTSTRAP_DEFAULT_OWNER_EMAIL` *(initial default workspace `owner` login email)*
   - `BOOTSTRAP_DEFAULT_OWNER_PASSWORD` *(initial default workspace `owner` password: min 12 chars, upper/lower/number)*
2. **Variables** (2 required URLs + 2 optional bootstrap workspace labels):
   - `FRONTEND_URL` = `https://<your-vercel-app>.vercel.app`
   - `BACKEND_HEALTH_URL` = `https://<your-render-service>.onrender.com/api/v1/health`
   - `BOOTSTRAP_DEFAULT_TENANT_SLUG` *(optional, defaults to `default-workspace`)*
   - `BOOTSTRAP_DEFAULT_TENANT_NAME` *(optional, defaults to `Default Workspace`)*
3. Under **Settings -> Environments**, create an environment named **`production`** (add yourself as a required reviewer if available on your GitHub plan).

---

## 4. Running a Production Deployment

1. Open **GitHub -> Actions -> Deploy Production -> Run workflow**.
2. [.github/workflows/deploy.yml](../.github/workflows/deploy.yml) runs in order:
   1. `lint`, `test`, `build`, and `npm audit`
   2. Production Drizzle migrations on Neon (`DATABASE_URL_DIRECT`)
   3. Render backend deploy via `RENDER_DEPLOY_HOOK_URL`
   4. Vercel Angular SSR production deploy via Vercel CLI
   5. Health smoke check against `BACKEND_HEALTH_URL`

---

## 5. Post-Deployment Verification Checklist

- Visit `<BACKEND_HEALTH_URL>` and verify HTTP `200` with `{ "data": { "status": "ok" } }`.
- Check security headers (`curl -I <your-render-url>/api/v1/health` and `curl -I <your-vercel-url>`).
- Sign in on the live admin panel, create a page, add a block, publish it, and open `/sites/<slug>/<pageSlug>`.
- Confirm `httpOnly`, `secure`, `sameSite=none` cookies and `X-CSRF-Token` work across your Vercel and Render domains.
- Confirm no secret appears in browser DevTools Network/Source tabs or CI logs.

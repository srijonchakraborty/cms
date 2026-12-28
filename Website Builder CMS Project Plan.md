# Website Builder CMS Project Plan

This plan is written so that any AI agent can build, test and deploy the application step by step. Read it fully before starting. Work one task at a time and write a handoff note after each task.

## 1. Product Overview

A multi-tenant website builder CMS. Clients log in to a control panel and design their own websites from pages made of blocks. Each client sees only their own data. Published sites are shown to the public on a subdomain or a path.

### Goals

- Clients can create sites, pages and blocks without writing code.
- One app and one database serve many clients, separated by site and tenant IDs.
- Free deployment without a credit card: Angular on Vercel, Node API on Render, PostgreSQL on Neon.
- Easy to move the backend to a real server later, by changing environment variables only.

### Non-goals for version one

- Custom domains per client (later).
- Payments and subscriptions.
- Comments, multi-language, revision history.

## 2. Architecture

Angular admin panel and public renderer, hosted on Vercel, call the Node.js API hosted on Render. The API is the only thing that talks to the Neon PostgreSQL database. The browser never connects to the database.

Sites are reached by path in development, such as /sites/clientname, and by subdomain later, such as clientname.yourapp.com.

### Known limits of the free tier

- Render free web services sleep after about 15 minutes without traffic. The first request afterwards takes a few seconds. Accepted for development.
- Vercel free plan may need your own domain for wildcard subdomains. Use path-based sites until then.

## 3. Tech Stack

- Frontend: Angular (latest stable), Angular Router, Reactive Forms, Angular SSR for public pages.
- Backend: Node.js (LTS) with TypeScript and Express. NestJS is acceptable if the agent prefers structure. Do not use anything specific to Render.
- Database: Neon PostgreSQL, with JSONB for page content.
- ORM and migrations: Drizzle ORM or Prisma. Pick one and keep it.
- Validation: Zod on every API input.
- Auth: JWT access token in an httpOnly secure cookie, passwords hashed with argon2 or bcrypt.
- File storage: Cloudinary or Cloudflare R2 free tier. Only the file URL is stored in the database.
- Testing: Jest or Vitest and Supertest for the backend, Jasmine with Karma or Jest for Angular, Playwright for a few end-to-end checks.

## 4. Entities

- Tenant: a client account that owns sites and users.
- User: a person who logs in. Belongs to one tenant. Role is owner, editor or platform admin.
- Site: one website owned by a tenant. Has a slug, a title, a theme and a published flag.
- Page: one page of a site. Has a slug, a title, SEO fields, a status and an ordered list of blocks.
- Block: one building piece on a page, such as hero, text, image, gallery, contact form or footer. Content is stored as JSON.
- Media: an uploaded file with its URL, type and size, owned by a site.
- Menu: a navigation menu for a site, with ordered items that point to pages or links.
- Theme settings: colours, fonts and logo for a site, stored as JSON on the site.

## 5. Database Schema

All tables use UUID primary keys and created\_at and updated\_at timestamps. Every tenant-owned table carries tenant\_id, and every query must filter by it.

### tenants

- id, name, slug (unique), created\_at, updated\_at

### users

- id, tenant\_id (foreign key), email (unique), password\_hash, role (owner, editor, platform\_admin), is\_active, last\_login\_at, created\_at, updated\_at

### sites

- id, tenant\_id, slug (unique), title, theme (JSONB), is\_published, created\_at, updated\_at

### pages

- id, tenant\_id, site\_id, slug, title, seo\_title, seo\_description, status (draft or published), sort\_order, blocks (JSONB array), published\_blocks (JSONB array), published\_at, created\_at, updated\_at
- Unique on site\_id and slug.

### media

- id, tenant\_id, site\_id, url, public\_id, mime\_type, size\_bytes, created\_at

### menus

- id, tenant\_id, site\_id, name, items (JSONB array), created\_at, updated\_at

### refresh\_tokens (optional)

- id, user\_id, token\_hash, expires\_at, revoked\_at

### Indexes

- users(email), sites(slug), pages(site\_id, slug), and tenant\_id on every tenant table.

### Block JSON shape

Each block is an object with an id, a type, and a props object. Example types: hero, text, image, gallery, button, contact\_form, footer. The API validates props per type with Zod, and the renderer maps each type to an Angular component.

## 6. Backend Setup

The backend is a Node.js and TypeScript Express API. It has no Render-specific code, so it runs the same on any server.

### Folder structure

- backend/src/config: environment loading and validation with Zod. The app refuses to start if a variable is missing.
- backend/src/db: database client, schema and migrations.
- backend/src/modules: one folder per feature, each with routes, controller, service and schema files. Modules are auth, tenants, sites, pages, media and menus.
- backend/src/middleware: authentication, role check, tenant scoping, validation, rate limit, error handler.
- backend/src/utils: logger, password hashing, token helpers.
- backend/tests: unit and integration tests.

### Environment variables

- DATABASE\_URL: the Neon connection string.
- JWT\_SECRET: a long random string.
- JWT\_EXPIRES\_IN: for example 15m.
- COOKIE\_DOMAIN and NODE\_ENV.
- FRONTEND\_URL: the exact Vercel URL, used for CORS.
- CLOUDINARY\_URL or the R2 keys.
- PORT: Render sets this itself.

A .env.example file with fake values is committed. The real .env is listed in .gitignore before the first commit.

### API routes

All routes start with /api/v1.

| Area | Routes | Access |
| --- | --- | --- |
| Auth | POST /auth/register, POST /auth/login, POST /auth/logout, GET /auth/me | Public except me |
| Sites | GET, POST /sites, GET, PATCH, DELETE /sites/:id | Logged in, own tenant |
| Pages | GET, POST /sites/:id/pages, GET, PATCH, DELETE /pages/:id | Logged in, own tenant |
| Publish | POST /pages/:id/publish | Owner or editor |
| Media | POST /sites/:id/media, DELETE /media/:id | Logged in, own tenant |
| Menus | GET, PUT /sites/:id/menus | Logged in, own tenant |
| Public | GET /public/sites/:slug, GET /public/sites/:slug/pages/:pageSlug | Public, published only |
| Health | GET /health | Public |

### Backend rules

- Every handler validates input with Zod before doing anything.
- Every query on a tenant table filters by the tenant\_id taken from the logged-in user, never from the request body.
- Controllers stay thin. Business logic lives in services.
- Errors go through one error handler that never leaks stack traces in production.
- Public routes return only published content.

## 7. Frontend Setup

The frontend is one Angular workspace with two areas: the admin panel and the public site renderer.

### Folder structure

- src/app/core: auth service, HTTP interceptor, route guards, API base URL read from one environment file.
- src/app/shared: reusable UI pieces, pipes and directives.
- src/app/admin: login, dashboard, site list, page editor, media library, menu editor, theme settings.
- src/app/blocks: one standalone component per block type, plus a registry that maps type names to components.
- src/app/public: the renderer that loads a published page and draws its blocks.

### Frontend rules

- Standalone components, strict TypeScript, lazy-loaded routes.
- The API URL lives in one environment file only.
- No secrets in Angular code. Everything in the browser is public.
- Auth uses the httpOnly cookie. Never store tokens in localStorage.
- A route guard protects every admin route. The server still checks permissions on every call.
- Rich text is sanitised before it is rendered.
- Public pages use Angular SSR so search engines can read them.

### Page editor behaviour

- The editor shows an ordered list of blocks with add, edit, reorder and delete.
- Saving writes to blocks. Publishing copies blocks into published\_blocks, so edits never show on the live site until published.

## 8. Workflow

The agent works on one task at a time, in the order below. A task is finished only when its tests pass and its handoff note is written.

1. Task 1, Project setup: repositories, tooling, linting, Neon project, environment files.
2. Task 2, Database: schema, migrations, seed data.
3. Task 3, Auth: register, login, logout, me, roles.
4. Task 4, Sites and pages API: CRUD with tenant scoping.
5. Task 5, Publish and public API.
6. Task 6, Media upload.
7. Task 7, Angular shell: routing, login screen, guards, interceptor.
8. Task 8, Site and page screens, and the block editor.
9. Task 9, Public renderer and SSR.
10. Task 10, Security review and hardening.
11. Task 11, Deployment to Neon, Render and Vercel.

### Git rules

- One branch per task, named task-N-short-name.
- Small commits with clear messages.
- Never commit secrets, build output or node\_modules.

## 9. Agent Skills

Each skill is a short rulebook an agent follows when working in that area.

### Backend skill

- Use TypeScript in strict mode. No any types.
- Structure every feature as routes, controller, service and schema.
- Validate all input and output shapes with Zod.
- Read tenant\_id and role from the verified token only.
- Use parameterised queries through the ORM. Never build SQL by joining strings.
- Return consistent JSON: a data field on success, and an error object with a code and message on failure.
- Log with a logger, never print secrets.
- Write a unit test for every service function and an integration test for every route.

### Frontend skill

- Use Angular standalone components, signals and typed reactive forms.
- Keep components small. Put API calls in services, never in components.
- Lazy-load every feature route.
- Handle loading, empty and error states on every screen.
- Make screens responsive and keyboard accessible, with labels on every input.
- Never bypass Angular sanitisation. Do not use innerHTML with raw user content.
- Write a test for every service and every guard, and for components that hold logic.

### Database skill

- Change the schema only through migration files, never by editing the live database by hand.
- Every migration has a clear name and can be applied to an empty database from the start.
- Every tenant table has tenant\_id, a foreign key and an index.
- Use JSONB only for block content and theme settings. Use normal columns for everything you filter or sort by.
- Use the Neon pooled connection string for the API and the direct string for migrations.
- Seed script creates one demo tenant, one owner user, one site and one page.
- Never run destructive commands against the production branch. Use a Neon branch for testing risky changes.

## 10. Security Guardrails

These rules are not optional. An agent must stop and report if a task would break one.

### Secrets

- No secret in code, in Angular, in tests, in logs or in git history.
- Secrets live only in environment variables on Render and Vercel, and in a local .env file that git ignores.
- If a secret is ever committed, treat it as leaked: rotate it at once.

### Authentication and access

- Hash passwords with argon2 or bcrypt. Never store them in plain text.
- Tokens go in httpOnly, secure, sameSite cookies. Access tokens are short-lived.
- Rate-limit login and register routes.
- Check role and tenant on the server for every request. Hiding a button in Angular is not security.
- Return the same error for a wrong email and a wrong password.

### Data and input

- Validate and limit the size of all input.
- Sanitise rich text before saving and before rendering.
- Check uploaded files by type and size, and rename them. Never trust the file name.
- Never return password hashes or internal fields in API responses.

### Network

- CORS allows only the exact FRONTEND\_URL, not a star.
- Use Helmet for security headers.
- HTTPS only. Vercel and Render provide it.
- Keep dependencies updated and run npm audit before each release.

### Multi-tenant isolation

- A user from tenant A must get a not-found response for any tenant B record.
- Every integration test for a tenant route includes a cross-tenant attempt that must fail.

## 11. Unit Testing Setup

### Backend

- Tools: Vitest or Jest, with Supertest for routes.
- Test database: a separate Neon branch, or a local PostgreSQL container, never the production data.
- Each test file resets its data, so tests do not depend on each other.
- Mock only outside services such as Cloudinary.
- Must-have tests: register and login, wrong password, expired token, role limits, cross-tenant access blocked, page create and publish, public route hides drafts.
- Target at least 80 percent coverage on services.

### Frontend

- Tools: Jest or Karma with Jasmine for unit tests, Playwright for end-to-end.
- Must-have tests: auth guard redirects when logged out, interceptor handles a 401, block registry returns the right component, page editor add and reorder, public renderer shows only published blocks.
- Playwright smoke test: log in, create a page, add a block, publish, open the public page.

### Commands

- npm run lint, npm run test and npm run build must all pass before a task is marked done.
- A pipeline on GitHub Actions runs these three commands on every pull request.

## 12. Handoff Notes

After every task the agent writes a taskwise handoff note in `docs/handoffs/` (for example, `docs/handoffs/task-01-project-setup.md`, `docs/handoffs/task-02-database.md`, `docs/handoffs/task-03b-accounts.md`) and updates the index table in `docs/handoffs/README.md`. The next agent reads `docs/handoffs/README.md` and the latest task handoff file first, then this plan.

### Handoff template

```markdown
## Task N: name, date

- Status: done, partly done or blocked
- What was built: short list of files and features
- Decisions made and why
- Environment variables added or changed
- How to run and test it: exact commands
- Tests: what passes, coverage, anything skipped
- Known problems and open questions
- Next task and what it needs from this one
```

### Handoff by task

| Task | Hands off to the next agent |
| --- | --- |
| 1 Project setup | Repository layout, scripts, linting rules, the empty Neon project and where its connection strings are stored |
| 2 Database | Final schema, migration commands, seed command, the demo login |
| 3 Auth | Cookie and token settings, role names, the auth middleware names, test users |
| 4 Sites and pages API | Route list, the tenant scoping helper, Zod block schemas, example requests |
| 5 Publish and public API | How publishing copies blocks, which public routes exist, caching decisions |
| 6 Media upload | Storage provider, size and type limits, the media record shape |
| 7 Angular shell | Route map, guard and interceptor behaviour, the API URL file |
| 8 Admin screens | Block editor design, the block registry, how to add a new block type |
| 9 Public renderer | SSR setup, how a site is found by slug, SEO tags handled |
| 10 Security review | Checklist results, fixes made, anything accepted as a known risk |
| 11 Deployment | Live URLs, where each variable is set, rollback steps |

### Adding a new block type

1. Add its Zod props schema in the backend.
2. Add its Angular block component and register it in the block registry.
3. Add its editor form in the admin panel.
4. Add tests for the schema and the component.

## 13. Deployment

### Neon database

1. Create a free Neon project. No credit card is needed.
2. Create a main branch for production and a dev branch for testing.
3. Copy the pooled connection string for the API and the direct one for migrations.
4. Run the migration command against the right branch, then the seed on dev only.

### Render backend

1. Create a Render account with GitHub and add a new web service from the repository, with the root directory set to the backend folder.
2. Build command: npm install and npm run build. Start command: npm run start.
3. Add every environment variable from the list in the Backend Setup section. Set FRONTEND\_URL after Vercel gives its address.
4. Set the health check path to /api/v1/health.
5. Note that the free service sleeps after about 15 minutes of no traffic and wakes on the next request.

### Vercel frontend

1. Import the same repository into Vercel, with the root directory set to the Angular folder.
2. Framework preset: Angular. Build command: npm run build.
3. Set the API base URL to the Render address in the production environment file or a Vercel variable.
4. Deploy, then copy the Vercel address back into FRONTEND\_URL on Render and redeploy the backend.
5. If Angular routes show a not-found page on refresh, add a rewrite rule that sends all paths to the index page.

### After deployment checklist

- Log in on the live site and create a page.
- Publish it and open the public address.
- Confirm cookies work between the two domains. If they do not, check sameSite, secure and CORS settings.
- Confirm no secret appears in the browser network tab or the page source.
- Write the final handoff note with the live addresses.

### Moving to a real server later

- Deploy the same backend code to the new server.
- Copy the environment variables across and change DATABASE\_URL only if the database also moves.
- Change the API base URL in the frontend, redeploy, and update FRONTEND\_URL.
- No code changes should be needed. If one is, record it in the handoff note.

## 14. Instructions for the AI Agent

- Read this whole plan, `docs/handoffs/README.md`, and the latest task handoff file in `docs/handoffs/` before starting.
- Do one task at a time, in order. Do not start a task until the one before it passes lint, tests and build.
- Follow the skill rules for the area you are working in, and the security guardrails always.
- If something in this plan is unclear or a guardrail would be broken, stop and ask the owner instead of guessing.
- Never ask the owner to paste secrets into chat. Ask them to set the variable on the platform.
- Finish every task with a handoff note.

## 15. Deployment Pipeline

The recommended pipeline is GitHub Actions. It is free for the repository, it keeps all secrets in one place, and it lets the tests decide whether anything is deployed. Vercel’s and Render’s own automatic deploys are switched off, so nothing goes live unless the pipeline passes.

### Pipeline flow

1. A pull request opens. GitHub Actions runs lint, tests and build for the backend and the frontend.
2. Neon: a temporary database branch is created for the pull request, migrations run on it, and the branch is deleted afterwards.
3. The pull request is merged into main only when every check is green.
4. On merge, the pipeline applies migrations to the production Neon branch first.
5. Then it calls the Render deploy hook, so the backend updates.
6. Then it deploys the frontend to Vercel with the Vercel command line tool.
7. Last, a smoke check calls the health route and reports the result.

Migrations always run before the new backend starts, so the code never meets a missing column.

### How each service connects to the code base

| Service | How it is connected | What the pipeline needs |
| --- | --- | --- |
| Neon | Neon’s official GitHub Actions create and delete test branches. Migrations run from the pipeline with the direct connection string. | NEON\_API\_KEY, NEON\_PROJECT\_ID, DATABASE\_URL\_DIRECT |
| Render | A deploy hook is a private URL. Calling it starts a deploy of the latest commit. Turn off Render’s auto-deploy so only the hook starts deploys. | RENDER\_DEPLOY\_HOOK\_URL |
| Vercel | The Vercel command line tool deploys from the pipeline. Turn off Vercel’s automatic Git deploys for production. | VERCEL\_TOKEN, VERCEL\_ORG\_ID, VERCEL\_PROJECT\_ID |

All of these are saved as GitHub repository secrets, under Settings, Secrets and variables, Actions. They are never written in the workflow file or the code.

### Why not the simple automatic deploys

- Vercel’s own Git integration and Render’s auto-deploy both start a deploy as soon as code is pushed, even when tests fail.
- A pipeline-controlled deploy runs tests first, then migrations, then the backend, then the frontend, in a fixed order.
- The simple automatic route is still acceptable for the very first test deploy, before the pipeline exists.

### Workflow files

- .github/workflows/ci.yml runs on every pull request: install, lint, test, build, and the Neon test branch with migrations.
- .github/workflows/deploy.yml runs on merge to main: migrate production, call the Render hook, deploy to Vercel, then the smoke check.
- Both files read secrets only from the GitHub secrets store.

### Environments and approval

- Two environments: preview for pull requests and production for main.
- The production environment in GitHub is set to require a manual approval from the owner before the deploy job runs. This is the owner’s permission gate for every release.
- Free plan note: required reviewers on environments work for public repositories, and for private repositories on paid GitHub plans. If the repository is private on a free plan, use the fallback below.
- Fallback: the deploy workflow starts only from a manual run button (workflow dispatch), so the owner presses it when ready.

### Permission and setup checklist for the agent

The agent cannot create accounts or read secrets. Before deployment, it must ask the owner to do the following, one item at a time, and wait for confirmation.

1. Create the GitHub repository and push the code.
2. Create the Neon project, then create an API key in Neon settings and note the project ID.
3. Create the Render web service, turn off auto-deploy, and copy the deploy hook URL.
4. Create the Vercel project, turn off automatic production deploys, and create an access token. Note the organisation ID and project ID.
5. Add all values as GitHub repository secrets. The owner types them in the settings page, never in chat.
6. Set the production environment approval, or choose the manual run fallback.
7. Approve the first production release.

At each step, the agent states what it is about to do, what it will change, and asks for a yes before running any command that touches production.

### Pipeline guardrails

- Production database migrations only run from the pipeline, never from a laptop.
- Migrations must be reversible or backed by a Neon restore point. Create a Neon branch backup before any risky migration.
- Deploy jobs never print secrets. Logs are checked for leaked values.
- If the smoke check fails, the pipeline stops, reports the failure, and the agent asks the owner whether to roll back. Render and Vercel both keep earlier deploys that can be restored from their dashboards.
- Add the pipeline results and the workflow file locations to the handoff note for Task 11.

### Updates to earlier sections

- Task 1 also creates the GitHub repository settings and the empty workflow folder.
- Task 11 is the pipeline build and the first approved release, following this section instead of manual dashboard deploys.
- The deployment steps in section 13 describe what each platform needs. Where they differ from this section, this section wins.

## 16. Credential Setup Guide for the Owner

When the code is finished and ready to deploy, the agent must stop and guide the owner through setting every credential by hand. The agent never asks the owner to paste a secret into chat, never reads a secret, and never guesses a value. The owner types each value directly into the platform settings page named below.

### Agent instructions

1. Say that the code is ready and that the next step needs the owner’s credentials.
2. Go through the platforms in this order: Neon, then Render, then Vercel, then GitHub.
3. For each value, tell the owner four things: what it is called, where to find it, where to put it, and whether it is secret.
4. Give one value at a time and wait for the owner to say it is done.
5. When a platform is finished, run a safe check that does not print the secret, and report the result.
6. After all four platforms are done, ask for permission before the first production deploy.

### Neon credentials

| Value | Where to find it | Where to put it | Secret |
| --- | --- | --- | --- |
| Pooled connection string | Neon console, project dashboard, Connect button, choose the pooled option | Render environment variable DATABASE\_URL, and the local .env file | Yes |
| Direct connection string | Same Connect screen, with pooling switched off | GitHub secret DATABASE\_URL\_DIRECT, used for migrations | Yes |
| Neon API key | Neon console, account settings, API keys, create a key | GitHub secret NEON\_API\_KEY | Yes |
| Project ID | Neon console, project settings, general | GitHub secret NEON\_PROJECT\_ID | No, but keep it private |

The connection string already contains the database username, the password and the host. The owner does not need to enter them separately. If the code needs them split, the agent asks the owner to copy them from the same Connect screen.

### Render credentials

| Value | Where to find it | Where to put it | Secret |
| --- | --- | --- | --- |
| Environment variables | Render dashboard, the web service, Environment tab | Add DATABASE\_URL, JWT\_SECRET, JWT\_EXPIRES\_IN, FRONTEND\_URL, NODE\_ENV and the storage keys here | Yes, except NODE\_ENV |
| JWT secret | The owner generates a long random string, at least 48 characters | Render environment variable JWT\_SECRET | Yes |
| Deploy hook URL | Render dashboard, the web service, Settings, Deploy Hook | GitHub secret RENDER\_DEPLOY\_HOOK\_URL | Yes |
| Auto-deploy setting | Render dashboard, the web service, Settings | Set to off, so only the pipeline deploys | No |

### Vercel credentials

| Value | Where to find it | Where to put it | Secret |
| --- | --- | --- | --- |
| Access token | Vercel dashboard, account settings, Tokens, create a token | GitHub secret VERCEL\_TOKEN | Yes |
| Organisation ID | Vercel project settings, general, or the project.json file created by the Vercel link command | GitHub secret VERCEL\_ORG\_ID | No, but keep it private |
| Project ID | Vercel project settings, general | GitHub secret VERCEL\_PROJECT\_ID | No, but keep it private |
| API base URL | The Render service address, shown at the top of the Render service page | Vercel project, Environment Variables, or the Angular production environment file | No, it is public |

### GitHub credentials

| Value | Where to find it | Where to put it | Secret |
| --- | --- | --- | --- |
| Repository secrets | GitHub repository, Settings, Secrets and variables, Actions, New repository secret | Add every GitHub secret named in the tables above, one by one | Yes |
| Production environment | GitHub repository, Settings, Environments, New environment named production | Add required reviewers, or use the manual run fallback from section 15 | No |

### Last steps after the credentials are set

1. The owner copies the Vercel address into the Render variable FRONTEND\_URL, and the Render address into the Vercel API base URL.
2. The agent asks for permission, then runs the deploy workflow.
3. The agent runs the smoke check on the health route and the login flow, and reports the result in plain words.
4. The agent writes the final handoff note with the live addresses, and a list of which credentials were set where, without any secret values.

### Credential safety rules

- If the owner pastes a secret into chat by mistake, the agent tells them to rotate it at once on that platform and set the new one in the settings page.
- The agent never writes secrets into the plan, the handoff note, logs, commits or test files.
- Use separate values for development and production. Never reuse the production database string on a laptop.
- Review all stored credentials every few months and rotate any that are old.

## 17. Review Corrections and Added Features

This section comes from a full review of the plan. Where it differs from an earlier section, this section wins. The agent applies these changes in the task named beside each one.

### Corrections to earlier sections

| Issue found | Correction | Task |
| --- | --- | --- |
| Public registration (POST /auth/register) would let anyone create a tenant and fill the database | Replace it with a controlled sign-up. Either the platform admin creates tenants and invites the owner by email, or sign-up needs email verification, a rate limit and a captcha. Default: invite only. | 3 |
| Cookies between a Vercel domain and a Render domain are cross-site, so sameSite lax cookies will not be sent | Use sameSite none with secure, add CSRF protection (section 18), and keep CORS credentials on for the exact frontend URL. Better: put the API behind the same parent domain once a custom domain exists. | 3 |
| The wording “JWT in a cookie” has no way to log a user out everywhere or revoke access | Use a short access token and a rotating refresh token stored hashed in refresh\_tokens. Make that table required, not optional. Logout revokes it. | 3 |
| Tenant isolation depends on every developer remembering a filter | Add a central tenant-scoped query helper. Also turn on PostgreSQL row-level security for tenant tables as a second layer if the ORM allows it. | 2 and 4 |
| Public pages called the Render API, which sleeps on the free plan, so client websites would load slowly | Cache published pages. The Angular server renderer caches responses, and the API sends cache headers. Add a free uptime ping to the health route to keep Render awake during real use. | 5 and 9 |
| Block props and site themes could contain script or style injection | Validate every block type with a strict Zod schema, reject unknown fields, and sanitise rich text and any custom code fields. Custom script blocks are not allowed in version one. | 4 |
| Seed data and test users could reach production | The seed command refuses to run when NODE\_ENV is production. | 2 |
| Free Neon projects scale to zero, so the first query can be slow | Set sensible connection timeouts and retry once on a connection error. | 2 |

### Features added for the CMS

- Roles and permissions: platform admin, tenant owner, editor and viewer, with a permission table that the agent documents once in the handoff note.
- User management: the owner invites, deactivates and removes users in their own tenant.
- Site templates: a few starter templates a client can pick when creating a site. A template is a ready set of pages and blocks stored as JSON.
- Page SEO: title, description, social share image, canonical address and a generated sitemap and robots file per site.
- Revision history: each save keeps a version, so an editor can see earlier versions and restore one. Keep the last 20 per page.
- Draft preview: a private preview address for unpublished pages, protected by login or a short-lived signed link.
- Scheduled publishing: a page can be set to publish at a future time. A small scheduled job on Render or GitHub Actions publishes due pages.
- Media library improvements: folders, alt text field for accessibility, automatic image resizing through the storage provider, and a per-tenant storage limit.
- Forms and submissions: the contact form block saves entries in a form\_submissions table, shows them in the admin panel, and can email the owner. Add spam protection and a rate limit.
- Domains: a domains table for later custom domains, with a verified flag. Subdomain and path-based addresses work first.
- Audit log: record who created, changed, published or deleted what, with time and tenant. Never log secrets.
- Site settings: logo, favicon, contact details, social links, and header and footer content.
- Undo and autosave in the page editor, with a warning when leaving with unsaved changes.
- Soft delete for sites and pages, with a trash and a restore button, and permanent deletion after 30 days.
- Tenant limits: maximum sites, pages, users and storage per tenant, so one client cannot use up the free database.
- Accessibility and responsiveness: every built-in block works on phones and with a keyboard, and has alt text support.
- Account tools: change password, forgot password by email with a one-time expiring link, and optional two-factor sign-in for owners.
- Data export: the owner can download all their site content as a file.

### New tables for these features

- page\_revisions: id, tenant\_id, page\_id, blocks (JSONB), created\_by, created\_at.
- form\_submissions: id, tenant\_id, site\_id, form\_key, data (JSONB), ip\_hash, created\_at.
- domains: id, tenant\_id, site\_id, hostname (unique), verified, created\_at.
- audit\_logs: id, tenant\_id, user\_id, action, entity, entity\_id, metadata (JSONB), created\_at.
- site\_templates: id, name, description, pages (JSONB), created\_at.
- password\_resets: id, user\_id, token\_hash, expires\_at, used\_at.
- Extra columns: deleted\_at on sites and pages, publish\_at on pages, storage\_used\_bytes on tenants.

### Added tasks

1. Task 3b, Accounts: invites, password reset, user management, optional two-factor sign-in.
2. Task 4b, Revisions, soft delete, audit log and tenant limits.
3. Task 5b, Scheduled publishing, preview links, sitemap and robots.
4. Task 6b, Media folders, alt text and image resizing.
5. Task 8b, Forms and submissions, site templates and site settings.
6. Task 10 gets the full vulnerability review in section 18.

Each added task follows the same rules as every other task: tests, lint, build and a handoff note.

## 18. Vulnerability Checks the Agent Must Run

The agent treats these as standing orders. At the end of every task, and again before deployment, it walks through this list, checks the code it wrote, and fixes any problem immediately, in the same task, before moving on. A found vulnerability is never postponed or only noted. If a fix is large or changes the design, the agent stops, tells the owner in plain words, and proposes the fix.

### What to check and how to fix it

| Weakness | Where it can appear | Check and fix |
| --- | --- | --- |
| Broken access control and tenant leaks | Every route, every query | Confirm each query filters by the tenant from the token. Test that tenant A gets not found for tenant B records, including by guessing IDs. Never trust an ID from the client for ownership. |
| Injection | Database queries, search, filters | Use the ORM with parameters only. Search the code for raw SQL strings built by joining text, and replace them. |
| Cross-site scripting | Rich text, block props, page titles, form submissions, the admin panel and public renderer | Sanitise on save and on render, use a strict allow list of tags, never use raw HTML insertion in Angular, and set a Content Security Policy header. |
| Cross-site request forgery | Cookie-based login with cross-site cookies | Add a CSRF token or require a custom header on every change request, and check the Origin header on the server. |
| Weak authentication | Login, reset, invites | Rate limit by IP and by account, lock after repeated failures, hash with argon2, use one-time expiring reset tokens stored hashed, and give identical messages for unknown email and wrong password. |
| Session problems | Tokens and cookies | Short access tokens, rotating refresh tokens, revoke on logout and password change, httpOnly secure cookies, no tokens in local storage. |
| Insecure file upload | Media upload | Check the real file type by content, not the name. Allow only images and a few document types, limit the size, rename files, never serve uploads from the API domain, and block SVG scripts or sanitise SVG. |
| Server-side request forgery | Any feature that fetches a web address given by a user, such as image from link | Do not add such features. If one is needed, allow only listed hosts and block private network addresses. |
| Mass assignment | PATCH and POST bodies | Accept only fields named in the Zod schema. Never copy a request body straight into the database. Users cannot set their own role, tenant or ID. |
| Insecure direct object reference | Routes with IDs | Check ownership on every record load, including media, menus, revisions and submissions. |
| Sensitive data exposure | API responses, logs, errors | Return only needed fields, never password hashes or tokens, hide stack traces in production, and keep personal data out of logs. |
| Misconfigured CORS and headers | Express setup | Exact origin list only, Helmet on, no wildcard with credentials, and HSTS enabled. |
| Vulnerable dependencies | npm packages | Run npm audit and a dependency check in the pipeline. Fail the build on high or critical findings. Turn on Dependabot or Renovate updates. Pin versions with a lock file. |
| Secrets in code or history | Whole repository | Run a secret scanner such as gitleaks in the pipeline and as a pre-commit check. Turn on GitHub secret scanning and push protection. |
| Denial of service and abuse | Public routes, forms, uploads | Global rate limit, stricter limits on login, forms and uploads, request size limits, pagination with a maximum page size, and query timeouts. |
| Open redirects | Login return address, links | Allow only relative paths or listed hosts for redirects. |
| Unsafe JSON content | Block JSON from the editor | Limit depth, size and block count per page. Reject unknown block types. |
| Subdomain takeover and host header problems | Multi-site routing | Resolve sites only from a verified slug or domain record. Ignore any other host header value. |
| Logging and monitoring gaps | Whole app | Log failed logins and permission failures with the audit log. Alert the owner on repeated failures. Add basic error tracking. |
| Pipeline and supply chain | GitHub Actions | Give workflows the minimum permissions, pin third-party actions to a version, never run pull requests from forks with secrets, and require approval for production. |

### Agent rules for vulnerabilities

1. After writing each module, search the code for the patterns above and test them with at least one test that tries to break it.
2. Add a failing test first for each vulnerability found, then fix it, then keep the test.
3. Record each finding and fix in the handoff note under a heading called Security findings, even when it was fixed at once.
4. Never disable a security check or a test to make something pass.
5. Before deployment, run the full list again, run npm audit and the secret scanner, and report the results to the owner in plain words.
6. If an AI agent is unsure whether code is safe, it treats it as unsafe and asks the owner.

### Updates to the test setup

- Add security tests: cross-tenant access, mass assignment of role and tenant, script injection in rich text and block props, forged cookie requests without the CSRF token, oversize and wrong-type uploads, and rate limit behaviour.
- Add a pipeline step for npm audit, the secret scanner and a lint rule set for security.
- After the first deployment, run a basic scan of the live site, such as checking response headers and the Content Security Policy, and fix the findings.

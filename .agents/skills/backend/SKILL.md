---
name: backend
description: >-
  Use this skill whenever building or modifying Node.js/Express TypeScript API
  routes, controllers, services, repositories, middleware, or Zod schemas in
  backend/.
---

# Backend Skill

Follow these rules on every backend feature in `backend/`:

1. **Strict TypeScript**: Enable strict mode; never use `any` types (`@typescript-eslint/no-explicit-any: error`) or `console.*` (use Pino `logger`, never log secrets).
2. **Modular Structure**: Organize every feature under `backend/src/modules/<feature>/` with `<feature>.routes.ts`, `<feature>.controller.ts`, `<feature>.service.ts`, `<feature>.repository.ts` (when DB access is needed), and `<feature>.schema.ts`.
3. **Thin Controllers, Rich Services**: Validate inputs with strict Zod schemas (`.strict()` on write payloads to block mass assignment), delegate business logic to services, and return `{ data: ... }` on success or pass `AppError` to the central error handler (`{ error: { code, message } }`).
4. **Tenant Scoping & Auth**: Always read `tenantId` and `role` from `req.auth` (verified JWT cookie), never from `req.body`, `req.query`, or `req.params`. Wrap every tenant query in `withTenantFilter` / `withTenantTransaction` and return `404` on cross-tenant ID lookups.
5. **Parameterized Queries**: Use Drizzle ORM parameterized builders only; never construct SQL via string concatenation.
6. **Testing**: Write unit tests for service rules and Supertest route/security tests (cross-tenant access, role limits, mass assignment, CSRF/input limits, and error shapes).

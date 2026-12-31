# Auth, Multi-Tenancy & Governance Workflow

## User & Admin Process
1. **Authentication**: Invite-only onboarding (`/accept-invite`), Argon2id password hashing, 15-min `httpOnly` access token + rotating refresh tokens, optional TOTP 2FA (`Account Security`), and password reset (`Forgot/Reset Password`).
2. **Team Management**: `owner` / `platform_admin` invite users (`owner`, `editor`, `viewer`), activate/deactivate accounts, or remove members under `Team & Audit`.
3. **Trash, Audit & Export**: Soft-deleted sites/pages can be restored from `Admin -> Trash`; all mutations write `audit_logs`; workspace backups download via `Backup Data` (`/api/v1/tenants/me/export`).

## Engineering Checklist
- **Backend**: `auth/`, `accounts/`, `tenants/`, `governance/` modules; every tenant table enforces PostgreSQL `ENABLE` + `FORCE ROW LEVEL SECURITY`.
- **Middleware**: CSRF double-submit token + `Origin` check (`csrf.ts`), role guards (`auth.ts`), rate limiters (`rate-limit.ts`).

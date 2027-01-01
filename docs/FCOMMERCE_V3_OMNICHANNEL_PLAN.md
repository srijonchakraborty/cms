# F-Commerce v3 Omnichannel Automation Plan (Reconciled with Existing CMS)

> **Status:** Active Implementation Plan (reconciled against `feat/fcommerce-order-tracker` Tasks 12–22).  
> **Goal:** Extend the existing F-Commerce module with the 5-stage automated pipeline: **FB/IG Channel Setup → Fast-Ack Webhook & Inbox → AI Extraction (Name, Phone, Email, Address, Items, Intent) → Steadfast Fraud Check → Assisted / Auto-Green Order Placement**.

---

## Key Reconciliations vs. Draft `project-plan.md`

1. **Incremental Migration (`0007_*`) instead of `001_create_fc_tables.sql`:**
   - Preserves all existing `fc_*` tables (`fc_shops`, `fc_shop_members`, `fc_courier_accounts`, `fc_customers`, `fc_fraud_score_cache`, `fc_orders`, `fc_payouts`, `fc_webhook_events`, `fc_subscriptions`), `uuid` user FKs, and `integer` BDT columns.
   - Adds `tenant_id uuid NOT NULL REFERENCES tenants(id)` + PostgreSQL `ENABLE` / `FORCE ROW LEVEL SECURITY` policies to every new table (`fc_channel_connections`, `fc_inbound_events`, `fc_conversations`, `fc_messages`, `fc_ai_extractions`, `fc_quick_replies`, `fc_products`).
2. **Existing API & Status Preservation:**
   - Keeps `FcOrderStatus` (`draft`, `hold_advance`, `ready_to_book`, `booked`, `in_transit`, `delivered`, `partial_delivered`, `returned`, `cancelled`) and existing `/api/v1/fc/*` endpoints (`POST /orders/parse`, `GET /risk/:phone`, `POST /orders/:id/book`) working without breaking changes.
   - Adds new endpoints under `/api/v1/fc/*` for channels, Meta webhooks, unified inbox, AI extraction history, catalog products, quick replies, and manual courier status sync.
3. **Express Security & Raw Body:**
   - Captures `req.rawBody` during `express.json({ verify })` for Meta `X-Hub-Signature-256` HMAC-SHA256 verification.
   - Exempts `POST /api/v1/fc/webhooks/meta` in `csrf.ts` alongside `/api/v1/fc/webhooks/steadfast/`.
4. **Angular Admin Paths & i18n:**
   - Mounts new screens under `/admin/fc/*` inside `frontend/src/app/admin/fc/` (keeping `/fc/calculator` and `/fc/track` public).
   - Maintains 1:1 `en.ts` and `bn.ts` translation parity.
5. **Catalog & `auto_green` Safety:**
   - Adds `fc_products` (and merges with bound CMS site `categories` via `cms-catalog.adapter.ts`) so AI matching has verified unit prices/COGS.
   - `auto_green` auto-booking strictly requires: `orderMode === 'auto_green'`, non-degraded `'green'` Steadfast risk, zero duplicate phone order within `dupWindowHours`, valid BD phone, non-empty address, matched items with `subtotalBdt > 0`, and explicit buyer confirmation intent.

---

## Implementation Milestones

### Milestone 1: Schema, Types & RLS Migration (`0007_*`)
- Update `backend/src/db/types.ts` and `backend/src/db/schema.ts`.
- Generate Drizzle migration `0007_*` and append RLS policies + partial queue index.
- Update `backend/tests/db.test.ts`.

### Milestone 2: Stage 1 & 2 Backend (Channels, Meta Webhook, Queue Worker & Inbox)
- Add optional Meta env vars in `backend/src/config/env.ts`, `rawBody` capture in `app.ts`, CSRF exemption in `csrf.ts`.
- Implement `meta.client.ts`, `inbound-worker.service.ts` (`FOR UPDATE SKIP LOCKED` + graceful shutdown), repository/service/controller/routes for channels, Meta webhooks, inbox conversations/messages, and quick replies.
- Add `backend/tests/fc-meta-inbox.test.ts`.

### Milestone 3: Stage 3, 4 & 5 Backend (Catalog Adapter, AI Extractions, Fraud Reasons & Auto-Green)
- Implement `cms-catalog.adapter.ts`, upgrade `ai-parser.service.ts` (email, note, buyerIntent, confidence, modelUsed, thread context), persist `fc_ai_extractions`.
- Upgrade `risk-engine.service.ts` with `reasons` array, add `POST /orders/:id/sync-status`, `auto_green` pipeline in `FcommerceService`, and optional tracking reply to Messenger.
- Add `backend/tests/fc-ai-auto-order.test.ts`.

### Milestone 4: Frontend Angular UI & i18n
- Update `fc.models.ts`, `fc-api.service.ts`, `fc.routes.ts`, `admin-shell.component.ts`.
- Add `fc-channels.component.ts`, `fc-inbox.component.ts`, and update `fc-orders-list.component.ts` + `fc-settings.component.ts`.
- Add `en.ts` / `bn.ts` keys and frontend Vitest specs.

### Milestone 5: Full Verification Gate
- Run `npm run lint`, `npm run test`, `npm run build`, `npm run audit`.
- Write handoff note in `docs/handoffs/task-23-fc-v3-omnichannel-automation.md`.

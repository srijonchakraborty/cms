# Task 23 — F-Commerce v3 Omnichannel Automation (FB Messenger -> AI Order Check -> Steadfast -> Planned/Booked Order)

## Summary

Implemented the end-to-end 5-stage F-Commerce automation pipeline cleanly on top of the existing `fcommerce` module with zero regression to existing CMS and F-Commerce features:

1. **Database & RLS (`0007_modern_dust.sql`)**:
   - Extended `fc_shops` (`order_mode`, `auto_fraud_check`), `fc_customers` (`email`), and `fc_orders` (`conversation_id`, `ai_extraction_id`, `placed_via`, `recipient_email`, `ai_confidence`, `fraud_score_snapshot`, `risk_reasons_json`, `returned_at`).
   - Added RLS-protected tenant-scoped tables: `fc_channel_connections`, `fc_inbound_events`, `fc_conversations`, `fc_messages`, `fc_ai_extractions`, `fc_quick_replies`, and `fc_products`.

2. **Stage 1 & 2 — Meta Channels, Webhooks, Active FB Fetch & Unified Inbox**:
   - `meta.client.ts`: Meta OAuth URL/callback, Page token inspection, webhook subscription, active Messenger conversation fetch (`fetchPageConversations`), `X-Hub-Signature-256` HMAC-SHA256 verification, and 24h/`HUMAN_AGENT` outbound messaging guardrails.
   - `inbound-worker.service.ts`: Event-triggered DB queue worker (`FOR UPDATE SKIP LOCKED` + exponential backoff + `SIGINT`/`SIGTERM` shutdown in `server.ts`).
   - `csrf.ts` & `app.ts`: Captured `req.rawBody` for Meta HMAC verification and exempted `POST /api/v1/fc/webhooks/meta`.
   - Routes: `/channels/*`, `GET & POST /webhooks/meta`, `POST /inbox/sync`, `POST /channels/:id/sync`, `/inbox/conversations/*`, `/quick-replies`, `/products`.

3. **Stage 3, 4 & 5 — AI Order Detection, Steadfast Fraud Check & Order Planning/Booking**:
   - `cms-catalog.adapter.ts` & `ai-parser.service.ts`: Matches `fc_products` + CMS `categories`, extracts Name, Phone (`01XXXXXXXXX`), Email, District, Address, Items, Note, `buyerIntent`, `isOrderData`, and `aiConfidence`, persisted in `fc_ai_extractions`.
   - `risk-engine.service.ts`: Returns `reasons[]` alongside Steadfast score & `riskLevel` (14-day cache + 429 fallback + 3-strike 401 breaker).
   - `fc-omnichannel.service.ts`: Automatically evaluates `isOrderData`; non-order inquiries stay in Inbox without creating orders; valid order threads run Steadfast fraud check and plan orders in `fc_orders` (`hold_advance` for Red, `ready_to_book` for Assisted Green/Yellow, or auto-booked `booked` + Messenger tracking reply when `orderMode === 'auto_green'` and all safety guards pass).
   - `fcommerce.routes.ts`: Added `POST /orders/risk-check`, `POST /orders/:id/book-steadfast`, and `POST /orders/:id/sync-status`.

4. **Angular Control Panel & Bilingual i18n (`en.ts` / `bn.ts`)**:
   - Added `/admin/fc/channels` (`FcChannelsComponent`) and `/admin/fc/inbox` (`FcInboxComponent`) with **Fetch from FB Messenger**, **Order Data Detected / General Chat** badge, live Steadfast risk reasons, quick replies, and 1-click **Place & Book Order**.
   - Enhanced `/admin/fc/orders` (`FcOrdersListComponent`) with `placedVia`, `fraudScoreSnapshot`, and **Sync Status**, and `/admin/fc/settings` (`FcSettingsComponent`) with Shop Catalog & Quick Replies management.

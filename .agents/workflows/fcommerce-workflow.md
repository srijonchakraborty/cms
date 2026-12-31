# F-Commerce Order, Fraud Check & COD Tracker Workflow

End-to-end development and security workflow for the F-Commerce module inside the Website Builder CMS:

1. **Tenant & Vault Security**:
   - Every `fc_*` table (`fc_shops`, `fc_shop_members`, `fc_courier_accounts`, `fc_customers`, `fc_fraud_score_cache`, `fc_orders`, `fc_payouts`, `fc_webhook_events`, `fc_subscriptions`) enforces `tenant_id` FK and PostgreSQL `ENABLE` + `FORCE ROW LEVEL SECURITY`.
   - Steadfast `Api-Key` and `Secret-Key` are encrypted at rest via AES-256-GCM (`crypto.service.ts`) and never returned in API responses or logs.
2. **Bangladesh Normalization & Chat Order Parsing**:
   - Normalize Bangla numerals (`০-৯`), `+880`/`880` prefixes (`^01[3-9]\d{8}$`), and district/Dhaka aliases (`bd-normalizer.service.ts`).
   - Support LLM JSON extraction (`GEMINI_API_KEY` / `OPENAI_API_KEY`) with deterministic offline Bangla/Banglish fallback (`ai-parser.service.ts`), plus 1-click import from website `form_submissions`.
3. **Courier Client, Fraud Gating & Webhooks**:
   - Query active `GET /fraud_check/score/{phone}` cached for 14 days in `fc_fraud_score_cache` + `fc_customers` return history.
   - Strip `{ } ; < > $` before courier booking, trip the 3-strike `401` circuit breaker, check `GET /status_by_invoice/{invoice}` before retrying transient failures, and require verified Advance TrxID or Owner override note on Red-risk orders.
   - Exempt `/api/v1/fc/webhooks/steadfast/` in `csrf.ts` while authenticating Bearer tokens with `crypto.timingSafeEqual` and deduplicating replays via `fc_webhook_events.dedupe_key`.
4. **COD Reconciliation, Public Tools & Bilingual Coverage**:
   - Restrict `/finance/*` and `/team/stats` to Owners (`requireFcRole('owner')` + `fcOwnerGuard`), neutralize CSV formula triggers (`=`, `+`, `-`, `@`), and provide `/fc/calculator` + privacy-safe `/api/v1/public/fc/track`.
   - Maintain 1:1 EN/BN translation keys in `frontend/src/app/core/i18n/locales/{en,bn}.ts`.
5. **Verification Gate**:
   - Run `npm run lint`, `npm run test`, `npm run build`, and `npm run audit`.

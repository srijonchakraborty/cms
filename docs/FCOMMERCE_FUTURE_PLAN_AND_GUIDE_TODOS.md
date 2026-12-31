# F-Commerce User Setup & Usage Guide Plan — Future Plan & To-Dos

> **Status:** Planning & To-Do Backlog (saved for upcoming documentation and UX/product iterations; no runtime code changed by this document).  
> **Applies to:** `feat/fcommerce-order-tracker` (Tasks 12–21 complete).

---

## Part 1: Step-by-Step User Guide Plan (How to Set Up & Use F-Commerce)

This outline defines the complete end-to-end user guide covering **Platform Admins**, **Merchant Owners**, **Moderators/Editors**, and **Customers**.

### Stage 0 — Infrastructure & Admin Permission Activation (Platform Admin)

1. **Environment & Migrations (One-Time Server Setup)**:
   - Configure `FC_KEYS_ENCRYPTION_KEY` (64-character hex string for AES-256-GCM Steadfast credential encryption) in backend runtime environment variables.
   - Optionally configure `GEMINI_API_KEY` or `OPENAI_API_KEY` for cloud LLM chat order extraction (when omitted, the built-in offline Bangladesh/Banglish parser runs automatically).
   - Confirm migrations including `0005` (`fc_*` tables + PostgreSQL RLS) and `0006` (`fc_menu_enabled`) are applied (`npm --prefix backend run db:migrate`).
2. **Grant F-Commerce Access to a Client Workspace (`/admin/workspaces`)**:
   - New client workspaces default to F-Commerce hidden (`fc_menu_enabled = false`).
   - Log in as `platform_admin`, open **Workspaces**, locate the client workspace, and click **Give F-Commerce Menu** (or **Hide F-Commerce Menu** to revoke).
3. **Optional Per-User Exceptions (`/admin/team`)**:
   - Use per-user controls in **Team & Accounts** to give or hide F-Commerce menu access for specific users (`fcMenuEnabled` overrides the workspace default; `platform_admin` always retains access).

---

### Stage 1 — Merchant First-Time Shop Setup (Owner)

1. **Run the Setup Wizard (`/admin/fc/onboarding`)**:
   - Open **F-Commerce -> Overview** (`/admin/fc`) or **Onboarding** (`/admin/fc/onboarding`).
   - Enter **Shop Name** (e.g., *Maria Cake Studio*).
   - Optionally bind a **CMS Website** so Quick Order can read that site's product categories and website form submissions.
   - Set default delivery charges (**Inside Dhaka** e.g. `70` BDT, **Outside Dhaka** e.g. `130` BDT) and **Duplicate Phone Window** (e.g. `48` hours).
   - Submit to create the merchant shop profile.
2. **Connect Steadfast Courier Vault (`/admin/fc/settings`)**:
   - Enter Steadfast `Api-Key` and `Secret-Key` and click **Save Courier Keys**. Keys are encrypted with AES-256-GCM and never displayed back in the browser.
   - Note: 3 consecutive `401` rejections from Steadfast trip the auth circuit breaker (`Auth Locked`) until fresh keys are saved.
3. **Configure Real-Time Parcel Status Webhooks (`/admin/fc/settings`)**:
   - Click **Generate Webhook Token**.
   - Copy the generated **Webhook Path** (`/api/v1/fc/webhooks/steadfast/:shopId`) and one-time **Bearer Token**.
   - Paste both into the Steadfast merchant webhook configuration so delivery/return statuses update automatically without manual polling.
4. **Assign Moderators (`/admin/fc/settings`)**:
   - Select workspace users and assign them as **Moderator** (can parse chat, create orders, verify advance TrxIDs, and book green/yellow parcels) or **Owner** (full access including Risk Red overrides, Courier Vault, Money Tracker, and Moderator Stats).

---

### Stage 2 — Daily Order & Dispatch Workflow (Owner & Moderator)

1. **Capture Orders from 3 Channels**:
   - **Messenger / WhatsApp Paste (`/admin/fc/quick-order` -> Paste Chat)**: Copy-paste raw customer chat (including Bangla numerals `০-৯`, `+880` phone formats, and Bangla/English district names like *Dhk*, *Ctg*, *Syl*) and click **Parse**. Review the structured preview, optionally tap a **Catalog Quick-Pick** chip from bound site categories, verify live COD calculation (`Subtotal + Delivery Fee - Advance Paid`), and save.
   - **Website Form Bridge (`/admin/fc/quick-order` -> Website Orders, or `/admin/sites/:siteId/submissions` -> Send to Quick Order)**: Pull customer inquiries captured via CMS website forms directly into Quick Order without re-typing.
   - **Manual Entry**: Fill customer name, BD phone (`01XXXXXXXXX`), delivery zone/district, address, item, quantity, price, and advance paid.
2. **Duplicate & Fraud Risk Screening**:
   - **Duplicate Alert**: Automatically warns if the same normalized phone placed an order within the configured window (e.g. `48h`).
   - **Customer Fraud Check**: Click **Risk** in Quick Order to fetch the 14-day cached Steadfast score + shop return/delivery history (`Low Risk`, `Medium Risk`, `High Risk`, or `Unknown Risk`).
3. **Courier Booking & High-Risk Protection (`/admin/fc/orders`)**:
   - Filter orders by status pills or search by invoice code, phone, or customer name.
   - Click **Book Steadfast** on ready orders:
     - **Low / Medium Risk**: Books immediately to Steadfast and receives tracking/consignment IDs.
     - **High Risk (`red`)**: Blocked for Moderators until an **Advance Payment** is verified (`Advance` button -> enter bKash/Nagad `TrxID` -> `Verify Advance & Unlock`), or an **Owner** provides a `>= 4`-character override note (`Book With Owner Override`).
4. **Print Packing Slips (`/admin/fc/orders`)**:
   - Click **Print Packing Slip** on any order to open the clean A4/thermal print layout containing Shop Name, Invoice Code, Tracking Code, Recipient Details, District, Item Table, and Collectible COD amount.

---

### Stage 3 — Cash Reconciliation, Team Performance & Billing (Owner & Admin)

1. **Track Cash & Steadfast Settlements (`/admin/fc/finance`, Owner only)**:
   - Review 4 core KPIs: **Pending COD**, **2-Way Return Loss**, **Estimated Net Profit**, and **Discrepancies**.
   - Click **Sync Payouts** to pull Steadfast payment batches and highlight any expected-vs-received mismatches.
   - Click **Export CSV** for accountant-safe spreadsheet downloads (formula triggers escaped).
2. **Review Moderator Conversion (`/admin/fc/team-stats`, Owner only)**:
   - Track each team member's Total Orders, Delivered vs. Returned counts, Delivery %, Return %, and Red-Risk Overrides.
3. **Manage Plan Subscriptions (`/admin/fc/billing`)**:
   - Merchant Owners submit **Starter** (`৳499 / month`) or **Growth** (`৳1499 / month`) bKash/Nagad payment `TrxID` requests.
   - Platform Admins review pending submissions in the **Admin TrxID Approval Queue** (`Approve` / `Reject`).

---

### Stage 4 — Customer & Public Tools (No Login Required)

1. **COD Return Loss & Profit Calculator (`/fc/calculator`)**:
   - Public English/Bangla calculator showing monthly 2-way return loss and recoverable profit when reducing COD return rates.
2. **Privacy-Safe Parcel Lookup (`/fc/track`)**:
   - Customers enter both their **Invoice Code** (e.g. `FC-20261231-ABC123`) and the **Last 4 Digits of Phone** to check milestone status, courier status, tracking code, and delivery zone—without exposing any PII.

---

## Part 2: Future Plan & Actionable To-Dos

### A. User Guidance & Onboarding UX To-Dos (Documentation & Self-Service)

- [ ] **Publish User Documentation (`docs/FCOMMERCE_USER_GUIDE.md`)**: Turn Part 1 above into a dedicated bilingual-friendly Markdown user guide linked from `docs/USER_GUIDE.md` and `README.md`, with annotated screenshots of `/admin/workspaces`, `/admin/fc/onboarding`, `/admin/fc/settings`, `/admin/fc/quick-order`, `/admin/fc/orders`, and `/admin/fc/finance`.
- [ ] **Interactive Setup Progress Checklist on `/admin/fc` Hub**: Display a 4-step readiness bar (`1. Create Shop` -> `2. Connect Steadfast Keys` -> `3. Generate Webhook Token` -> `4. Create First Order`) with one-click navigation and status indicators.
- [ ] **1-Click Copy & Webhook Setup Drawer in `/admin/fc/settings`**: Add explicit copy buttons for full webhook URL (`origin + webhookPath`) and Bearer token plus an expandable "How to paste this in Steadfast Portal" guide panel.
- [ ] **In-App Quick-Help Tips & Example Chat Snippets**: Add a 1-click "Insert Sample BD Order Text" helper in `/admin/fc/quick-order` so new moderators can test Paste-to-Order before going live.
- [ ] **Localize Remaining Auth Recovery Pages**: Wire `TranslatePipe` (`| t`) into `forgot-password.component.ts`, `reset-password.component.ts`, and `accept-invite.component.ts` so invited F-Commerce moderators get full Bangla/English onboarding from their very first email link.

### B. Future F-Commerce Feature Roadmap (Candidate Tasks 22+)

- [ ] **Task 22 — Bulk Order Import & Batch Label Printing**:
  - CSV/XLSX bulk Quick Order importer using the BD phone/district normalizer and duplicate detector.
  - Multi-select checkboxes on `/admin/fc/orders` for batch Steadfast booking (with Red-risk skip report) and combined multi-slip `@media print` sheet generation.
- [ ] **Task 23 — Multi-Courier Support (Pathao & RedX Adapters)**:
  - Extract a `CourierProvider` interface from `steadfast.client.ts`, support per-shop default courier selection, add encrypted Pathao/RedX vault fields, and route provider-scoped webhooks safely.
- [ ] **Task 24 — Real Product COGS & Expense Ledger**:
  - Link quick-order items to optional per-category/SKU Cost of Goods Sold (COGS) and packaging costs so `Estimated Net Profit` and per-campaign ROI reflect true unit economics instead of delivery-only deductions.
- [ ] **Task 25 — Automated Customer Tracking Notifications & Scheduled Payout Sync**:
  - Optional order-confirmation / dispatch SMS or WhatsApp template webhook sending the customer's `/fc/track` link automatically upon booking.
  - Scheduled background job (rate-limited + breaker-aware) syncing Steadfast payouts and raising Owner dashboard alerts on payout discrepancies or `Auth Locked` states.
- [ ] **Task 26 — Subscription Quota Enforcement & Expiry Lifecycle**:
  - Enforce `starter` vs `growth` monthly parcel/seat allowances cleanly with soft grace warnings and renewal reminders ahead of `fc_subscriptions.periodEnd`.

### C. Recommended Execution Rules (When Picking Up Any To-Do)

1. Implement each To-Do item on its own dedicated branch (`task-22-...`, etc.) branched from `feat/fcommerce-order-tracker` (or `main` once merged).
2. Maintain 1:1 `en.ts` / `bn.ts` dictionary parity and PostgreSQL RLS on any new `fc_*` columns or tables.
3. Require the full verification gate (`npm run lint`, `npm run test`, `npm run build`, `npm run audit`) and record a new handoff note in `docs/handoffs/` before merging.

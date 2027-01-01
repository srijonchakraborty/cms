# F-Commerce Order, Fraud Check & COD Tracker — User Setup & Usage Guide

This guide walks **Platform Admins**, **Merchant Owners**, **Order Moderators**, and **Public Customers** through enabling, configuring, and running F-Commerce operations inside the Website Builder CMS.

---

## 1. Roles & Permissions Overview

| Role | F-Commerce Menu Access | Shop Setup & Courier Keys | Paste Order & Book Parcel | Red-Risk Override | COD Finance & Team Stats | Approve Plan TrxIDs |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Platform Admin (`platform_admin`)** | Always enabled | Yes | Yes | Yes | Yes | Yes |
| **Client Owner (`owner`)** | Controlled by Admin (`Workspaces` / `Team`) | Yes | Yes | Yes | Yes | Submits requests |
| **Shop Moderator (`editor` / assigned `moderator`)** | Controlled by Admin (`Workspaces` / `Team`) | No (`403`) | Yes (Green/Yellow; Red requires Advance TrxID) | No | No (`403`) | No |
| **Public Visitor** | Public tools only | No | No | No | No | Uses `/fc/calculator` & `/fc/track` |

---

## 2. One-Time Setup for Platform Admin

### A. Server Environment Variables (`backend/.env` or Render)
Ensure the backend has:
- `FC_KEYS_ENCRYPTION_KEY`: 64-character hex string used to encrypt every shop's Steadfast `Api-Key` and `Secret-Key` with AES-256-GCM. Generate one locally with:
  ```bash
  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  ```
- Optional `GEMINI_API_KEY` or `OPENAI_API_KEY`: Enables LLM extraction for unstructured Messenger/WhatsApp messages. If unset, the deterministic offline Bangladesh/Banglish parser runs automatically.
- Ensure migrations `0005` (F-Commerce tables + PostgreSQL RLS) and `0006` (`fc_menu_enabled`) are applied via `npm --prefix backend run db:migrate`.

### B. Grant F-Commerce Menu Access to a Workspace or User
New client workspaces have the **F-Commerce** sidebar section hidden by default (`fc_menu_enabled = false`).

1. Sign in as `platform_admin`.
2. Open **Workspaces** (`/admin/workspaces`).
3. On the target client workspace row, click **Give F-Commerce Menu** (click **Hide F-Commerce Menu** any time to revoke).
4. *(Optional)* Open **Team & Accounts** (`/admin/team`) to override `fcMenuEnabled` for individual users inside a workspace.

---

## 3. First-Time Merchant Setup (Shop Owner)

Once `platform_admin` enables **F-Commerce** for your workspace:

1. **Complete the Onboarding Wizard (`/admin/fc/onboarding`)**:
   - Click **F-Commerce -> Overview** (`/admin/fc`), then click **Setup F-Commerce Shop**.
   - Enter **Shop Name**.
   - *(Optional)* Select a **CMS Site** to link its Categories (as Quick-Pick chips) and its website contact/order form submissions.
   - Set **Inside Dhaka Fee (BDT)** (default `70`), **Outside Dhaka Fee (BDT)** (default `130`), and **Duplicate Order Alert Window (hours)** (default `48`).
   - Click **Create Shop**.
2. **Save Encrypted Steadfast API Keys (`/admin/fc/settings`)**:
   - In **Steadfast Courier Vault**, paste your Steadfast merchant `Api-Key` and `Secret-Key`, then click **Save Courier Keys**.
   - Keys are encrypted server-side and never displayed again.
   - **3-Strike Auth Lockout Protection**: If Steadfast returns `401` three times in a row, courier calls pause (`Auth Locked`) until valid keys are re-saved.
3. **Connect the Real-Time Steadfast Webhook (`/admin/fc/settings`)**:
   - Click **Generate Webhook Token**.
   - Use the **Copy Full URL** and **Copy Token** buttons to copy the callback URL (`https://<your-api-host>/api/v1/fc/webhooks/steadfast/:shopId`) and one-time Bearer token.
   - In the **Steadfast Merchant Portal**, add that URL as your webhook endpoint with Bearer token authentication (`Authorization: Bearer <token>`). Delivered, partial, cancelled, and returned parcel statuses then sync automatically.
4. **Assign Moderators (`/admin/fc/settings`)**:
   - Under **Shop Team**, select a workspace user, optionally set a display name, choose **Moderator** (or **Owner**), and click **Assign / Update Member**.

---

## 3A. Quick Map: Where to Do Everything in the App

| Step | What You Want to Do | Where to Go in Admin UI |
| :--- | :--- | :--- |
| **0** | Enable F-Commerce menu for a client workspace | **Workspaces** (`/admin/workspaces` → **Give F-Commerce Menu**) |
| **1** | Create Shop & set Dhaka / Outside delivery fees | **F-Commerce → Shop Setup** (`/admin/fc/onboarding`) |
| **2** | Connect Facebook Page & Instagram DM + set Assisted / Auto-Green mode | **F-Commerce → FB & IG Channels** (`/admin/fc/channels`) |
| **3** | Save Steadfast API keys, webhook token, team, product catalog & quick replies | **F-Commerce → Courier & Team Settings** (`/admin/fc/settings`) |
| **4** | Fetch FB Messenger chats, run AI Order Check (`isOrderData`) & Steadfast score, reply & book | **F-Commerce → Omnichannel Inbox** (`/admin/fc/inbox`) |
| **5** | Paste WhatsApp/Messenger text manually or import Website Form leads | **F-Commerce → Quick Order** (`/admin/fc/quick-order`) |
| **6** | Review planned/booked orders, verify advance TrxID, sync courier status & print slips | **F-Commerce → Orders & Packing Slips** (`/admin/fc/orders`) |
| **7** | Track Pending COD, 2-way return loss, net profit & sync Steadfast payouts | **F-Commerce → COD Money Tracker** (`/admin/fc/finance`) |

---

## 3B. Connecting Facebook Messenger & Instagram DM (`/admin/fc/channels`)

1. **Get Facebook Page Credentials (Meta Developer Portal)**:
   - Open [Meta for Developers](https://developers.facebook.com) → select/create your App → add the **Messenger** product.
   - Under **Messenger → Access Tokens**, pick your Facebook Page and generate a **Page Access Token**. Copy the **Page ID** and **Page Access Token**.
2. **Connect the Channel in the CMS (`/admin/fc/channels`)**:
   - Either click **Connect with Facebook OAuth** (when `META_APP_ID` / `META_APP_SECRET` are configured) or paste your **Page ID**, **Page Name**, and **Page Access Token** into the manual form and click **Save Channel Token**.
   - Tokens are encrypted with `AES-256-GCM` on the server and never shown back.
3. **Configure Real-Time Facebook Webhook Security (`backend/.env` + Meta Portal)**:
   - Set `META_APP_ID`, `META_APP_SECRET`, and `META_WEBHOOK_VERIFY_TOKEN` in `backend/.env` and restart the backend.
   - Copy the **Callback URL** (`https://<your-domain>/api/v1/fc/webhooks/meta`) and **Data Deletion URL** (`https://<your-domain>/api/v1/fc/webhooks/meta/data-deletion`) from the **Facebook Webhook Endpoint & Security** card on `/admin/fc/channels`.
   - Paste them in **Meta App Dashboard → Messenger → Webhooks**, enter your `META_WEBHOOK_VERIFY_TOKEN`, and subscribe to `messages`, `messaging_postbacks`, and `message_reads`.
   - Every incoming webhook is verified with `X-Hub-Signature-256` HMAC-SHA256 before queueing.
4. **Choose Automation Mode (`/admin/fc/channels`)**:
   - **Assisted (Default):** AI checks incoming messages (`Order Data Detected` vs `General Chat`), runs Steadfast fraud check, and plans orders (`ready_to_book` or `hold_advance` for Red risk) for 1-click booking.
   - **Auto-Green:** Automatically books confirmed, complete, non-duplicate **Green** orders with Steadfast and sends the tracking code back to Messenger.
5. **Fetch Messages Anytime (`/admin/fc/inbox`)**:
   - Open **Omnichannel Inbox** and click **Fetch from FB Messenger** to pull recent Page conversations immediately (works even locally without public webhooks).

---

## 4. Daily Order Operations (Owner & Moderator)

### Creating Orders in `/admin/fc/quick-order`
You can populate Quick Order in three ways:
1. **Paste Chat (Messenger / WhatsApp)**:
   - Paste raw Bangla, Banglish, or English customer text (Bangla numerals `০-৯`, `+880` / `880` prefixes, and district shortcuts like `Dhk`, `Ctg`, `Syl` are normalized automatically).
   - Click **Insert Sample Chat** if you want to test parsing behavior immediately, then click **Parse Chat Text**.
2. **Website Orders Bridge**:
   - Switch to the **Website Orders** tab to pull unimported inquiries from your linked website forms, OR click **Send to Quick Order** directly inside **Site Workspace -> Form Submissions**.
3. **Manual Entry & Catalog Chips**:
   - Click a category chip under **Site Catalog Quick-Pick** to fill product names quickly, verify **Delivery Zone**, **Qty**, **Unit Price**, **Delivery Fee**, and **Advance Paid**, and check live **COD Total**.

### Fraud & Duplicate Checks Before Booking
- **Duplicate Phone Alert**: Automatically warns when the same normalized BD phone (`01XXXXXXXXX`) already has an order within your shop's duplicate window.
- **Customer Risk Check**: Click **Risk** next to the phone number to check Steadfast delivery history (14-day cache) + your own shop return history (`Low Risk`, `Medium Risk`, `High Risk`, or `Unknown Risk`).

### Dispatching Parcels & Packing Slips (`/admin/fc/orders`)
1. Filter by order status pills or search by invoice code, phone, or customer name.
2. Click **Book Steadfast**:
   - **Low / Medium Risk**: Submits sanitized recipient/item details directly to Steadfast and stores tracking & consignment IDs.
   - **High Risk (`red`) Gate**: Moderators cannot book Red-risk orders until they open **Advance**, record the bKash/Nagad **Advance Amount** and **TrxID**, and click **Verify Advance & Unlock**. Shop Owners can alternatively enter a `>= 4`-character note and click **Book With Owner Override**.
3. Click **Print Packing Slip** for a print-ready slip displaying shop name, invoice code, tracking code, recipient address, items, and collectible COD.

---

## 5. COD Reconciliation, Team KPIs & Billing

- **COD Money Tracker (`/admin/fc/finance`, Owner / Admin only)**:
  - Monitor **Pending COD**, **2-Way Return Loss**, **Estimated Net Profit**, and **Payout Discrepancies**.
  - Click **Sync Payouts** to fetch Steadfast settlement batches and flag amount mismatches.
  - Click **Export CSV** for spreadsheet-safe downloads (leading formula characters `=`, `+`, `-`, `@` are neutralized).
- **Moderator Performance (`/admin/fc/team-stats`, Owner / Admin only)**:
  - Compare Total Orders, Delivered, Returned, Delivery %, Return %, and Risk Overrides per team member.
- **Plan Subscriptions (`/admin/fc/billing`)**:
  - Owners submit **Starter (`৳499/mo`)** or **Growth (`৳1499/mo`)** bKash/Nagad `TrxID` requests.
  - `platform_admin` approves or rejects requests in the **Admin TrxID Approval Queue**.

---

## 6. Public Tools (No Login Required)

- **COD Return & Profit Calculator (`/fc/calculator`)**: Bilingual (English/Bangla) calculator estimating monthly 2-way return loss and recoverable profit.
- **Customer Parcel Tracking (`/fc/track`)**: Customers enter both their **Invoice Code** and **Last 4 Digits of Phone** to see parcel milestone status and tracking code with zero PII exposure.

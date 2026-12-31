# Categories Workflow

## User & Admin Process
1. **Create Categories**: Open `Site -> Categories`, click **+ Add Cake Occasion Presets** (or quick-add `Birthday`, `Office Event`, `Anniversary`, `Welcome`, `Marriage`, `Halud`, or create custom categories with `name`, `slug`, `description`, `sortOrder`).
2. **Tag Gallery Items**: In `Page Editor`, select a **Photo Grid (`gallery`)** block, toggle **Show category filter buttons**, enable/add block categories, and pick each image's category from the dropdown.
3. **Translate Categories**: Open `Site -> Languages` to enter localized category names (e.g. Bangla `জন্মদিন`, `অফিস ইভেন্ট`, `বার্ষিকী`, `স্বাগতম`, `বিবাহ`, `হলুদ`).
4. **Visitor Filtering**: Visitors filter items live on `/sites/:slug/:pageSlug` via category pills or deep-link via `?category=halud`.

## Engineering Checklist
- **Database**: `categories` table (`tenant_id`, `site_id`, `name`, `slug`, `description`, `translations`, `sort_order`) with RLS policy `tenant_isolation_categories`.
- **Backend**: `backend/src/modules/categories/` + `galleryBlockSchema` in `blocks.schema.ts`.
- **Frontend**: `site-categories.component.ts`, `gallery-block.component.ts`, `block-inspector.component.ts`.
- **Verification**: Role checks (`viewer` read-only), `409` duplicate slug per site, `404` cross-tenant access, `gallery-block.component.spec.ts`.

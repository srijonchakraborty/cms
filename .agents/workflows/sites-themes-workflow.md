# Sites & Themes Workflow

## User & Admin Process
1. **Create Site**: Open `Admin -> Sites -> + Create New Website`, enter title + slug, and pick an optional starting layout (`Business Starter`, `Cake Shop Bakery`, or empty).
2. **Apply Theme**: Open `Site -> Themes` (or `Page Editor -> Page Settings -> Site Theme`) to apply a color/typography preset while preserving `logoUrl`.
3. **Configure Branding**: Open `Site -> Settings` to set logo URL, contact email/phone, footer text, and public visibility (`isPublished`).
4. **Go Live**: Toggle `Make Live` on the dashboard or `Site published publicly` in Settings.

## Engineering Checklist
- **Backend**: `backend/src/modules/sites/` + `backend/src/modules/templates/` (`createSiteFromTemplate` copies pages and extracts template categories).
- **Frontend**: `admin-dashboard.component.ts`, `site-themes.component.ts`, `site-settings.component.ts`, `theme-presets.ts`.
- **Verification**: Enforce tenant `maxSites` quota, unique global `slug`, strict hex color regex (`#RRGGBB`), and soft-delete restore support.

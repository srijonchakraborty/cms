# Multi-Language (i18n) Workflow

## Localization Portal Workflow (One Key -> Multiple Languages -> Publish)
1. **CMS Keys (`Admin -> Localization Portal -> CMS Control Panel`)**:
   - Click **+ Sync Built-in CMS Keys** (or add a custom key), edit `en`, `bn`, or add any new language column (`+ Language`), save drafts, and click **Publish** / **Publish All**.
   - Published `cms` entries immediately override built-in labels across the Admin Control Panel via `I18nService`.
2. **Website Keys (`Admin -> Site -> Localization`)**:
   - Manage site-specific UI keys (e.g. `public.promo`, `public.allCategories`) or custom tokens (`{{t:cake.banner}}` inside blocks), enter values for each language, and click **Publish**.
   - Visitors receive published values via `PublicPagePayload.localization` and `/api/v1/public/sites/:slug/localization?lang=...`.

## Switching CMS & Site Languages (English, Bangla, Future Languages)
1. **CMS Control Panel Language**: Click `English` or `বাংলা` in the Admin topbar (`AdminShellComponent`) to switch all workspace navigation, tabs, and dashboard labels immediately.
2. **Enable Site Languages**: Open `Site -> Languages`, set the `Default` locale, enable `English (en)` / `Bangla (bn)` or use **+ Add Future Language** (`code`, `name`, `nativeName`, `dir: ltr | rtl`).
3. **Translate Site Metadata**: Select a target language tab in `Site -> Languages` to translate Site Title, Footer Text, Default SEO Title/Description, Menu labels, and Category names.
4. **Translate Pages**: Click **Edit in <LOCALE> →** (or use the language toggle in the `Page Editor` topbar) to edit and publish localized page titles, SEO tags, and blocks stored in `page_translations`.
5. **Live Visitor Switching**: Visitors switch languages via the header switcher (`?lang=bn`, etc.), updating content, categories, menus, `html[lang]`, and `dir`.

## How to Add a New Built-In CMS Language in Code
1. Create `frontend/src/app/core/i18n/locales/<code>.ts` exporting all keys from `en.ts`.
2. Register the locale in `I18nService` (`BUILTIN_LOCALES` or `i18n.registerLocale(meta, messages)`).
3. Add tests verifying dictionary fallback and public `?lang=<code>` rendering.

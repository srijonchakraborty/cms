---
name: i18n
description: >-
  Use this skill whenever adding or modifying multi-language support (English,
  Bangla, or future locales), translating Admin CMS UI text, localizing public
  site content, or editing page_translations and locale registries.
---

# Dynamic Multi-Language (i18n) Skill

Follow these rules whenever working on localization in the CMS:

1. **Never Hardcode Two-Language Branches**:
   - Store and resolve locales via the dynamic registry (`I18nService` in `frontend/src/app/core/i18n/i18n.service.ts`) and `SiteSettings.supportedLocales` (`code`, `name`, `nativeName`, `dir`).
   - Adding a future language (e.g., `ar`, `hi`, `es`, `fr`) must only require registering a dictionary file under `frontend/src/app/core/i18n/locales/<code>.ts` (for CMS UI) and enabling the locale in the **Languages** tab of the site Control Panel (for public site content).
2. **CMS Admin UI Strings**:
   - Keep every UI label in `locales/en.ts` and `locales/bn.ts` (plus any additional locale dictionary) and bind via `{{ 'key' | t }}` (`TranslatePipe`) or `i18n.t('key')`.
   - Always fall back cleanly to `en`, then to the key string.
3. **Localization Portal (`localization_entries`)**:
   - Store key-value translation entries (`scope: 'cms'` for Admin UI or `scope: 'site'` for Websites) with draft `values`, `publishedValues`, and `status` (`draft` | `published`).
   - One key holds values for multiple locales (`en`, `bn`, plus any future language added in the portal).
   - Publishing updates `publishedValues` and immediately feeds `I18nService.applyRemoteCmsBundles(...)` (for CMS) and `/api/v1/public/sites/:slug/localization` + `{{t:key}}` block interpolation (for Websites).
4. **Public Site & Page Content**:
   - Store per-page localized titles, SEO tags, and blocks in the tenant-scoped `page_translations` table (`PUT /api/v1/pages/:id/translations/:locale`).
   - Store localized site branding/SEO in `sites.settings.localizedSettings[locale]`, localized menu labels in `MenuItem.labelTranslations[locale]`, and localized category names/descriptions in `categories.translations[locale]`.
   - On `publishPage`, sync both `pages.blocks -> publishedBlocks` and `page_translations.blocks -> publishedBlocks`.
4. **SSR & Directionality (`ltr` / `rtl`)**:
   - Pass `?lang=<code>` to `/api/v1/public/sites/:slug/pages/:pageSlug` so SSR renders the requested language immediately.
   - Update `document.documentElement.lang` and `dir` (`ltr` or `rtl`) when switching locales.
5. **Security & Validation**:
   - Validate every locale code with `localeCodeSchema` (`^[a-z]{2,3}(?:-[a-z0-9]{2,4})?$`) and every translated block payload with `pageBlocksArraySchema` (sanitizing rich text and URLs identically to the default language).

# Menus & Forms Workflow

## Menus Process
1. Open `Site -> Menus`, add/reorder navigation items pointing to internal `pageSlug` or safe external `url` (`http(s)` / relative).
2. Translate menu button labels per language in `Site -> Languages`.
3. Save menu (`PUT /api/v1/sites/:siteId/menus`) to update the live header navigation.

## Contact / Order Forms Process
1. Add a **Contact / Order Form (`contact_form`)** block in `Page Editor` with a unique `formKey` (e.g. `cake_order`) and custom fields (`text`, `email`, `textarea`).
2. Visitors submit on the live page (`POST /api/v1/public/sites/:slug/forms/:formKey/submit`); honeypot `_hp` silently drops bots, inputs are sanitized, and IP is hashed.
3. Review submissions under `Site -> Submissions`.

## Engineering Checklist
- **Backend**: `backend/src/modules/menus/` & `backend/src/modules/forms/` (rate-limited public submit, sanitized fields, hashed IP).
- **Frontend**: `menu-editor.component.ts`, `contact-form-block.component.ts`, `form-submissions.component.ts`.

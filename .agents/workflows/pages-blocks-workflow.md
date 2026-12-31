# Pages & Blocks Workflow

## User & Admin Process
1. **Create Page**: Open `Site -> Pages -> + New Page` (or edit a template page).
2. **Build Layout**: In the Visual Page Editor (`/admin/pages/:pageId/edit`), add/reorder/duplicate blocks (`hero`, `text`, `image`, `gallery`, `button`, `contact_form`, `footer`), switch device viewports, and undo/redo (`Ctrl+Z` / `Ctrl+Shift+Z`).
3. **Preview & Schedule**: Click **Preview** to generate a signed 15-minute draft preview token, or set a future **Schedule Publish** timestamp.
4. **Publish**: Click **Make Live / Save & Update** to copy draft `blocks` into `publishedBlocks` and record a revision (retaining last 20 revisions).

## Engineering Checklist
- **Backend**: `backend/src/modules/pages/` (`blocks.schema.ts` strict discriminated union + `sanitizeRichText` + `safeHttpUrlSchema`).
- **Frontend**: `block-registry.ts`, `page-editor.component.ts`, `block-inspector.component.ts`, `rich-text-editor.component.ts`.
- **Verification**: Unique block IDs per page, max 100 blocks, XSS stripping on rich text, draft isolation on `/api/v1/public/*`.

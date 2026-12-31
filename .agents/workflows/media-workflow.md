# Media Library Workflow

## User & Admin Process
1. **Upload Media**: Open `Site -> Media` (or click **Media** inside any image/SEO field to open the Media Picker modal), choose a folder (e.g. `/cakes`), add descriptive `altText`, and upload JPEG/PNG/GIF/WebP/PDF (<= 5 MB).
2. **Organize & Update**: Filter by folder, update alt text or move folders, and delete unused assets to free tenant storage quota.
3. **Insert into Pages**: Pick any uploaded asset in `Hero`, `Image`, `Gallery`, or `SEO` fields.

## Engineering Checklist
- **Backend**: `backend/src/modules/media/` (`detectAllowedFileType` magic-byte inspection, UUID filenames, `tenant.storageUsedBytes` quota check, `CloudinaryMediaStorage` in production, `LocalMediaStorage` fallback in dev when Cloudinary is unconfigured).
- **Frontend**: `media-library.component.ts`, `media-picker-modal.component.ts`.
- **Verification**: Reject spoofed SVG/scripts, enforce 5 MB limit & tenant storage quota, cross-tenant `404`, and `Cross-Origin-Resource-Policy: cross-origin` on `/uploads`.

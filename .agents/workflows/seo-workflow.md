# SEO Optimization Workflow

## User & Admin Process
1. **Configure Site Defaults**: Open `Site -> SEO`, set `Default home SEO title`, `Default meta description`, `Default social share image`, and `Allow search engines to index this site`. Click **Save Site SEO**.
2. **Audit & Optimize Pages**: Review each page's live **SEO Score (0–100%)** in the **Page SEO Audit** list, click **Optimize**, use **Auto-fill from content** or write custom tags, preview the Google search snippet, and resolve every item under **What to do next**.
3. **Publish**: Click **Save & Publish SEO** (or edit in `Page Editor -> Page Settings -> SEO & Social`).
4. **Verify Crawl Endpoints**: Open **Sitemap XML ↗** (`/api/v1/public/sites/:slug/sitemap.xml`) and **Robots.txt ↗** (`/api/v1/public/sites/:slug/robots.txt`).

## Engineering Checklist
- **Backend**: `SiteSettings` SEO defaults in `sites.schema.ts`, `getRobotsTxt` & `getSitemapXml` in `public.service.ts`.
- **Frontend**: `seo-audit.ts`, `seo-preview-panel.component.ts`, `site-seo.component.ts`, `public-page.component.ts` (`title`, `description`, `og:*`, `twitter:*`, `canonical`, `robots`).
- **Verification**: Unit tests in `seo.test.ts`, `seo-audit.spec.ts`, `site-seo.component.spec.ts`, `public-page.component.spec.ts`.

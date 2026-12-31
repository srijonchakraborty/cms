import type { Env } from '../../config/env.js';
import { AppError } from '../../middleware/error-handler.js';
import { verifyPreviewToken } from '../../utils/tokens.js';
import type { PublicPageData, PublicRepository, PublicSiteData } from './public.repository.js';

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export class PublicService {
  constructor(
    private readonly repo: PublicRepository,
    private readonly env: Pick<Env, 'JWT_SECRET' | 'FRONTEND_URL'>,
  ) {}

  async getPublishedSite(slug: string, lang?: string): Promise<PublicSiteData> {
    const site = await this.repo.findPublishedSiteBySlug(slug, lang);
    if (!site) {
      throw new AppError(404, 'SITE_NOT_FOUND', 'Published site not found');
    }
    return site;
  }

  async getPublishedPage(
    siteSlug: string,
    pageSlug: string,
    lang?: string,
  ): Promise<PublicPageData> {
    const pageData = await this.repo.findPublishedPage(siteSlug, pageSlug, lang);
    if (!pageData) {
      throw new AppError(404, 'PAGE_NOT_FOUND', 'Published page not found');
    }
    return pageData;
  }

  async getPreviewByToken(token: string, lang?: string): Promise<PublicPageData> {
    const payload = await verifyPreviewToken(token, this.env);
    const pageData = await this.repo.findDraftPreviewPage(payload.tenantId, payload.pageId, lang);
    if (!pageData) {
      throw new AppError(404, 'PAGE_NOT_FOUND', 'Preview page not found');
    }
    return pageData;
  }

  async getPublishedSiteLocalization(slug: string, lang?: string) {
    if (!this.repo.findPublishedSiteLocalization) {
      const site = await this.getPublishedSite(slug, lang);
      return {
        locale: site.locale ?? 'en',
        defaultLocale: site.defaultLocale ?? 'en',
        supportedLocales: site.supportedLocales ?? [],
        messages: site.localization ?? {},
      };
    }
    const bundle = await this.repo.findPublishedSiteLocalization(slug, lang);
    if (!bundle) {
      throw new AppError(404, 'SITE_NOT_FOUND', 'Published site not found');
    }
    return bundle;
  }

  async getSitemapXml(siteSlug: string): Promise<string> {
    const site = await this.getPublishedSite(siteSlug);
    const baseUrl = this.env.FRONTEND_URL.replace(/\/+$/, '');

    const urls = site.pages.map((p) => {
      const loc = escapeXml(`${baseUrl}/sites/${site.slug}/${p.slug}`);
      const lastmod = p.updatedAt ? `<lastmod>${p.updatedAt.toISOString()}</lastmod>` : '';
      return `<url><loc>${loc}</loc>${lastmod}</url>`;
    });

    return [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...urls,
      '</urlset>',
    ].join('\n');
  }

  async getRobotsTxt(siteSlug: string): Promise<string> {
    const site = await this.getPublishedSite(siteSlug);
    if (site.settings.robotsAllowIndexing === false) {
      return ['User-agent: *', 'Disallow: /'].join('\n');
    }
    const baseUrl = this.env.FRONTEND_URL.replace(/\/+$/, '');
    return [
      'User-agent: *',
      'Allow: /',
      `Sitemap: ${baseUrl}/api/v1/public/sites/${site.slug}/sitemap.xml`,
    ].join('\n');
  }
}

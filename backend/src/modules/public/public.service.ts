import { AppError } from '../../middleware/error-handler.js';
import type { PublicPageData, PublicRepository, PublicSiteData } from './public.repository.js';

export class PublicService {
  constructor(private readonly repo: PublicRepository) {}

  async getPublishedSite(slug: string): Promise<PublicSiteData> {
    const site = await this.repo.findPublishedSiteBySlug(slug);
    if (!site) {
      throw new AppError(404, 'SITE_NOT_FOUND', 'Published site not found');
    }
    return site;
  }

  async getPublishedPage(siteSlug: string, pageSlug: string): Promise<PublicPageData> {
    const pageData = await this.repo.findPublishedPage(siteSlug, pageSlug);
    if (!pageData) {
      throw new AppError(404, 'PAGE_NOT_FOUND', 'Published page not found');
    }
    return pageData;
  }
}

import type { NextFunction, Request, Response } from 'express';
import {
  previewQuerySchema,
  publicPageParamSchema,
  publicSiteParamSchema,
} from './public.schema.js';
import type { PublicService } from './public.service.js';

const PUBLIC_CACHE_HEADER = 'public, max-age=60, s-maxage=300, stale-while-revalidate=600';

export class PublicController {
  constructor(private readonly service: PublicService) {}

  getSite = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { slug } = publicSiteParamSchema.parse(req.params);
      const site = await this.service.getPublishedSite(slug);
      res.setHeader('Cache-Control', PUBLIC_CACHE_HEADER);
      res.status(200).json({ data: { site } });
    } catch (err) {
      next(err);
    }
  };

  getPage = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { slug, pageSlug } = publicPageParamSchema.parse(req.params);
      const pageData = await this.service.getPublishedPage(slug, pageSlug);
      res.setHeader('Cache-Control', PUBLIC_CACHE_HEADER);
      res.status(200).json({ data: pageData });
    } catch (err) {
      next(err);
    }
  };

  getPreview = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { token } = previewQuerySchema.parse(req.query);
      const pageData = await this.service.getPreviewByToken(token);
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).json({ data: { ...pageData, isPreview: true } });
    } catch (err) {
      next(err);
    }
  };

  getSitemap = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { slug } = publicSiteParamSchema.parse(req.params);
      const xml = await this.service.getSitemapXml(slug);
      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      res.setHeader('Cache-Control', PUBLIC_CACHE_HEADER);
      res.status(200).send(xml);
    } catch (err) {
      next(err);
    }
  };

  getRobots = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { slug } = publicSiteParamSchema.parse(req.params);
      const txt = await this.service.getRobotsTxt(slug);
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Cache-Control', PUBLIC_CACHE_HEADER);
      res.status(200).send(txt);
    } catch (err) {
      next(err);
    }
  };
}

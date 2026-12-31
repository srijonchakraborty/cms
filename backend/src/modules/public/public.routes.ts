import { Router } from 'express';
import { PublicController } from './public.controller.js';
import type { PublicService } from './public.service.js';

export function createPublicRouter(service: PublicService): Router {
  const router = Router();
  const controller = new PublicController(service);

  router.get('/preview', controller.getPreview);
  router.get('/sites/:slug/sitemap.xml', controller.getSitemap);
  router.get('/sites/:slug/robots.txt', controller.getRobots);
  router.get('/sites/:slug/localization', controller.getLocalization);
  router.get('/sites/:slug', controller.getSite);
  router.get('/sites/:slug/pages/:pageSlug', controller.getPage);

  return router;
}

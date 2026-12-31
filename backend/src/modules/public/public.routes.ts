import { Router } from 'express';
import type { Env } from '../../config/env.js';
import { createPublicReadRateLimiter } from '../../middleware/rate-limit.js';
import { PublicController } from './public.controller.js';
import type { PublicService } from './public.service.js';

export function createPublicRouter(
  service: PublicService,
  env?: Pick<Env, 'NODE_ENV'>,
  maxReadsPerMinute?: number,
): Router {
  const router = Router();
  const controller = new PublicController(service);
  const publicLimiter = createPublicReadRateLimiter(
    maxReadsPerMinute ?? (env?.NODE_ENV === 'test' ? 1000 : 120),
  );

  router.use(publicLimiter);
  router.get('/preview', controller.getPreview);
  router.get('/sites/:slug/sitemap.xml', controller.getSitemap);
  router.get('/sites/:slug/robots.txt', controller.getRobots);
  router.get('/sites/:slug/localization', controller.getLocalization);
  router.get('/sites/:slug', controller.getSite);
  router.get('/sites/:slug/pages/:pageSlug', controller.getPage);

  return router;
}

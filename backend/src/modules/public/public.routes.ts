import { Router } from 'express';
import { PublicController } from './public.controller.js';
import type { PublicService } from './public.service.js';

export function createPublicRouter(service: PublicService): Router {
  const router = Router();
  const controller = new PublicController(service);

  router.get('/sites/:slug', controller.getSite);
  router.get('/sites/:slug/pages/:pageSlug', controller.getPage);

  return router;
}

import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  {
    path: 'sites/:slug',
    renderMode: RenderMode.Server,
  },
  {
    path: 'sites/:slug/:pageSlug',
    renderMode: RenderMode.Server,
  },
  {
    path: 'preview',
    renderMode: RenderMode.Server,
  },
  {
    path: '**',
    renderMode: RenderMode.Client,
  },
];

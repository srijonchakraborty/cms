import { describe, expect, it } from 'vitest';
import type { Env } from '../src/config/env.js';
import type { PublicRepository, PublicSiteData } from '../src/modules/public/public.repository.js';
import { PublicService } from '../src/modules/public/public.service.js';
import { siteSettingsSchema } from '../src/modules/sites/sites.schema.js';

const testEnv: Pick<Env, 'JWT_SECRET' | 'FRONTEND_URL'> = {
  JWT_SECRET: 's'.repeat(48),
  FRONTEND_URL: 'https://cms.example.com',
};

describe('Site SEO settings & robots.txt', () => {
  it('validates site-wide SEO defaults in siteSettingsSchema and rejects invalid URLs', () => {
    const valid = siteSettingsSchema.safeParse({
      defaultSeoTitle: 'Maria Cake — Fresh Cream Cakes',
      defaultSeoDescription: 'Order bespoke celebration cakes online.',
      defaultSeoImageUrl: 'https://example.com/og.jpg',
      robotsAllowIndexing: true,
    });
    expect(valid.success).toBe(true);

    const invalid = siteSettingsSchema.safeParse({
      defaultSeoImageUrl: 'javascript:alert(1)',
    });
    expect(invalid.success).toBe(false);
  });

  it('disallows crawling in robots.txt when robotsAllowIndexing is false', async () => {
    const mockSite: PublicSiteData = {
      slug: 'maria-cake',
      title: 'Maria Cake',
      theme: {},
      settings: { robotsAllowIndexing: false },
      pages: [{ slug: 'home', title: 'Home', sortOrder: 0 }],
      menus: [],
    };
    const repo: PublicRepository = {
      findPublishedSiteBySlug: async () => mockSite,
      findPublishedPage: async () => null,
      findDraftPreviewPage: async () => null,
    };

    const service = new PublicService(repo, testEnv);
    const blocked = await service.getRobotsTxt('maria-cake');
    expect(blocked).toBe('User-agent: *\nDisallow: /');

    mockSite.settings.robotsAllowIndexing = true;
    const allowed = await service.getRobotsTxt('maria-cake');
    expect(allowed).toContain('Allow: /');
    expect(allowed).toContain('Sitemap: https://cms.example.com/api/v1/public/sites/maria-cake/sitemap.xml');
  });
});

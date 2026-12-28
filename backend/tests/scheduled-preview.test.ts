import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { Env } from '../src/config/env.js';
import type { PageRecord, PagesRepository } from '../src/modules/pages/pages.repository.js';
import { PagesService } from '../src/modules/pages/pages.service.js';
import type {
  PublicPageData,
  PublicRepository,
  PublicSiteData,
} from '../src/modules/public/public.repository.js';
import type { SiteRecord } from '../src/modules/sites/sites.repository.js';
import {
  ACCESS_COOKIE_NAME,
  CSRF_COOKIE_NAME,
  signAccessToken,
  signPreviewToken,
} from '../src/utils/tokens.js';

const testEnv: Env = {
  NODE_ENV: 'test',
  PORT: 3000,
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/cms_test',
  JWT_SECRET: 'h'.repeat(48),
  JWT_EXPIRES_IN: '15m',
  REFRESH_TOKEN_EXPIRES_IN: '7d',
  FRONTEND_URL: 'https://cms.example.com',
};

const TENANT_A = '11111111-1111-4111-8111-111111111111';
const TENANT_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const EDITOR_A = '22222222-2222-4222-8222-222222222222';
const OWNER_B = '44444444-4444-4444-8444-444444444444';

class MemoryScheduledStore implements PagesRepository, PublicRepository {
  sites = new Map<string, SiteRecord>();
  pages = new Map<string, PageRecord>();

  async siteExistsForTenant() {
    return true;
  }
  async listBySite() {
    return { items: [], total: 0 };
  }
  async findById(tenantId: string, pageId: string) {
    const p = this.pages.get(pageId);
    return p && p.tenantId === tenantId && p.deletedAt === null ? { ...p } : null;
  }
  async findBySiteAndSlug() {
    return null;
  }
  async create(): Promise<PageRecord> {
    throw new Error('unused');
  }
  async update(): Promise<PageRecord | null> {
    return null;
  }
  async softDelete() {
    return false;
  }
  async publishPage() {
    return null;
  }
  async schedulePage(
    tenantId: string,
    pageId: string,
    _actorUserId: string,
    publishAt: Date | null,
  ): Promise<PageRecord | null> {
    const p = this.pages.get(pageId);
    if (!p || p.tenantId !== tenantId || p.deletedAt !== null) return null;
    p.publishAt = publishAt;
    p.updatedAt = new Date();
    return { ...p };
  }
  async publishDuePages(now: Date): Promise<number> {
    let count = 0;
    for (const p of this.pages.values()) {
      if (p.deletedAt === null && p.publishAt && p.publishAt.getTime() <= now.getTime()) {
        p.status = 'published';
        p.publishedBlocks = [...p.blocks];
        p.publishedAt = now;
        p.publishAt = null;
        count += 1;
      }
    }
    return count;
  }

  async findPublishedSiteBySlug(slug: string): Promise<PublicSiteData | null> {
    const site = [...this.sites.values()].find(
      (s) => s.slug === slug && s.isPublished && s.deletedAt === null,
    );
    if (!site) return null;
    const publishedPages = [...this.pages.values()]
      .filter((p) => p.siteId === site.id && p.status === 'published' && p.deletedAt === null)
      .map((p) => ({
        slug: p.slug,
        title: p.title,
        sortOrder: p.sortOrder,
        updatedAt: p.updatedAt,
      }));
    return {
      slug: site.slug,
      title: site.title,
      theme: site.theme,
      settings: site.settings,
      pages: publishedPages,
      menus: [],
    };
  }

  async findPublishedPage() {
    return null;
  }

  async findDraftPreviewPage(tenantId: string, pageId: string): Promise<PublicPageData | null> {
    const p = this.pages.get(pageId);
    if (!p || p.tenantId !== tenantId || p.deletedAt !== null) return null;
    const site = this.sites.get(p.siteId);
    if (!site || site.tenantId !== tenantId || site.deletedAt !== null) return null;
    return {
      site: {
        slug: site.slug,
        title: site.title,
        theme: site.theme,
        settings: site.settings,
      },
      page: {
        slug: p.slug,
        title: p.title,
        seoTitle: p.seoTitle,
        seoDescription: p.seoDescription,
        seoImageUrl: p.seoImageUrl,
        canonicalUrl: p.canonicalUrl,
        publishedAt: p.publishedAt,
        blocks: p.blocks,
      },
      menus: [],
    };
  }
}

async function makeSession(userId: string, tenantId: string, role: 'editor' | 'owner') {
  const token = await signAccessToken({ userId, tenantId, role }, testEnv);
  const csrf = 'csrf-token-value-123456';
  return {
    cookie: `${ACCESS_COOKIE_NAME}=${token}; ${CSRF_COOKIE_NAME}=${csrf}`,
    csrf,
    token,
  };
}

describe('Task 5b: Scheduled publishing, draft preview links, sitemap & robots', () => {
  it('schedules future publish, rejects past dates, and publishes due pages', async () => {
    const store = new MemoryScheduledStore();
    const now = new Date();
    const siteId = crypto.randomUUID();
    const pageId = crypto.randomUUID();

    store.sites.set(siteId, {
      id: siteId,
      tenantId: TENANT_A,
      slug: 'brand-site',
      title: 'Brand Site',
      theme: {},
      settings: {},
      isPublished: true,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    });
    store.pages.set(pageId, {
      id: pageId,
      tenantId: TENANT_A,
      siteId,
      slug: 'launch',
      title: 'Launch',
      seoTitle: null,
      seoDescription: null,
      seoImageUrl: null,
      canonicalUrl: null,
      status: 'draft',
      sortOrder: 0,
      blocks: [{ id: 'h1', type: 'hero', props: { heading: 'Scheduled Launch' } }],
      publishedBlocks: [],
      publishAt: null,
      publishedAt: null,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    });

    const app = createApp(testEnv, { pagesRepository: store, publicRepository: store });
    const editorA = await makeSession(EDITOR_A, TENANT_A, 'editor');
    const ownerB = await makeSession(OWNER_B, TENANT_B, 'owner');

    // Past date rejected
    const pastRes = await request(app)
      .post(`/api/v1/pages/${pageId}/schedule`)
      .set('Cookie', editorA.cookie)
      .set('X-CSRF-Token', editorA.csrf)
      .send({ publishAt: new Date(Date.now() - 60_000).toISOString() });
    expect(pastRes.status).toBe(400);

    // Cross-tenant schedule rejected with 404
    const futureIso = new Date(Date.now() + 60_000).toISOString();
    const crossRes = await request(app)
      .post(`/api/v1/pages/${pageId}/schedule`)
      .set('Cookie', ownerB.cookie)
      .set('X-CSRF-Token', ownerB.csrf)
      .send({ publishAt: futureIso });
    expect(crossRes.status).toBe(404);

    // Valid future schedule succeeds
    const schedRes = await request(app)
      .post(`/api/v1/pages/${pageId}/schedule`)
      .set('Cookie', editorA.cookie)
      .set('X-CSRF-Token', editorA.csrf)
      .send({ publishAt: futureIso });
    expect(schedRes.status).toBe(200);
    expect(schedRes.body.data.page.publishAt).toBe(futureIso);

    // Running publishDuePages after publishAt publishes the page
    const service = new PagesService(store, undefined, testEnv);
    const count = await service.publishDuePages(new Date(Date.now() + 120_000));
    expect(count).toBe(1);
    expect(store.pages.get(pageId)?.status).toBe('published');
    expect(store.pages.get(pageId)?.publishedBlocks[0]?.props['heading']).toBe('Scheduled Launch');

    // Per-site sitemap.xml and robots.txt include the published page
    const sitemapRes = await request(app).get('/api/v1/public/sites/brand-site/sitemap.xml');
    expect(sitemapRes.status).toBe(200);
    expect(sitemapRes.headers['content-type']).toContain('application/xml');
    expect(sitemapRes.text).toContain('https://cms.example.com/sites/brand-site/launch');

    const robotsRes = await request(app).get('/api/v1/public/sites/brand-site/robots.txt');
    expect(robotsRes.status).toBe(200);
    expect(robotsRes.headers['content-type']).toContain('text/plain');
    expect(robotsRes.text).toContain('https://cms.example.com/api/v1/public/sites/brand-site/sitemap.xml');
  });

  it('mints short-lived signed preview tokens and rejects expired or session JWTs on preview route', async () => {
    const store = new MemoryScheduledStore();
    const now = new Date();
    const siteId = crypto.randomUUID();
    const pageId = crypto.randomUUID();

    store.sites.set(siteId, {
      id: siteId,
      tenantId: TENANT_A,
      slug: 'draft-site',
      title: 'Draft Site',
      theme: {},
      settings: {},
      isPublished: false,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    });
    store.pages.set(pageId, {
      id: pageId,
      tenantId: TENANT_A,
      siteId,
      slug: 'secret-draft',
      title: 'Secret Draft',
      seoTitle: null,
      seoDescription: null,
      seoImageUrl: null,
      canonicalUrl: null,
      status: 'draft',
      sortOrder: 0,
      blocks: [{ id: 'h1', type: 'hero', props: { heading: 'Private Preview' } }],
      publishedBlocks: [],
      publishAt: null,
      publishedAt: null,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    });

    const app = createApp(testEnv, { pagesRepository: store, publicRepository: store });
    const editorA = await makeSession(EDITOR_A, TENANT_A, 'editor');

    // Mint preview token
    const tokenRes = await request(app)
      .post(`/api/v1/pages/${pageId}/preview-token`)
      .set('Cookie', editorA.cookie)
      .set('X-CSRF-Token', editorA.csrf);
    expect(tokenRes.status).toBe(200);
    const previewToken = String(tokenRes.body.data.previewToken);

    // Public preview endpoint returns draft blocks with Cache-Control: no-store
    const previewRes = await request(app).get(`/api/v1/public/preview?token=${previewToken}`);
    expect(previewRes.status).toBe(200);
    expect(previewRes.headers['cache-control']).toBe('no-store');
    expect(previewRes.body.data.isPreview).toBe(true);
    expect(previewRes.body.data.page.blocks[0].props.heading).toBe('Private Preview');

    // Regular auth JWT must be rejected as a preview token
    const wrongPurpose = await request(app).get(`/api/v1/public/preview?token=${editorA.token}`);
    expect(wrongPurpose.status).toBe(401);

    // Expired preview token rejected
    const expiredPreview = await signPreviewToken({ pageId, tenantId: TENANT_A }, testEnv, '-1s');
    const expiredRes = await request(app).get(`/api/v1/public/preview?token=${expiredPreview}`);
    expect(expiredRes.status).toBe(401);
  });
});

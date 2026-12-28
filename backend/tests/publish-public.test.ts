import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { Env } from '../src/config/env.js';
import type { PageBlock } from '../src/db/types.js';
import type { PageRecord, PagesRepository } from '../src/modules/pages/pages.repository.js';
import type {
  PublicPageData,
  PublicRepository,
  PublicSiteData,
} from '../src/modules/public/public.repository.js';
import type { SiteRecord } from '../src/modules/sites/sites.repository.js';
import { ACCESS_COOKIE_NAME, CSRF_COOKIE_NAME, signAccessToken } from '../src/utils/tokens.js';

const testEnv: Env = {
  NODE_ENV: 'test',
  PORT: 3000,
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/cms_test',
  JWT_SECRET: 'g'.repeat(48),
  JWT_EXPIRES_IN: '15m',
  REFRESH_TOKEN_EXPIRES_IN: '7d',
  FRONTEND_URL: 'http://localhost:4200',
};

const TENANT_A = '11111111-1111-4111-8111-111111111111';
const TENANT_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const EDITOR_A = '22222222-2222-4222-8222-222222222222';
const VIEWER_A = '33333333-3333-4333-8333-333333333333';
const OWNER_B = '44444444-4444-4444-8444-444444444444';

class MemoryPublishStore implements PagesRepository, PublicRepository {
  sites = new Map<string, SiteRecord>();
  pages = new Map<string, PageRecord>();

  async siteExistsForTenant(tenantId: string, siteId: string) {
    const s = this.sites.get(siteId);
    return Boolean(s && s.tenantId === tenantId && s.deletedAt === null);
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
  async update(
    tenantId: string,
    pageId: string,
    _actorUserId: string,
    patch: { blocks?: PageBlock[]; title?: string },
  ): Promise<PageRecord | null> {
    const p = this.pages.get(pageId);
    if (!p || p.tenantId !== tenantId || p.deletedAt !== null) return null;
    const updated = { ...p, ...patch, updatedAt: new Date() };
    this.pages.set(pageId, updated);
    return { ...updated };
  }
  async schedulePage() {
    return null;
  }
  async publishDuePages() {
    return 0;
  }
  async softDelete() {
    return false;
  }
  async publishPage(tenantId: string, pageId: string): Promise<PageRecord | null> {
    const p = this.pages.get(pageId);
    if (!p || p.tenantId !== tenantId || p.deletedAt !== null) return null;
    const now = new Date();
    const updated: PageRecord = {
      ...p,
      status: 'published',
      publishedBlocks: [...p.blocks],
      publishedAt: now,
      publishAt: null,
      updatedAt: now,
    };
    this.pages.set(pageId, updated);
    return { ...updated };
  }
  async schedulePage() {
    return null;
  }
  async publishDuePages() {
    return 0;
  }

  async findPublishedSiteBySlug(slug: string): Promise<PublicSiteData | null> {
    const site = [...this.sites.values()].find(
      (s) => s.slug === slug && s.isPublished && s.deletedAt === null,
    );
    if (!site) return null;
    const publishedPages = [...this.pages.values()]
      .filter((p) => p.siteId === site.id && p.status === 'published' && p.deletedAt === null)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((p) => ({ slug: p.slug, title: p.title, sortOrder: p.sortOrder }));
    return {
      slug: site.slug,
      title: site.title,
      theme: site.theme,
      settings: site.settings,
      pages: publishedPages,
      menus: [],
    };
  }

  async findPublishedPage(siteSlug: string, pageSlug: string): Promise<PublicPageData | null> {
    const site = [...this.sites.values()].find(
      (s) => s.slug === siteSlug && s.isPublished && s.deletedAt === null,
    );
    if (!site) return null;
    const page = [...this.pages.values()].find(
      (p) =>
        p.siteId === site.id &&
        p.slug === pageSlug &&
        p.status === 'published' &&
        p.deletedAt === null,
    );
    if (!page) return null;
    return {
      site: {
        slug: site.slug,
        title: site.title,
        theme: site.theme,
        settings: site.settings,
      },
      page: {
        slug: page.slug,
        title: page.title,
        seoTitle: page.seoTitle,
        seoDescription: page.seoDescription,
        seoImageUrl: page.seoImageUrl,
        canonicalUrl: page.canonicalUrl,
        publishedAt: page.publishedAt,
        blocks: page.publishedBlocks,
      },
      menus: [],
    };
  }
  async findDraftPreviewPage() {
    return null;
  }
}

async function makeSession(userId: string, tenantId: string, role: 'editor' | 'viewer' | 'owner') {
  const token = await signAccessToken({ userId, tenantId, role }, testEnv);
  const csrf = 'csrf-token-value-123456';
  return {
    cookie: `${ACCESS_COOKIE_NAME}=${token}; ${CSRF_COOKIE_NAME}=${csrf}`,
    csrf,
  };
}

describe('Task 5: Page publishing & public routes', () => {
  it('hides draft pages and unpublished edits on public routes, copies blocks on publish, and sets cache headers', async () => {
    const store = new MemoryPublishStore();
    const now = new Date();
    const siteId = crypto.randomUUID();
    const pageId = crypto.randomUUID();

    store.sites.set(siteId, {
      id: siteId,
      tenantId: TENANT_A,
      slug: 'acme-studio',
      title: 'Acme Studio',
      theme: { primaryColor: '#1e293b' },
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
      slug: 'home',
      title: 'Home',
      seoTitle: 'Acme Home',
      seoDescription: 'Welcome',
      seoImageUrl: null,
      canonicalUrl: null,
      status: 'draft',
      sortOrder: 0,
      blocks: [{ id: 'h1', type: 'hero', props: { heading: 'Live v1' } }],
      publishedBlocks: [],
      publishAt: null,
      publishedAt: null,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    });

    const app = createApp(testEnv, {
      pagesRepository: store,
      publicRepository: store,
    });

    const editorA = await makeSession(EDITOR_A, TENANT_A, 'editor');
    const viewerA = await makeSession(VIEWER_A, TENANT_A, 'viewer');
    const ownerB = await makeSession(OWNER_B, TENANT_B, 'owner');

    // Public route hides draft page (404)
    const draftPublic = await request(app).get('/api/v1/public/sites/acme-studio/pages/home');
    expect(draftPublic.status).toBe(404);

    // Public site omits draft page from published list
    const siteBeforePublish = await request(app).get('/api/v1/public/sites/acme-studio');
    expect(siteBeforePublish.status).toBe(200);
    expect(siteBeforePublish.body.data.site.pages).toEqual([]);
    expect(siteBeforePublish.body.data.site.tenantId).toBeUndefined();
    expect(siteBeforePublish.headers['cache-control']).toContain('s-maxage=300');

    // Viewer cannot publish (403) and Tenant B cannot publish Tenant A page (404)
    const viewerPublish = await request(app)
      .post(`/api/v1/pages/${pageId}/publish`)
      .set('Cookie', viewerA.cookie)
      .set('X-CSRF-Token', viewerA.csrf);
    expect(viewerPublish.status).toBe(403);

    const crossPublish = await request(app)
      .post(`/api/v1/pages/${pageId}/publish`)
      .set('Cookie', ownerB.cookie)
      .set('X-CSRF-Token', ownerB.csrf);
    expect(crossPublish.status).toBe(404);

    // Editor publishes page -> blocks copied into publishedBlocks
    const publishRes = await request(app)
      .post(`/api/v1/pages/${pageId}/publish`)
      .set('Cookie', editorA.cookie)
      .set('X-CSRF-Token', editorA.csrf);
    expect(publishRes.status).toBe(200);
    expect(publishRes.body.data.page.status).toBe('published');
    expect(publishRes.body.data.page.publishedBlocks[0].props.heading).toBe('Live v1');

    // Public page now returns publishedBlocks with cache headers
    const livePublic = await request(app).get('/api/v1/public/sites/acme-studio/pages/home');
    expect(livePublic.status).toBe(200);
    expect(livePublic.body.data.page.blocks[0].props.heading).toBe('Live v1');
    expect(livePublic.headers['cache-control']).toContain('public');

    // Editing draft blocks does NOT leak to public route until published again
    await request(app)
      .patch(`/api/v1/pages/${pageId}`)
      .set('Cookie', editorA.cookie)
      .set('X-CSRF-Token', editorA.csrf)
      .send({ blocks: [{ id: 'h1', type: 'hero', props: { heading: 'Unpublished Draft v2' } }] });

    const stillV1 = await request(app).get('/api/v1/public/sites/acme-studio/pages/home');
    expect(stillV1.status).toBe(200);
    expect(stillV1.body.data.page.blocks[0].props.heading).toBe('Live v1');

    // Unpublished site returns 404 on public route
    store.sites.get(siteId)!.isPublished = false;
    const unpublishedSite = await request(app).get('/api/v1/public/sites/acme-studio/pages/home');
    expect(unpublishedSite.status).toBe(404);
  });
});

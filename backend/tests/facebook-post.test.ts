import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { Env } from '../src/config/env.js';
import type { PageBlock } from '../src/db/types.js';
import type {
  GovernanceRepository,
  PageRevisionRecord,
} from '../src/modules/governance/governance.repository.js';
import { pageBlocksArraySchema } from '../src/modules/pages/blocks.schema.js';
import type { PageRecord, PagesRepository } from '../src/modules/pages/pages.repository.js';
import type { SiteRecord, SitesRepository } from '../src/modules/sites/sites.repository.js';
import type { FetchLike } from '../src/modules/social/social.service.js';
import { ACCESS_COOKIE_NAME, CSRF_COOKIE_NAME, signAccessToken } from '../src/utils/tokens.js';

const testEnv: Env = {
  NODE_ENV: 'test',
  PORT: 3000,
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/cms_test',
  JWT_SECRET: 'm'.repeat(48),
  JWT_EXPIRES_IN: '15m',
  REFRESH_TOKEN_EXPIRES_IN: '7d',
  FRONTEND_URL: 'http://localhost:4200',
};

const TENANT_A = '11111111-1111-4111-8111-111111111111';
const TENANT_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const SITE_A = 'aaaaaaaa-1111-4111-8111-111111111111';
const PAGE_A = 'cccccccc-1111-4111-8111-111111111111';
const OWNER_A = '22222222-2222-4222-8222-222222222222';
const VIEWER_A = '33333333-3333-4333-8333-333333333333';
const OWNER_B = '44444444-4444-4444-8444-444444444444';

class MemorySitesStore implements SitesRepository {
  sites = new Map<string, SiteRecord>();

  async list(tenantId: string) {
    const items = [...this.sites.values()].filter((s) => s.tenantId === tenantId);
    return { items, total: items.length };
  }
  async findById(tenantId: string, siteId: string) {
    const s = this.sites.get(siteId);
    return s && s.tenantId === tenantId ? { ...s } : null;
  }
  async findBySlug(slug: string) {
    return [...this.sites.values()].find((s) => s.slug === slug) ?? null;
  }
  async create(): Promise<SiteRecord> {
    throw new Error('Unused');
  }
  async update(): Promise<SiteRecord | null> {
    return null;
  }
  async softDelete(): Promise<boolean> {
    return false;
  }
}

class MemoryPagesStore implements PagesRepository {
  pages = new Map<string, PageRecord>();

  async siteExistsForTenant(tenantId: string, siteId: string) {
    return tenantId === TENANT_A && siteId === SITE_A;
  }
  async listBySite(tenantId: string, siteId: string) {
    const items = [...this.pages.values()].filter(
      (p) => p.tenantId === tenantId && p.siteId === siteId,
    );
    return { items, total: items.length };
  }
  async findById(tenantId: string, pageId: string) {
    const p = this.pages.get(pageId);
    return p && p.tenantId === tenantId ? { ...p, blocks: [...p.blocks] } : null;
  }
  async findBySiteAndSlug() {
    return null;
  }
  async create(): Promise<PageRecord> {
    throw new Error('Unused');
  }
  async update(
    tenantId: string,
    pageId: string,
    _actorUserId: string,
    patch: { blocks?: PageBlock[] },
  ): Promise<PageRecord | null> {
    const p = this.pages.get(pageId);
    if (!p || p.tenantId !== tenantId) return null;
    const updated: PageRecord = {
      ...p,
      ...(patch.blocks ? { blocks: patch.blocks } : {}),
      updatedAt: new Date(),
    };
    this.pages.set(pageId, updated);
    return { ...updated };
  }
  async publishPage(tenantId: string, pageId: string): Promise<PageRecord | null> {
    const p = this.pages.get(pageId);
    if (!p || p.tenantId !== tenantId) return null;
    const published: PageRecord = {
      ...p,
      status: 'published',
      publishedBlocks: [...p.blocks],
      publishedAt: new Date(),
      updatedAt: new Date(),
    };
    this.pages.set(pageId, published);
    return { ...published };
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
}

class MemoryGovernanceStore implements GovernanceRepository {
  async recordPageRevision(params: {
    tenantId: string;
    pageId: string;
    blocks: PageBlock[];
    createdBy: string;
  }): Promise<PageRevisionRecord> {
    return {
      id: crypto.randomUUID(),
      tenantId: params.tenantId,
      pageId: params.pageId,
      blocks: params.blocks,
      createdBy: params.createdBy,
      createdAt: new Date(),
    };
  }
  async listPageRevisions() {
    return [];
  }
  async restorePageRevision() {
    return null;
  }
  async listTrash() {
    return { sites: [], pages: [] };
  }
  async restoreSite() {
    return false;
  }
  async restorePage() {
    return false;
  }
  async purgeExpiredTrash() {
    return { deletedSites: 0, deletedPages: 0 };
  }
  async listAuditLogs() {
    return { items: [], total: 0 };
  }
}

async function makeSession(userId: string, tenantId: string, role: 'owner' | 'viewer') {
  const token = await signAccessToken({ userId, tenantId, role }, testEnv);
  const csrf = 'csrf-token-fb-123456';
  return {
    cookie: `${ACCESS_COOKIE_NAME}=${token}; ${CSRF_COOKIE_NAME}=${csrf}`,
    csrf,
  };
}

describe('Facebook Post Publisher & facebook_post block', () => {
  it('validates facebook_post blocks and enforces role, SSRF URL allowlist, and tenant isolation', async () => {
    const sitesStore = new MemorySitesStore();
    const pagesStore = new MemoryPagesStore();
    const now = new Date();

    sitesStore.sites.set(SITE_A, {
      id: SITE_A,
      tenantId: TENANT_A,
      slug: 'maria-cake',
      title: 'Maria Cake',
      theme: {},
      settings: {},
      isPublished: true,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    });
    pagesStore.pages.set(PAGE_A, {
      id: PAGE_A,
      tenantId: TENANT_A,
      siteId: SITE_A,
      slug: 'home',
      title: 'Home',
      seoTitle: null,
      seoDescription: null,
      seoImageUrl: null,
      canonicalUrl: null,
      status: 'draft',
      sortOrder: 0,
      blocks: [{ id: 'hero-1', type: 'hero', props: { heading: 'Welcome' } }],
      publishedBlocks: [],
      publishAt: null,
      publishedAt: null,
      createdAt: now,
      updatedAt: now,
    });

    const mockFetch: FetchLike = async () =>
      new Response(
        `<html><head>
          <meta property="og:title" content="Maria Cake" />
          <meta property="og:description" content="Fresh Cream Birthday Cake Special &amp; Custom Orders" />
          <meta property="og:image" content="https://scontent.example.com/fb-cake.jpg" />
        </head><body></body></html>`,
        { status: 200, headers: { 'content-type': 'text/html' } },
      );

    const app = createApp(testEnv, {
      sitesRepository: sitesStore,
      pagesRepository: pagesStore,
      governanceRepository: new MemoryGovernanceStore(),
      socialFetch: mockFetch,
    });

    const ownerA = await makeSession(OWNER_A, TENANT_A, 'owner');
    const viewerA = await makeSession(VIEWER_A, TENANT_A, 'viewer');
    const ownerB = await makeSession(OWNER_B, TENANT_B, 'owner');

    // Rejects non-Facebook SSRF preview targets (localhost / internal metadata / arbitrary hosts)
    const ssrfRes = await request(app)
      .post(`/api/v1/sites/${SITE_A}/facebook/preview`)
      .set('Cookie', ownerA.cookie)
      .set('X-CSRF-Token', ownerA.csrf)
      .send({ postUrl: 'http://169.254.169.254/latest/meta-data/' });
    expect(ssrfRes.status).toBe(400);

    // Preview fetches safe OG metadata for valid Facebook URL
    const previewRes = await request(app)
      .post(`/api/v1/sites/${SITE_A}/facebook/preview`)
      .set('Cookie', ownerA.cookie)
      .set('X-CSRF-Token', ownerA.csrf)
      .send({ postUrl: 'https://www.facebook.com/MariaCake/posts/101' });
    expect(previewRes.status).toBe(200);
    expect(previewRes.body.data.preview).toMatchObject({
      fetched: true,
      authorName: 'Maria Cake',
      caption: 'Fresh Cream Birthday Cake Special & Custom Orders',
      imageUrl: 'https://scontent.example.com/fb-cake.jpg',
    });

    // Viewer cannot publish -> 403
    const viewerForbidden = await request(app)
      .post(`/api/v1/sites/${SITE_A}/facebook/publish`)
      .set('Cookie', viewerA.cookie)
      .set('X-CSRF-Token', viewerA.csrf)
      .send({
        pageId: PAGE_A,
        authorName: 'Maria Cake',
        postUrl: 'https://www.facebook.com/MariaCake/posts/101',
        caption: 'Order now!',
      });
    expect(viewerForbidden.status).toBe(403);

    // Cross-tenant owner cannot publish onto Tenant A site -> 404
    const crossTenant = await request(app)
      .post(`/api/v1/sites/${SITE_A}/facebook/publish`)
      .set('Cookie', ownerB.cookie)
      .set('X-CSRF-Token', ownerB.csrf)
      .send({
        pageId: PAGE_A,
        authorName: 'Maria Cake',
        postUrl: 'https://www.facebook.com/MariaCake/posts/101',
        caption: 'Order now!',
      });
    expect(crossTenant.status).toBe(404);

    // Owner publishes FB post after hero and marks page live immediately
    const pubRes = await request(app)
      .post(`/api/v1/sites/${SITE_A}/facebook/publish`)
      .set('Cookie', ownerA.cookie)
      .set('X-CSRF-Token', ownerA.csrf)
      .send({
        pageId: PAGE_A,
        heading: 'From Our Facebook Page',
        authorName: 'Maria Cake',
        postUrl: 'https://www.facebook.com/MariaCake/posts/101',
        publishedDate: 'Today',
        caption: 'Fresh Cream Birthday Cake Special & Custom Orders',
        imageUrl: 'https://scontent.example.com/fb-cake.jpg',
        position: 'after_hero',
        publishNow: true,
      });
    expect(pubRes.status).toBe(201);
    expect(pubRes.body.data.page.status).toBe('published');
    expect(pubRes.body.data.page.blocks).toHaveLength(2);
    expect(pubRes.body.data.page.blocks[1].type).toBe('facebook_post');
    expect(pubRes.body.data.page.publishedBlocks).toHaveLength(2);

    // Rejects javascript: or non-Facebook postUrl in blocks schema
    const badBlock = pageBlocksArraySchema.safeParse([
      {
        id: 'fb-bad',
        type: 'facebook_post',
        props: {
          authorName: 'Evil',
          postUrl: 'https://evil.example.com/post',
          caption: 'hello',
        },
      },
    ]);
    expect(badBlock.success).toBe(false);
  });
});

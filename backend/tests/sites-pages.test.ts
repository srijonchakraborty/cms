import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { Env } from '../src/config/env.js';
import type { MenuItem, PageBlock, SiteSettings, SiteTheme } from '../src/db/types.js';
import type { MenuRecord, MenusRepository } from '../src/modules/menus/menus.repository.js';
import type { PageRecord, PagesRepository } from '../src/modules/pages/pages.repository.js';
import type { SiteRecord, SitesRepository } from '../src/modules/sites/sites.repository.js';
import {
  ACCESS_COOKIE_NAME,
  CSRF_COOKIE_NAME,
  signAccessToken,
} from '../src/utils/tokens.js';

const testEnv: Env = {
  NODE_ENV: 'test',
  PORT: 3000,
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/cms_test',
  JWT_SECRET: 'e'.repeat(48),
  JWT_EXPIRES_IN: '15m',
  REFRESH_TOKEN_EXPIRES_IN: '7d',
  FRONTEND_URL: 'http://localhost:4200',
};

const TENANT_A = '11111111-1111-4111-8111-111111111111';
const TENANT_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const OWNER_A = '22222222-2222-4222-8222-222222222222';
const VIEWER_A = '33333333-3333-4333-8333-333333333333';
const OWNER_B = '44444444-4444-4444-8444-444444444444';

class MemoryContentStore implements SitesRepository, PagesRepository, MenusRepository {
  sites = new Map<string, SiteRecord>();
  pages = new Map<string, PageRecord>();
  menus = new Map<string, MenuRecord>();
  maxSites = 2;
  maxPagesPerSite = 5;

  async list(
    tenantId: string,
    limit: number,
    offset: number,
  ): Promise<{ items: SiteRecord[]; total: number }> {
    const items = [...this.sites.values()].filter(
      (s) => s.tenantId === tenantId && s.deletedAt === null,
    );
    return { items: items.slice(offset, offset + limit), total: items.length };
  }

  async findById(tenantId: string, siteId: string): Promise<SiteRecord | null> {
    const site = this.sites.get(siteId);
    return site && site.tenantId === tenantId && site.deletedAt === null ? { ...site } : null;
  }

  async findBySlug(slug: string): Promise<SiteRecord | null> {
    for (const s of this.sites.values()) {
      if (s.slug === slug) return { ...s };
    }
    return null;
  }

  async create(params: {
    tenantId: string;
    actorUserId: string;
    title: string;
    slug: string;
    theme: SiteTheme;
    settings: SiteSettings;
  }): Promise<SiteRecord> {
    const activeCount = [...this.sites.values()].filter(
      (s) => s.tenantId === params.tenantId && s.deletedAt === null,
    ).length;
    if (activeCount >= this.maxSites) {
      throw new Error('TENANT_SITE_LIMIT_REACHED');
    }

    const now = new Date();
    const record: SiteRecord = {
      id: crypto.randomUUID(),
      tenantId: params.tenantId,
      slug: params.slug,
      title: params.title,
      theme: params.theme,
      settings: params.settings,
      isPublished: false,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.sites.set(record.id, record);
    return { ...record };
  }

  async update(
    tenantId: string,
    siteId: string,
    _actorUserId: string,
    patch: {
      title?: string;
      slug?: string;
      theme?: SiteTheme;
      settings?: SiteSettings;
      isPublished?: boolean;
    },
  ): Promise<SiteRecord | null> {
    const site = this.sites.get(siteId);
    if (!site || site.tenantId !== tenantId || site.deletedAt !== null) return null;
    const updated: SiteRecord = { ...site, ...patch, updatedAt: new Date() };
    this.sites.set(siteId, updated);
    return { ...updated };
  }

  async softDelete(tenantId: string, siteId: string): Promise<boolean> {
    const site = this.sites.get(siteId);
    if (!site || site.tenantId !== tenantId || site.deletedAt !== null) return false;
    site.deletedAt = new Date();
    site.isPublished = false;
    return true;
  }

  async siteExistsForTenant(tenantId: string, siteId: string): Promise<boolean> {
    const site = this.sites.get(siteId);
    return Boolean(site && site.tenantId === tenantId && site.deletedAt === null);
  }

  async listBySite(
    tenantId: string,
    siteId: string,
    limit: number,
    offset: number,
  ): Promise<{ items: PageRecord[]; total: number }> {
    const items = [...this.pages.values()]
      .filter((p) => p.tenantId === tenantId && p.siteId === siteId && p.deletedAt === null)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    return { items: items.slice(offset, offset + limit), total: items.length };
  }

  async findBySiteAndSlug(
    tenantId: string,
    siteId: string,
    slug: string,
  ): Promise<PageRecord | null> {
    for (const p of this.pages.values()) {
      if (p.tenantId === tenantId && p.siteId === siteId && p.slug === slug) {
        return { ...p };
      }
    }
    return null;
  }

  async createPageRecord(params: {
    tenantId: string;
    siteId: string;
    slug: string;
    title: string;
    seoTitle: string | null;
    seoDescription: string | null;
    seoImageUrl: string | null;
    canonicalUrl: string | null;
    sortOrder: number;
    blocks: PageBlock[];
  }): Promise<PageRecord> {
    const activeCount = [...this.pages.values()].filter(
      (p) => p.tenantId === params.tenantId && p.siteId === params.siteId && p.deletedAt === null,
    ).length;
    if (activeCount >= this.maxPagesPerSite) {
      throw new Error('TENANT_PAGE_LIMIT_REACHED');
    }

    const now = new Date();
    const record: PageRecord = {
      id: crypto.randomUUID(),
      tenantId: params.tenantId,
      siteId: params.siteId,
      slug: params.slug,
      title: params.title,
      seoTitle: params.seoTitle,
      seoDescription: params.seoDescription,
      seoImageUrl: params.seoImageUrl,
      canonicalUrl: params.canonicalUrl,
      status: 'draft',
      sortOrder: params.sortOrder,
      blocks: params.blocks,
      publishedBlocks: [],
      publishAt: null,
      publishedAt: null,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.pages.set(record.id, record);
    return { ...record };
  }

  async listBySiteMenus(tenantId: string, siteId: string): Promise<MenuRecord[]> {
    return [...this.menus.values()].filter((m) => m.tenantId === tenantId && m.siteId === siteId);
  }

  async upsert(params: {
    tenantId: string;
    siteId: string;
    actorUserId: string;
    name: string;
    items: MenuItem[];
  }): Promise<MenuRecord> {
    const existing = [...this.menus.values()].find(
      (m) => m.tenantId === params.tenantId && m.siteId === params.siteId && m.name === params.name,
    );
    const now = new Date();
    if (existing) {
      existing.items = params.items;
      existing.updatedAt = now;
      return { ...existing };
    }
    const created: MenuRecord = {
      id: crypto.randomUUID(),
      tenantId: params.tenantId,
      siteId: params.siteId,
      name: params.name,
      items: params.items,
      createdAt: now,
      updatedAt: now,
    };
    this.menus.set(created.id, created);
    return { ...created };
  }
}

class StorePagesAdapter implements PagesRepository {
  constructor(private readonly store: MemoryContentStore) {}

  siteExistsForTenant(tenantId: string, siteId: string) {
    return this.store.siteExistsForTenant(tenantId, siteId);
  }
  listBySite(tenantId: string, siteId: string, limit: number, offset: number) {
    return this.store.listBySite(tenantId, siteId, limit, offset);
  }
  async findById(tenantId: string, pageId: string): Promise<PageRecord | null> {
    const p = this.store.pages.get(pageId);
    return p && p.tenantId === tenantId && p.deletedAt === null ? { ...p } : null;
  }
  findBySiteAndSlug(tenantId: string, siteId: string, slug: string) {
    return this.store.findBySiteAndSlug(tenantId, siteId, slug);
  }
  create(params: Parameters<PagesRepository['create']>[0]) {
    return this.store.createPageRecord(params);
  }
  async update(
    tenantId: string,
    pageId: string,
    _actorUserId: string,
    patch: Parameters<PagesRepository['update']>[3],
  ): Promise<PageRecord | null> {
    const p = this.store.pages.get(pageId);
    if (!p || p.tenantId !== tenantId || p.deletedAt !== null) return null;
    const updated: PageRecord = { ...p, ...patch, updatedAt: new Date() };
    this.store.pages.set(pageId, updated);
    return { ...updated };
  }
  async softDelete(tenantId: string, pageId: string): Promise<boolean> {
    const p = this.store.pages.get(pageId);
    if (!p || p.tenantId !== tenantId || p.deletedAt !== null) return false;
    p.deletedAt = new Date();
    p.status = 'draft';
    return true;
  }
  async publishPage(tenantId: string, pageId: string): Promise<PageRecord | null> {
    const p = this.store.pages.get(pageId);
    if (!p || p.tenantId !== tenantId || p.deletedAt !== null) return null;
    p.status = 'published';
    p.publishedBlocks = p.blocks;
    p.publishedAt = new Date();
    return { ...p };
  }
  async schedulePage() {
    return null;
  }
  async publishDuePages() {
    return 0;
  }
}

class StoreMenusAdapter implements MenusRepository {
  constructor(private readonly store: MemoryContentStore) {}

  siteExistsForTenant(tenantId: string, siteId: string) {
    return this.store.siteExistsForTenant(tenantId, siteId);
  }
  listBySite(tenantId: string, siteId: string) {
    return this.store.listBySiteMenus(tenantId, siteId);
  }
  upsert(params: Parameters<MenusRepository['upsert']>[0]) {
    return this.store.upsert(params);
  }
}

async function makeSession(userId: string, tenantId: string, role: 'owner' | 'viewer') {
  const token = await signAccessToken({ userId, tenantId, role }, testEnv);
  const csrf = 'csrf-token-value-123456';
  return {
    cookie: `${ACCESS_COOKIE_NAME}=${token}; ${CSRF_COOKIE_NAME}=${csrf}`,
    csrf,
  };
}

describe('Task 4: Sites, Pages, Menus & Block Security', () => {
  it('enforces tenant isolation, quotas, role restrictions, and mass-assignment rejection on sites', async () => {
    const store = new MemoryContentStore();
    const app = createApp(testEnv, {
      sitesRepository: store,
      pagesRepository: new StorePagesAdapter(store),
      menusRepository: new StoreMenusAdapter(store),
    });

    const ownerA = await makeSession(OWNER_A, TENANT_A, 'owner');
    const viewerA = await makeSession(VIEWER_A, TENANT_A, 'viewer');
    const ownerB = await makeSession(OWNER_B, TENANT_B, 'owner');

    // Viewer cannot create site
    const viewerCreate = await request(app)
      .post('/api/v1/sites')
      .set('Cookie', viewerA.cookie)
      .set('X-CSRF-Token', viewerA.csrf)
      .send({ title: 'Viewer Site', slug: 'viewer-site' });
    expect(viewerCreate.status).toBe(403);

    // Mass assignment of tenantId rejected
    const massAssign = await request(app)
      .post('/api/v1/sites')
      .set('Cookie', ownerA.cookie)
      .set('X-CSRF-Token', ownerA.csrf)
      .send({ title: 'Evil', slug: 'evil-site', tenantId: TENANT_B });
    expect(massAssign.status).toBe(400);

    // Create site for Tenant A
    const siteRes = await request(app)
      .post('/api/v1/sites')
      .set('Cookie', ownerA.cookie)
      .set('X-CSRF-Token', ownerA.csrf)
      .send({
        title: 'Acme Site',
        slug: 'acme-site',
        theme: { primaryColor: '#2563eb' },
      });
    expect(siteRes.status).toBe(201);
    const siteId = String(siteRes.body.data.site.id);

    // Tenant B gets 404 for Tenant A's site on GET, PATCH, DELETE
    const crossGet = await request(app)
      .get(`/api/v1/sites/${siteId}`)
      .set('Cookie', ownerB.cookie);
    expect(crossGet.status).toBe(404);

    const crossPatch = await request(app)
      .patch(`/api/v1/sites/${siteId}`)
      .set('Cookie', ownerB.cookie)
      .set('X-CSRF-Token', ownerB.csrf)
      .send({ title: 'Hacked' });
    expect(crossPatch.status).toBe(404);

    const crossDelete = await request(app)
      .delete(`/api/v1/sites/${siteId}`)
      .set('Cookie', ownerB.cookie)
      .set('X-CSRF-Token', ownerB.csrf);
    expect(crossDelete.status).toBe(404);

    // Enforce maxSites limit (maxSites = 2)
    await request(app)
      .post('/api/v1/sites')
      .set('Cookie', ownerA.cookie)
      .set('X-CSRF-Token', ownerA.csrf)
      .send({ title: 'Acme Two', slug: 'acme-two' });

    const limitRes = await request(app)
      .post('/api/v1/sites')
      .set('Cookie', ownerA.cookie)
      .set('X-CSRF-Token', ownerA.csrf)
      .send({ title: 'Acme Three', slug: 'acme-three' });
    expect(limitRes.status).toBe(403);
    expect(limitRes.body.error.code).toBe('TENANT_LIMIT_REACHED');
  });

  it('sanitizes rich text, rejects script/unknown block types, and blocks cross-tenant page & menu access', async () => {
    const store = new MemoryContentStore();
    const app = createApp(testEnv, {
      sitesRepository: store,
      pagesRepository: new StorePagesAdapter(store),
      menusRepository: new StoreMenusAdapter(store),
    });

    const ownerA = await makeSession(OWNER_A, TENANT_A, 'owner');
    const ownerB = await makeSession(OWNER_B, TENANT_B, 'owner');

    const siteRes = await request(app)
      .post('/api/v1/sites')
      .set('Cookie', ownerA.cookie)
      .set('X-CSRF-Token', ownerA.csrf)
      .send({ title: 'Site A', slug: 'site-a' });
    const siteId = String(siteRes.body.data.site.id);

    // Reject unknown/script block type
    const badBlockType = await request(app)
      .post(`/api/v1/sites/${siteId}/pages`)
      .set('Cookie', ownerA.cookie)
      .set('X-CSRF-Token', ownerA.csrf)
      .send({
        slug: 'bad-page',
        title: 'Bad',
        blocks: [{ id: 'b1', type: 'custom_script', props: { code: 'alert(1)' } }],
      });
    expect(badBlockType.status).toBe(400);

    // Reject javascript: URL in button block
    const jsHref = await request(app)
      .post(`/api/v1/sites/${siteId}/pages`)
      .set('Cookie', ownerA.cookie)
      .set('X-CSRF-Token', ownerA.csrf)
      .send({
        slug: 'js-href',
        title: 'JS Href',
        blocks: [{ id: 'b1', type: 'button', props: { label: 'Click', href: 'javascript:alert(1)' } }],
      });
    expect(jsHref.status).toBe(400);

    // Sanitize XSS in text block rich text and keep publishedBlocks empty until publish
    const createPage = await request(app)
      .post(`/api/v1/sites/${siteId}/pages`)
      .set('Cookie', ownerA.cookie)
      .set('X-CSRF-Token', ownerA.csrf)
      .send({
        slug: 'home',
        title: 'Home',
        blocks: [
          {
            id: 't1',
            type: 'text',
            props: {
              body: '<p onclick="alert(1)">Hello</p><script>alert("xss")</script><a href="https://example.com" target="_blank">Link</a>',
            },
          },
        ],
      });
    expect(createPage.status).toBe(201);
    const createdPage = createPage.body.data.page;
    expect(createdPage.status).toBe('draft');
    expect(createdPage.publishedBlocks).toEqual([]);
    expect(createdPage.blocks[0].props.body).not.toContain('<script>');
    expect(createdPage.blocks[0].props.body).not.toContain('onclick');
    expect(createdPage.blocks[0].props.body).toContain('rel="noopener noreferrer"');

    // Cross-tenant page access returns 404
    const crossPageGet = await request(app)
      .get(`/api/v1/pages/${createdPage.id}`)
      .set('Cookie', ownerB.cookie);
    expect(crossPageGet.status).toBe(404);

    // Menu upsert & cross-tenant block
    const menuRes = await request(app)
      .put(`/api/v1/sites/${siteId}/menus`)
      .set('Cookie', ownerA.cookie)
      .set('X-CSRF-Token', ownerA.csrf)
      .send({
        name: 'Main Navigation',
        items: [{ id: 'm1', label: 'Home', pageSlug: 'home' }],
      });
    expect(menuRes.status).toBe(200);
    expect(menuRes.body.data.menu.items).toHaveLength(1);

    const crossMenu = await request(app)
      .get(`/api/v1/sites/${siteId}/menus`)
      .set('Cookie', ownerB.cookie);
    expect(crossMenu.status).toBe(404);
  });
});

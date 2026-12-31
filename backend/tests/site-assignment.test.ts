import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { Env } from '../src/config/env.js';
import type { PageBlock, UserRole } from '../src/db/types.js';
import type { PageRecord, PagesRepository } from '../src/modules/pages/pages.repository.js';
import type { SiteRecord, SitesRepository } from '../src/modules/sites/sites.repository.js';
import { ACCESS_COOKIE_NAME, CSRF_COOKIE_NAME, signAccessToken } from '../src/utils/tokens.js';

const testEnv: Env = {
  NODE_ENV: 'test',
  PORT: 3000,
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/cms_test',
  JWT_SECRET: 'z'.repeat(48),
  JWT_EXPIRES_IN: '15m',
  REFRESH_TOKEN_EXPIRES_IN: '7d',
  FRONTEND_URL: 'http://localhost:4200',
};

const TENANT_SYSTEM = '00000000-0000-4000-8000-000000000010';
const TENANT_CLIENT_A = '11111111-1111-4111-8111-111111111111';
const TENANT_CLIENT_B = '22222222-2222-4222-8222-222222222222';
const ADMIN_ID = '00000000-0000-4000-8000-000000000001';
const OWNER_A_ID = '33333333-3333-4333-8333-333333333333';
const OWNER_B_ID = '44444444-4444-4444-8444-444444444444';
const SITE_1_ID = '55555555-5555-4555-8555-555555555555';

class ExclusiveMemoryStore implements SitesRepository, PagesRepository {
  tenants = new Map<string, { id: string; name: string; slug: string; maxSites: number }>([
    [TENANT_SYSTEM, { id: TENANT_SYSTEM, name: 'Platform System', slug: 'platform-system', maxSites: 5 }],
    [TENANT_CLIENT_A, { id: TENANT_CLIENT_A, name: 'Client A Group', slug: 'client-a', maxSites: 2 }],
    [TENANT_CLIENT_B, { id: TENANT_CLIENT_B, name: 'Client B Group', slug: 'client-b', maxSites: 1 }],
  ]);
  sites = new Map<string, SiteRecord>();
  pages = new Map<string, PageRecord>();

  async list(tenantId: string, limit: number, offset: number) {
    const items = [...this.sites.values()].filter(
      (s) => s.tenantId === tenantId && s.deletedAt === null,
    );
    return { items: items.slice(offset, offset + limit), total: items.length };
  }

  async listAllTenants(limit: number, offset: number) {
    const items = [...this.sites.values()]
      .filter((s) => s.deletedAt === null)
      .map((s) => ({
        ...s,
        tenantName: this.tenants.get(s.tenantId)?.name,
        tenantSlug: this.tenants.get(s.tenantId)?.slug,
      }));
    return { items: items.slice(offset, offset + limit), total: items.length };
  }

  async findById(tenantId: string, siteId: string) {
    const s = this.sites.get(siteId);
    return s && s.tenantId === tenantId && s.deletedAt === null ? { ...s } : null;
  }

  async findByIdAcrossTenants(siteId: string) {
    const s = this.sites.get(siteId);
    return s && s.deletedAt === null ? { ...s } : null;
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

  async assignSiteToTenant(params: {
    siteId: string;
    targetTenantId: string;
    actorUserId: string;
  }) {
    const site = this.sites.get(params.siteId);
    if (!site || site.deletedAt !== null) throw new Error('SITE_NOT_FOUND');

    const target = this.tenants.get(params.targetTenantId);
    if (!target) throw new Error('TENANT_NOT_FOUND');

    const previousTenantId = site.tenantId;
    if (previousTenantId === params.targetTenantId) {
      return {
        site: { ...site, tenantName: target.name, tenantSlug: target.slug },
        previousTenantId,
        transferred: false,
      };
    }

    const activeCount = [...this.sites.values()].filter(
      (s) => s.tenantId === params.targetTenantId && s.deletedAt === null,
    ).length;
    if (activeCount >= target.maxSites) {
      throw new Error('TENANT_SITE_LIMIT_REACHED');
    }

    site.tenantId = params.targetTenantId;
    site.updatedAt = new Date();
    for (const p of this.pages.values()) {
      if (p.siteId === params.siteId) {
        p.tenantId = params.targetTenantId;
      }
    }

    return {
      site: { ...site, tenantName: target.name, tenantSlug: target.slug },
      previousTenantId,
      transferred: true,
    };
  }

  async siteExistsForTenant(tenantId: string, siteId: string) {
    const s = this.sites.get(siteId);
    return Boolean(s && s.tenantId === tenantId && s.deletedAt === null);
  }
  async listBySite(tenantId: string, siteId: string) {
    const items = [...this.pages.values()].filter(
      (p) => p.tenantId === tenantId && p.siteId === siteId,
    );
    return { items, total: items.length };
  }
  async findBySiteAndSlug() {
    return null;
  }
  async publishPage() {
    return null;
  }
  async schedulePage() {
    return null;
  }
  async publishDuePages() {
    return 0;
  }
  async createPageRecord(): Promise<PageRecord> {
    throw new Error('Unused');
  }
}

async function makeSession(userId: string, tenantId: string, role: UserRole) {
  const token = await signAccessToken({ userId, tenantId, role }, testEnv);
  const csrf = 'csrf-assign-12345';
  return {
    cookie: `${ACCESS_COOKIE_NAME}=${token}; ${CSRF_COOKIE_NAME}=${csrf}`,
    csrf,
  };
}

describe('Exclusive Site Assignment to Client Workspaces', () => {
  it('allows only platform_admin to assign a site exclusively to a single client group', async () => {
    const store = new ExclusiveMemoryStore();
    const now = new Date();

    store.sites.set(SITE_1_ID, {
      id: SITE_1_ID,
      tenantId: TENANT_SYSTEM,
      slug: 'maria-cake',
      title: "Maria's Cake Shop",
      theme: {},
      settings: {},
      isPublished: true,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    });
    store.pages.set(crypto.randomUUID(), {
      id: crypto.randomUUID(),
      tenantId: TENANT_SYSTEM,
      siteId: SITE_1_ID,
      slug: 'home',
      title: 'Home',
      seoTitle: null,
      seoDescription: null,
      seoImageUrl: null,
      canonicalUrl: null,
      status: 'published',
      sortOrder: 0,
      blocks: [] as PageBlock[],
      publishedBlocks: [] as PageBlock[],
      publishAt: null,
      publishedAt: now,
      createdAt: now,
      updatedAt: now,
    });

    const app = createApp(testEnv, {
      sitesRepository: store,
      pagesRepository: store,
    });

    const admin = await makeSession(ADMIN_ID, TENANT_SYSTEM, 'platform_admin');
    const ownerA = await makeSession(OWNER_A_ID, TENANT_CLIENT_A, 'owner');
    const ownerB = await makeSession(OWNER_B_ID, TENANT_CLIENT_B, 'owner');

    // Non-admin (owner) cannot assign sites -> 403
    const ownerForbidden = await request(app)
      .post(`/api/v1/sites/${SITE_1_ID}/assign`)
      .set('Cookie', ownerA.cookie)
      .set('X-CSRF-Token', ownerA.csrf)
      .send({ targetTenantId: TENANT_CLIENT_A });
    expect(ownerForbidden.status).toBe(403);

    // Admin assigns site exclusively to Client A
    const assignToA = await request(app)
      .post(`/api/v1/sites/${SITE_1_ID}/assign`)
      .set('Cookie', admin.cookie)
      .set('X-CSRF-Token', admin.csrf)
      .send({ targetTenantId: TENANT_CLIENT_A });
    expect(assignToA.status).toBe(200);
    expect(assignToA.body.data.transferred).toBe(true);
    expect(assignToA.body.data.site.tenantId).toBe(TENANT_CLIENT_A);

    // Client A owner sees the site & its pages; Client B does NOT
    const listA = await request(app).get('/api/v1/sites').set('Cookie', ownerA.cookie);
    expect(listA.body.data.items).toHaveLength(1);
    const pagesA = await request(app)
      .get(`/api/v1/sites/${SITE_1_ID}/pages`)
      .set('Cookie', ownerA.cookie);
    expect(pagesA.status).toBe(200);
    expect(pagesA.body.data.items).toHaveLength(1);

    const getB = await request(app).get(`/api/v1/sites/${SITE_1_ID}`).set('Cookie', ownerB.cookie);
    expect(getB.status).toBe(404);

    // Reassign exclusively from Client A to Client B -> Client A loses all access immediately
    const reassignToB = await request(app)
      .post(`/api/v1/sites/${SITE_1_ID}/assign`)
      .set('Cookie', admin.cookie)
      .set('X-CSRF-Token', admin.csrf)
      .send({ targetTenantId: TENANT_CLIENT_B });
    expect(reassignToB.status).toBe(200);
    expect(reassignToB.body.data.previousTenantId).toBe(TENANT_CLIENT_A);
    expect(reassignToB.body.data.site.tenantId).toBe(TENANT_CLIENT_B);

    const getAAfter = await request(app).get(`/api/v1/sites/${SITE_1_ID}`).set('Cookie', ownerA.cookie);
    expect(getAAfter.status).toBe(404);
    const pagesAAfter = await request(app)
      .get(`/api/v1/sites/${SITE_1_ID}/pages`)
      .set('Cookie', ownerA.cookie);
    expect(pagesAAfter.status).toBe(404);

    const listB = await request(app).get('/api/v1/sites').set('Cookie', ownerB.cookie);
    expect(listB.body.data.items).toHaveLength(1);
    expect(listB.body.data.items[0].id).toBe(SITE_1_ID);

    // Missing target tenant -> 404
    const missingTarget = await request(app)
      .post(`/api/v1/sites/${SITE_1_ID}/assign`)
      .set('Cookie', admin.cookie)
      .set('X-CSRF-Token', admin.csrf)
      .send({ targetTenantId: '99999999-9999-4999-8999-999999999999' });
    expect(missingTarget.status).toBe(404);
  });
});

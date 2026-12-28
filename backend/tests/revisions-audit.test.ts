import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { Env } from '../src/config/env.js';
import type { PageBlock } from '../src/db/types.js';
import {
  MAX_REVISIONS_PER_PAGE,
  type AuditLogRecord,
  type GovernanceRepository,
  type PageRevisionRecord,
  type TrashPageSummary,
  type TrashSiteSummary,
} from '../src/modules/governance/governance.repository.js';
import { GovernanceService } from '../src/modules/governance/governance.service.js';
import type { PageRecord, PagesRepository } from '../src/modules/pages/pages.repository.js';
import type { SiteRecord, SitesRepository } from '../src/modules/sites/sites.repository.js';
import type { TenantRecord, TenantsRepository } from '../src/modules/tenants/tenants.repository.js';
import { ACCESS_COOKIE_NAME, CSRF_COOKIE_NAME, signAccessToken } from '../src/utils/tokens.js';

const testEnv: Env = {
  NODE_ENV: 'test',
  PORT: 3000,
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/cms_test',
  JWT_SECRET: 'f'.repeat(48),
  JWT_EXPIRES_IN: '15m',
  REFRESH_TOKEN_EXPIRES_IN: '7d',
  FRONTEND_URL: 'http://localhost:4200',
};

const TENANT_A = '11111111-1111-4111-8111-111111111111';
const TENANT_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const OWNER_A = '22222222-2222-4222-8222-222222222222';
const EDITOR_A = '33333333-3333-4333-8333-333333333333';
const OWNER_B = '44444444-4444-4444-8444-444444444444';

class MemoryGovernanceStore
  implements GovernanceRepository, PagesRepository, SitesRepository, TenantsRepository
{
  tenants = new Map<string, TenantRecord>();
  sites = new Map<string, SiteRecord>();
  pages = new Map<string, PageRecord>();
  revisions: PageRevisionRecord[] = [];
  auditLogs: AuditLogRecord[] = [];

  async recordPageRevision(params: {
    tenantId: string;
    pageId: string;
    blocks: PageBlock[];
    createdBy: string;
  }): Promise<PageRevisionRecord> {
    const rev: PageRevisionRecord = {
      id: crypto.randomUUID(),
      tenantId: params.tenantId,
      pageId: params.pageId,
      blocks: params.blocks,
      createdBy: params.createdBy,
      createdAt: new Date(Date.now() + this.revisions.length),
    };
    this.revisions.unshift(rev);
    const forPage = this.revisions.filter((r) => r.pageId === params.pageId);
    if (forPage.length > MAX_REVISIONS_PER_PAGE) {
      const dropIds = new Set(forPage.slice(MAX_REVISIONS_PER_PAGE).map((r) => r.id));
      this.revisions = this.revisions.filter((r) => !dropIds.has(r.id));
    }
    return rev;
  }

  async listPageRevisions(tenantId: string, pageId: string): Promise<PageRevisionRecord[] | null> {
    const page = this.pages.get(pageId);
    if (!page || page.tenantId !== tenantId || page.deletedAt !== null) return null;
    return this.revisions.filter((r) => r.tenantId === tenantId && r.pageId === pageId);
  }

  async restorePageRevision(params: {
    tenantId: string;
    pageId: string;
    revisionId: string;
    actorUserId: string;
  }): Promise<{ pageId: string; blocks: PageBlock[] } | null> {
    const rev = this.revisions.find(
      (r) =>
        r.id === params.revisionId && r.pageId === params.pageId && r.tenantId === params.tenantId,
    );
    const page = this.pages.get(params.pageId);
    if (!rev || !page || page.tenantId !== params.tenantId || page.deletedAt !== null) return null;
    page.blocks = rev.blocks;
    return { pageId: page.id, blocks: page.blocks };
  }

  async listTrash(
    tenantId: string,
  ): Promise<{ sites: TrashSiteSummary[]; pages: TrashPageSummary[] }> {
    return {
      sites: [...this.sites.values()]
        .filter((s) => s.tenantId === tenantId && s.deletedAt !== null)
        .map((s) => ({ id: s.id, slug: s.slug, title: s.title, deletedAt: s.deletedAt! })),
      pages: [...this.pages.values()]
        .filter((p) => p.tenantId === tenantId && p.deletedAt !== null)
        .map((p) => ({
          id: p.id,
          siteId: p.siteId,
          slug: p.slug,
          title: p.title,
          deletedAt: p.deletedAt!,
        })),
    };
  }

  async restoreSite(tenantId: string, siteId: string): Promise<boolean> {
    const s = this.sites.get(siteId);
    if (!s || s.tenantId !== tenantId || s.deletedAt === null) return false;
    s.deletedAt = null;
    return true;
  }

  async restorePage(tenantId: string, pageId: string): Promise<boolean> {
    const p = this.pages.get(pageId);
    if (!p || p.tenantId !== tenantId || p.deletedAt === null) return false;
    const parent = this.sites.get(p.siteId);
    if (!parent || parent.deletedAt !== null) throw new Error('PARENT_SITE_DELETED');
    p.deletedAt = null;
    return true;
  }

  async purgeExpiredTrash(cutoffDate: Date): Promise<{ deletedSites: number; deletedPages: number }> {
    let deletedPages = 0;
    for (const [id, p] of this.pages.entries()) {
      if (p.deletedAt && p.deletedAt.getTime() < cutoffDate.getTime()) {
        this.pages.delete(id);
        deletedPages += 1;
      }
    }
    let deletedSites = 0;
    for (const [id, s] of this.sites.entries()) {
      if (s.deletedAt && s.deletedAt.getTime() < cutoffDate.getTime()) {
        this.sites.delete(id);
        deletedSites += 1;
      }
    }
    return { deletedSites, deletedPages };
  }

  async listAuditLogs(
    tenantId: string,
    filters: { entity?: string; action?: string; limit: number; offset: number },
  ): Promise<{ items: AuditLogRecord[]; total: number }> {
    const filtered = this.auditLogs.filter(
      (a) =>
        a.tenantId === tenantId &&
        (!filters.entity || a.entity === filters.entity) &&
        (!filters.action || a.action === filters.action),
    );
    return { items: filtered.slice(filters.offset, filters.offset + filters.limit), total: filtered.length };
  }

  // PagesRepository minimal methods
  async siteExistsForTenant(tenantId: string, siteId: string) {
    const s = this.sites.get(siteId);
    return Boolean(s && s.tenantId === tenantId && s.deletedAt === null);
  }
  async listBySite(tenantId: string, siteId: string, limit: number, offset: number) {
    const items = [...this.pages.values()].filter(
      (p) => p.tenantId === tenantId && p.siteId === siteId && p.deletedAt === null,
    );
    return { items: items.slice(offset, offset + limit), total: items.length };
  }
  async findBySiteAndSlug(tenantId: string, siteId: string, slug: string) {
    return (
      [...this.pages.values()].find(
        (p) => p.tenantId === tenantId && p.siteId === siteId && p.slug === slug,
      ) ?? null
    );
  }
  async create(params: Parameters<PagesRepository['create']>[0]): Promise<PageRecord> {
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
  async findById(tenantId: string, id: string): Promise<PageRecord | null>;
  async findById(tenantId: string, id: string): Promise<PageRecord | null> {
    const p = this.pages.get(id);
    if (p && p.tenantId === tenantId && p.deletedAt === null) return { ...p };
    return null;
  }
  async update(
    tenantId: string,
    pageId: string,
    actorUserId: string,
    patch: Parameters<PagesRepository['update']>[3],
  ): Promise<PageRecord | null> {
    const p = this.pages.get(pageId);
    if (!p || p.tenantId !== tenantId || p.deletedAt !== null) return null;
    const updated: PageRecord = { ...p, ...patch, updatedAt: new Date() };
    this.pages.set(pageId, updated);
    this.auditLogs.push({
      id: crypto.randomUUID(),
      tenantId,
      userId: actorUserId,
      action: 'page.updated',
      entity: 'page',
      entityId: pageId,
      metadata: {},
      createdAt: new Date(),
    });
    return { ...updated };
  }
  async softDelete(tenantId: string, id: string): Promise<boolean> {
    const p = this.pages.get(id);
    if (p && p.tenantId === tenantId && p.deletedAt === null) {
      p.deletedAt = new Date();
      return true;
    }
    const s = this.sites.get(id);
    if (s && s.tenantId === tenantId && s.deletedAt === null) {
      s.deletedAt = new Date();
      return true;
    }
    return false;
  }
  async publishPage(tenantId: string, pageId: string): Promise<PageRecord | null> {
    const p = this.pages.get(pageId);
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

  // SitesRepository extra methods
  async list(tenantId: string, limit: number, offset: number) {
    const items = [...this.sites.values()].filter((s) => s.tenantId === tenantId && s.deletedAt === null);
    return { items: items.slice(offset, offset + limit), total: items.length };
  }
  async findBySlug(slug: string) {
    return [...this.sites.values()].find((s) => s.slug === slug) ?? null;
  }
  async createSite(tenantId: string, slug: string, title: string): Promise<SiteRecord> {
    const now = new Date();
    const s: SiteRecord = {
      id: crypto.randomUUID(),
      tenantId,
      slug,
      title,
      theme: {},
      settings: {},
      isPublished: false,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.sites.set(s.id, s);
    return s;
  }

  // TenantsRepository
  async findById(tenantId: string) {
    return this.tenants.get(tenantId) ?? null;
  }
  async listTenants() {
    return { items: [], total: 0 };
  }
  async exportTenantData(tenantId: string) {
    const t = this.tenants.get(tenantId);
    if (!t) return null;
    return {
      exportedAt: new Date().toISOString(),
      tenant: { id: t.id, name: t.name, slug: t.slug },
      sites: [...this.sites.values()].filter((s) => s.tenantId === tenantId && s.deletedAt === null),
      pages: [...this.pages.values()].filter((p) => p.tenantId === tenantId && p.deletedAt === null),
      menus: [],
      media: [],
    };
  }
  async createTenantWithOwnerInvite() {
    throw new Error('unused');
  }
}

async function makeSession(userId: string, tenantId: string, role: 'owner' | 'editor') {
  const token = await signAccessToken({ userId, tenantId, role }, testEnv);
  const csrf = 'csrf-token-value-123456';
  return {
    cookie: `${ACCESS_COOKIE_NAME}=${token}; ${CSRF_COOKIE_NAME}=${csrf}`,
    csrf,
  };
}

describe('Task 4b: Page revisions, soft delete trash/restore, audit log & export', () => {
  it('records max 20 revisions on page saves and supports restoring an earlier revision', async () => {
    const store = new MemoryGovernanceStore();
    const now = new Date();
    store.tenants.set(TENANT_A, {
      id: TENANT_A,
      name: 'Tenant A',
      slug: 'tenant-a',
      storageUsedBytes: 0,
      maxSites: 3,
      maxPagesPerSite: 50,
      maxUsers: 10,
      maxStorageBytes: 100 * 1024 * 1024,
      createdAt: now,
      updatedAt: now,
    });
    const site = await store.createSite(TENANT_A, 'acme', 'Acme');
    const page = await store.create({
      tenantId: TENANT_A,
      siteId: site.id,
      actorUserId: OWNER_A,
      slug: 'home',
      title: 'Home',
      seoTitle: null,
      seoDescription: null,
      seoImageUrl: null,
      canonicalUrl: null,
      sortOrder: 0,
      blocks: [],
    });

    const app = createApp(testEnv, {
      governanceRepository: store,
      pagesRepository: store,
      tenantsRepository: {
        findById: (id) => store.findById(id),
        findBySlug: () => Promise.resolve(null),
        list: () => store.listTenants(),
        exportTenantData: (id) => store.exportTenantData(id),
        createTenantWithOwnerInvite: () => store.createTenantWithOwnerInvite(),
      },
    });

    const ownerA = await makeSession(OWNER_A, TENANT_A, 'owner');
    const ownerB = await makeSession(OWNER_B, TENANT_B, 'owner');

    // Save 22 updates -> only 20 latest revisions retained
    for (let i = 1; i <= 22; i += 1) {
      const res = await request(app)
        .patch(`/api/v1/pages/${page.id}`)
        .set('Cookie', ownerA.cookie)
        .set('X-CSRF-Token', ownerA.csrf)
        .send({
          blocks: [{ id: `h-${i}`, type: 'hero', props: { heading: `Version ${i}` } }],
        });
      expect(res.status).toBe(200);
    }

    const revRes = await request(app)
      .get(`/api/v1/pages/${page.id}/revisions`)
      .set('Cookie', ownerA.cookie);
    expect(revRes.status).toBe(200);
    expect(revRes.body.data.revisions).toHaveLength(20);

    // Cross-tenant revision read blocked with 404
    const crossRev = await request(app)
      .get(`/api/v1/pages/${page.id}/revisions`)
      .set('Cookie', ownerB.cookie);
    expect(crossRev.status).toBe(404);

    // Restore an older revision (Version 5)
    const targetRevision = revRes.body.data.revisions.find(
      (r: PageRevisionRecord) => (r.blocks[0]?.props['heading'] as string) === 'Version 5',
    );
    expect(targetRevision).toBeDefined();

    const restoreRes = await request(app)
      .post(`/api/v1/pages/${page.id}/revisions/${targetRevision.id}/restore`)
      .set('Cookie', ownerA.cookie)
      .set('X-CSRF-Token', ownerA.csrf);
    expect(restoreRes.status).toBe(200);
    expect(restoreRes.body.data.blocks[0].props.heading).toBe('Version 5');
  });

  it('lists trash, restores soft-deleted page, purges >30d items, lists audit logs, and exports tenant data', async () => {
    const store = new MemoryGovernanceStore();
    const now = new Date();
    store.tenants.set(TENANT_A, {
      id: TENANT_A,
      name: 'Tenant A',
      slug: 'tenant-a',
      storageUsedBytes: 0,
      maxSites: 3,
      maxPagesPerSite: 50,
      maxUsers: 10,
      maxStorageBytes: 100 * 1024 * 1024,
      createdAt: now,
      updatedAt: now,
    });
    const site = await store.createSite(TENANT_A, 'acme', 'Acme');
    const page = await store.create({
      tenantId: TENANT_A,
      siteId: site.id,
      actorUserId: OWNER_A,
      slug: 'about',
      title: 'About',
      seoTitle: null,
      seoDescription: null,
      seoImageUrl: null,
      canonicalUrl: null,
      sortOrder: 1,
      blocks: [],
    });
    const oldDeleted = await store.create({
      tenantId: TENANT_A,
      siteId: site.id,
      actorUserId: OWNER_A,
      slug: 'expired',
      title: 'Expired',
      seoTitle: null,
      seoDescription: null,
      seoImageUrl: null,
      canonicalUrl: null,
      sortOrder: 2,
      blocks: [],
    });
    store.pages.get(oldDeleted.id)!.deletedAt = new Date(Date.now() - 35 * 24 * 60 * 60 * 1000);

    const app = createApp(testEnv, {
      governanceRepository: store,
      pagesRepository: store,
      tenantsRepository: {
        findById: (id) => store.findById(id),
        findBySlug: () => Promise.resolve(null),
        list: () => store.listTenants(),
        exportTenantData: (id) => store.exportTenantData(id),
        createTenantWithOwnerInvite: () => store.createTenantWithOwnerInvite(),
      },
    });

    const ownerA = await makeSession(OWNER_A, TENANT_A, 'owner');
    const editorA = await makeSession(EDITOR_A, TENANT_A, 'editor');

    // Soft delete page
    const delRes = await request(app)
      .delete(`/api/v1/pages/${page.id}`)
      .set('Cookie', ownerA.cookie)
      .set('X-CSRF-Token', ownerA.csrf);
    expect(delRes.status).toBe(200);

    // Trash lists deleted pages
    const trashRes = await request(app).get('/api/v1/trash').set('Cookie', ownerA.cookie);
    expect(trashRes.status).toBe(200);
    expect(trashRes.body.data.pages.some((p: TrashPageSummary) => p.id === page.id)).toBe(true);

    // Restore deleted page
    const restoreRes = await request(app)
      .post(`/api/v1/pages/${page.id}/restore`)
      .set('Cookie', ownerA.cookie)
      .set('X-CSRF-Token', ownerA.csrf);
    expect(restoreRes.status).toBe(200);

    // Purge items deleted > 30 days ago
    const govService = new GovernanceService(store);
    const purged = await govService.purgeExpiredTrash(new Date());
    expect(purged.deletedPages).toBe(1);

    // Audit logs restricted to owner/platform_admin
    const editorAudit = await request(app).get('/api/v1/audit-logs').set('Cookie', editorA.cookie);
    expect(editorAudit.status).toBe(403);

    store.auditLogs.push({
      id: crypto.randomUUID(),
      tenantId: TENANT_B,
      userId: OWNER_B,
      action: 'site.created',
      entity: 'site',
      entityId: null,
      metadata: {},
      createdAt: new Date(),
    });
    store.auditLogs.push({
      id: crypto.randomUUID(),
      tenantId: TENANT_A,
      userId: OWNER_A,
      action: 'site.created',
      entity: 'site',
      entityId: site.id,
      metadata: {},
      createdAt: new Date(),
    });

    const ownerAudit = await request(app).get('/api/v1/audit-logs').set('Cookie', ownerA.cookie);
    expect(ownerAudit.status).toBe(200);
    expect(ownerAudit.body.data.items).toHaveLength(1);
    expect(ownerAudit.body.data.items[0].tenantId).toBe(TENANT_A);

    // Tenant data export returns attachment with only Tenant A data
    const exportRes = await request(app)
      .get('/api/v1/tenants/me/export')
      .set('Cookie', ownerA.cookie);
    expect(exportRes.status).toBe(200);
    expect(exportRes.headers['content-disposition']).toContain('tenant-export.json');
    expect(exportRes.body.data.tenant.id).toBe(TENANT_A);
    expect(exportRes.body.data.sites).toHaveLength(1);
  });
});

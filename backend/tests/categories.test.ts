import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { Env } from '../src/config/env.js';
import { buildCakeShopPages, CAKE_SHOP_CATEGORIES } from '../src/db/cake-shop-preset.js';
import type {
  CategoriesRepository,
  CategoryRecord,
} from '../src/modules/categories/categories.repository.js';
import { pageBlocksArraySchema } from '../src/modules/pages/blocks.schema.js';
import { ACCESS_COOKIE_NAME, CSRF_COOKIE_NAME, signAccessToken } from '../src/utils/tokens.js';

const testEnv: Env = {
  NODE_ENV: 'test',
  PORT: 3000,
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/cms_test',
  JWT_SECRET: 'k'.repeat(48),
  JWT_EXPIRES_IN: '15m',
  REFRESH_TOKEN_EXPIRES_IN: '7d',
  FRONTEND_URL: 'http://localhost:4200',
};

const TENANT_A = '11111111-1111-4111-8111-111111111111';
const TENANT_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const SITE_A = 'aaaaaaaa-1111-4111-8111-111111111111';
const OWNER_A = '22222222-2222-4222-8222-222222222222';
const VIEWER_A = '33333333-3333-4333-8333-333333333333';
const OWNER_B = '44444444-4444-4444-8444-444444444444';

class MemoryCategoriesStore implements CategoriesRepository {
  items = new Map<string, CategoryRecord>();

  async siteExistsForTenant(tenantId: string, siteId: string): Promise<boolean> {
    return tenantId === TENANT_A && siteId === SITE_A;
  }

  async listBySite(tenantId: string, siteId: string): Promise<CategoryRecord[]> {
    return [...this.items.values()]
      .filter((c) => c.tenantId === tenantId && c.siteId === siteId)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  }

  async findById(tenantId: string, categoryId: string): Promise<CategoryRecord | null> {
    const rec = this.items.get(categoryId);
    return rec && rec.tenantId === tenantId ? { ...rec } : null;
  }

  async findBySiteAndSlug(
    tenantId: string,
    siteId: string,
    slug: string,
    excludeCategoryId?: string,
  ): Promise<CategoryRecord | null> {
    for (const c of this.items.values()) {
      if (
        c.tenantId === tenantId &&
        c.siteId === siteId &&
        c.slug === slug &&
        c.id !== excludeCategoryId
      ) {
        return { ...c };
      }
    }
    return null;
  }

  async create(params: {
    tenantId: string;
    siteId: string;
    actorUserId: string;
    name: string;
    slug: string;
    description: string;
    sortOrder: number;
  }): Promise<CategoryRecord> {
    const now = new Date();
    const rec: CategoryRecord = {
      id: crypto.randomUUID(),
      tenantId: params.tenantId,
      siteId: params.siteId,
      name: params.name,
      slug: params.slug,
      description: params.description,
      sortOrder: params.sortOrder,
      createdAt: now,
      updatedAt: now,
    };
    this.items.set(rec.id, rec);
    return { ...rec };
  }

  async update(
    tenantId: string,
    categoryId: string,
    _actorUserId: string,
    patch: {
      name?: string;
      slug?: string;
      description?: string;
      sortOrder?: number;
    },
  ): Promise<CategoryRecord | null> {
    const rec = this.items.get(categoryId);
    if (!rec || rec.tenantId !== tenantId) return null;
    const updated: CategoryRecord = {
      ...rec,
      ...patch,
      updatedAt: new Date(),
    };
    this.items.set(categoryId, updated);
    return { ...updated };
  }

  async delete(tenantId: string, categoryId: string): Promise<boolean> {
    const rec = this.items.get(categoryId);
    if (!rec || rec.tenantId !== tenantId) return false;
    this.items.delete(categoryId);
    return true;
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

describe('Site Categories & Gallery Category Filtering', () => {
  it('supports category CRUD, role checks, duplicate slug guard, and tenant isolation', async () => {
    const store = new MemoryCategoriesStore();
    const app = createApp(testEnv, { categoriesRepository: store });

    const ownerA = await makeSession(OWNER_A, TENANT_A, 'owner');
    const viewerA = await makeSession(VIEWER_A, TENANT_A, 'viewer');
    const ownerB = await makeSession(OWNER_B, TENANT_B, 'owner');

    // Viewer cannot create
    const viewerCreate = await request(app)
      .post(`/api/v1/sites/${SITE_A}/categories`)
      .set('Cookie', viewerA.cookie)
      .set('X-CSRF-Token', viewerA.csrf)
      .send({ name: 'Halud', slug: 'halud' });
    expect(viewerCreate.status).toBe(403);

    // Owner creates categories
    const createRes = await request(app)
      .post(`/api/v1/sites/${SITE_A}/categories`)
      .set('Cookie', ownerA.cookie)
      .set('X-CSRF-Token', ownerA.csrf)
      .send({
        name: 'Office Event',
        slug: 'office-event',
        description: 'Corporate celebration cakes',
        sortOrder: 1,
      });
    expect(createRes.status).toBe(201);
    const categoryId = createRes.body.data.category.id as string;

    // Duplicate slug rejected
    const dupRes = await request(app)
      .post(`/api/v1/sites/${SITE_A}/categories`)
      .set('Cookie', ownerA.cookie)
      .set('X-CSRF-Token', ownerA.csrf)
      .send({ name: 'Office Party', slug: 'office-event' });
    expect(dupRes.status).toBe(409);

    // Mass-assignment rejected
    const extraFieldRes = await request(app)
      .post(`/api/v1/sites/${SITE_A}/categories`)
      .set('Cookie', ownerA.cookie)
      .set('X-CSRF-Token', ownerA.csrf)
      .send({ name: 'Halud', slug: 'halud', tenantId: TENANT_B });
    expect(extraFieldRes.status).toBe(400);

    // Viewer can list
    const listRes = await request(app)
      .get(`/api/v1/sites/${SITE_A}/categories`)
      .set('Cookie', viewerA.cookie);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.categories).toHaveLength(1);

    // Tenant B gets 404 on Tenant A site & category
    const crossList = await request(app)
      .get(`/api/v1/sites/${SITE_A}/categories`)
      .set('Cookie', ownerB.cookie);
    expect(crossList.status).toBe(404);

    const crossPatch = await request(app)
      .patch(`/api/v1/categories/${categoryId}`)
      .set('Cookie', ownerB.cookie)
      .set('X-CSRF-Token', ownerB.csrf)
      .send({ name: 'Hacked' });
    expect(crossPatch.status).toBe(404);

    // Owner updates and deletes
    const patchRes = await request(app)
      .patch(`/api/v1/categories/${categoryId}`)
      .set('Cookie', ownerA.cookie)
      .set('X-CSRF-Token', ownerA.csrf)
      .send({ name: 'Marriage & Office Event', sortOrder: 2 });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.category.name).toBe('Marriage & Office Event');

    const delRes = await request(app)
      .delete(`/api/v1/categories/${categoryId}`)
      .set('Cookie', ownerA.cookie)
      .set('X-CSRF-Token', ownerA.csrf);
    expect(delRes.status).toBe(200);
  });

  it('validates gallery blocks with occasion categories and Cake Shop preset', () => {
    expect(CAKE_SHOP_CATEGORIES).toEqual([
      'Birthday',
      'Office Event',
      'Anniversary',
      'Welcome',
      'Marriage',
      'Halud',
    ]);

    const pages = buildCakeShopPages('maria-cake', 'Maria Cake');
    for (const page of pages) {
      const parsed = pageBlocksArraySchema.safeParse(page.blocks);
      expect(parsed.success).toBe(true);
    }

    const bad = pageBlocksArraySchema.safeParse([
      {
        id: 'gal_1',
        type: 'gallery',
        props: {
          heading: 'Cakes',
          categories: ['Birthday', 'Halud'],
          showCategoryFilter: true,
          images: [
            {
              url: 'https://example.com/cake.jpg',
              alt: 'Halud Cake',
              category: 'Halud',
              extra: 'forbidden',
            },
          ],
        },
      },
    ]);
    expect(bad.success).toBe(false);
  });
});

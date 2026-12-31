import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { Env } from '../src/config/env.js';
import type { PageBlock } from '../src/db/types.js';
import type {
  PageRecord,
  PagesRepository,
  PageTranslationRecord,
} from '../src/modules/pages/pages.repository.js';
import { siteSettingsSchema } from '../src/modules/sites/sites.schema.js';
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

class MemoryTranslatedPagesStore implements PagesRepository {
  page: PageRecord = {
    id: PAGE_A,
    tenantId: TENANT_A,
    siteId: SITE_A,
    slug: 'home',
    title: 'Home',
    seoTitle: null,
    seoDescription: null,
    seoImageUrl: null,
    canonicalUrl: null,
    status: 'published',
    sortOrder: 0,
    blocks: [],
    publishedBlocks: [],
    publishAt: null,
    publishedAt: new Date(),
    deletedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  translations = new Map<string, PageTranslationRecord>();

  async siteExistsForTenant(tenantId: string, siteId: string) {
    return tenantId === TENANT_A && siteId === SITE_A;
  }
  async listBySite() {
    return { items: [this.page], total: 1 };
  }
  async findById(tenantId: string, pageId: string) {
    return tenantId === TENANT_A && pageId === PAGE_A ? { ...this.page } : null;
  }
  async findBySiteAndSlug() {
    return null;
  }
  async create(): Promise<PageRecord> {
    throw new Error('unused');
  }
  async update() {
    return null;
  }
  async softDelete() {
    return false;
  }
  async publishPage() {
    return this.page;
  }
  async schedulePage() {
    return null;
  }
  async publishDuePages() {
    return 0;
  }
  async listTranslations(tenantId: string, pageId: string): Promise<PageTranslationRecord[]> {
    if (tenantId !== TENANT_A || pageId !== PAGE_A) return [];
    return [...this.translations.values()];
  }
  async upsertTranslation(params: {
    tenantId: string;
    siteId: string;
    pageId: string;
    actorUserId: string;
    locale: string;
    title: string;
    seoTitle: string | null;
    seoDescription: string | null;
    blocks: PageBlock[];
    publish?: boolean;
  }): Promise<PageTranslationRecord> {
    const key = `${params.pageId}:${params.locale}`;
    const existing = this.translations.get(key);
    const now = new Date();
    const rec: PageTranslationRecord = {
      id: existing?.id ?? crypto.randomUUID(),
      tenantId: params.tenantId,
      siteId: params.siteId,
      pageId: params.pageId,
      locale: params.locale,
      title: params.title,
      seoTitle: params.seoTitle,
      seoDescription: params.seoDescription,
      blocks: params.blocks,
      publishedBlocks: params.publish ? params.blocks : existing?.publishedBlocks ?? [],
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    this.translations.set(key, rec);
    return rec;
  }
  async deleteTranslation(tenantId: string, pageId: string, locale: string): Promise<boolean> {
    if (tenantId !== TENANT_A) return false;
    return this.translations.delete(`${pageId}:${locale}`);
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

describe('Multi-language (i18n) page translations & site settings', () => {
  it('supports English, Bangla, and custom future locales in siteSettingsSchema', () => {
    const parsed = siteSettingsSchema.safeParse({
      defaultLocale: 'en',
      showLanguageSwitcher: false,
      supportedLocales: [
        { code: 'en', name: 'English', nativeName: 'English', dir: 'ltr' },
        { code: 'bn', name: 'Bangla', nativeName: 'বাংলা', dir: 'ltr' },
        { code: 'ar', name: 'Arabic', nativeName: 'العربية', dir: 'rtl' },
      ],
      localizedSettings: {
        bn: { title: 'মারিয়া কেক', footerText: 'সর্বস্বত্ব সংরক্ষিত' },
      },
    });
    expect(parsed.success).toBe(true);
  });

  it('enforces RBAC, tenant isolation, locale validation, and XSS sanitization on page translations', async () => {
    const store = new MemoryTranslatedPagesStore();
    const app = createApp(testEnv, { pagesRepository: store });

    const ownerA = await makeSession(OWNER_A, TENANT_A, 'owner');
    const viewerA = await makeSession(VIEWER_A, TENANT_A, 'viewer');
    const ownerB = await makeSession(OWNER_B, TENANT_B, 'owner');

    // Viewer cannot upsert translation
    const viewerRes = await request(app)
      .put(`/api/v1/pages/${PAGE_A}/translations/bn`)
      .set('Cookie', viewerA.cookie)
      .set('X-CSRF-Token', viewerA.csrf)
      .send({ title: 'হোম', blocks: [] });
    expect(viewerRes.status).toBe(403);

    // Invalid locale rejected
    const badLocale = await request(app)
      .put(`/api/v1/pages/${PAGE_A}/translations/invalid_locale_999`)
      .set('Cookie', ownerA.cookie)
      .set('X-CSRF-Token', ownerA.csrf)
      .send({ title: 'Bad', blocks: [] });
    expect(badLocale.status).toBe(400);

    // Owner saves Bangla translation with script tag -> XSS stripped
    const upsertRes = await request(app)
      .put(`/api/v1/pages/${PAGE_A}/translations/bn`)
      .set('Cookie', ownerA.cookie)
      .set('X-CSRF-Token', ownerA.csrf)
      .send({
        title: 'হোম',
        seoTitle: 'মারিয়া কেক',
        blocks: [
          {
            id: 'txt-1',
            type: 'text',
            props: {
              heading: 'স্বাগতম',
              body: '<p>তাজা কেক</p><script>alert(1)</script>',
            },
          },
        ],
        publish: true,
      });
    expect(upsertRes.status).toBe(200);
    expect(upsertRes.body.data.translation.locale).toBe('bn');
    expect(upsertRes.body.data.translation.publishedBlocks[0].props.body).toBe('<p>তাজা কেক</p>');

    // Tenant B gets 404
    const crossGet = await request(app)
      .get(`/api/v1/pages/${PAGE_A}/translations`)
      .set('Cookie', ownerB.cookie);
    expect(crossGet.status).toBe(404);

    // Owner lists and deletes
    const listRes = await request(app)
      .get(`/api/v1/pages/${PAGE_A}/translations`)
      .set('Cookie', ownerA.cookie);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.translations).toHaveLength(1);

    const delRes = await request(app)
      .delete(`/api/v1/pages/${PAGE_A}/translations/bn`)
      .set('Cookie', ownerA.cookie)
      .set('X-CSRF-Token', ownerA.csrf);
    expect(delRes.status).toBe(200);
  });
});

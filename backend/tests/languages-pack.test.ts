import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { Env } from '../src/config/env.js';
import type {
  ImportLanguagePackResult,
  LanguagesRepository,
  SiteLanguagePack,
} from '../src/modules/languages/languages.repository.js';
import type { ImportSiteLanguagePackInput } from '../src/modules/languages/languages.schema.js';
import { ACCESS_COOKIE_NAME, CSRF_COOKIE_NAME, signAccessToken } from '../src/utils/tokens.js';

const testEnv: Env = {
  NODE_ENV: 'test',
  PORT: 3000,
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/cms_test',
  JWT_SECRET: 'p'.repeat(48),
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

class MemoryLanguagesPackStore implements LanguagesRepository {
  pack: SiteLanguagePack = {
    format: 'cms-language-pack-v1',
    exportedAt: '2026-12-31T00:00:00.000Z',
    site: { slug: 'maria-cake', title: 'Maria Cake' },
    defaultLocale: 'en',
    showLanguageSwitcher: true,
    supportedLocales: [
      { code: 'en', name: 'English', nativeName: 'English', dir: 'ltr' },
      { code: 'bn', name: 'Bangla', nativeName: 'বাংলা', dir: 'ltr' },
    ],
    localizedSettings: {
      bn: { title: 'মারিয়া কেক' },
    },
    menus: [{ name: 'Main', items: [{ id: 'nav-home', labelTranslations: { bn: 'হোম' } }] }],
    categories: [{ slug: 'birthday', translations: { bn: { name: 'জন্মদিন', description: 'জন্মদিনের কেক' } } }],
    pages: [
      {
        slug: 'home',
        title: 'Home',
        translations: {
          bn: {
            title: 'হোম',
            seoTitle: 'মারিয়া কেক',
            seoDescription: null,
            blocks: [{ id: 'h1', type: 'hero', props: { heading: 'স্বাগতম' } }],
          },
        },
      },
    ],
    localizationEntries: [
      { key: 'public.promo', description: 'Banner', values: { en: 'Fresh', bn: 'তাজা' } },
    ],
  };

  async siteExistsForTenant(tenantId: string, siteId: string) {
    return tenantId === TENANT_A && siteId === SITE_A;
  }

  async exportLanguagePack(tenantId: string, siteId: string, localeFilter?: string) {
    if (tenantId !== TENANT_A || siteId !== SITE_A) return null;
    if (!localeFilter) return this.pack;
    return {
      ...this.pack,
      supportedLocales: this.pack.supportedLocales.filter((l) => l.code === localeFilter),
    };
  }

  async importLanguagePack(
    tenantId: string,
    siteId: string,
    _actorUserId: string,
    incoming: ImportSiteLanguagePackInput,
  ): Promise<ImportLanguagePackResult | null> {
    if (tenantId !== TENANT_A || siteId !== SITE_A) return null;
    if (incoming.defaultLocale) this.pack.defaultLocale = incoming.defaultLocale;
    return {
      localesCount: incoming.supportedLocales?.length ?? 2,
      updatedMenusCount: incoming.menus?.length ?? 0,
      updatedCategoriesCount: incoming.categories?.length ?? 0,
      updatedPagesCount: incoming.pages?.length ?? 0,
      importedKeysCount: incoming.localizationEntries?.length ?? 0,
    };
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

describe('Site Language Pack Export & Import API', () => {
  it('exports full or single-locale packs, imports safely with RBAC & tenant isolation', async () => {
    const store = new MemoryLanguagesPackStore();
    const app = createApp(testEnv, { languagesRepository: store });

    const ownerA = await makeSession(OWNER_A, TENANT_A, 'owner');
    const viewerA = await makeSession(VIEWER_A, TENANT_A, 'viewer');
    const ownerB = await makeSession(OWNER_B, TENANT_B, 'owner');

    // Export full pack (English default + Bangla)
    const expAll = await request(app)
      .get(`/api/v1/sites/${SITE_A}/languages/export`)
      .set('Cookie', viewerA.cookie);
    expect(expAll.status).toBe(200);
    expect(expAll.body.data.pack.defaultLocale).toBe('en');
    expect(expAll.body.data.pack.supportedLocales).toHaveLength(2);

    // Export single locale (?locale=bn)
    const expBn = await request(app)
      .get(`/api/v1/sites/${SITE_A}/languages/export?locale=bn`)
      .set('Cookie', viewerA.cookie);
    expect(expBn.status).toBe(200);
    expect(expBn.body.data.pack.supportedLocales).toHaveLength(1);

    // Viewer cannot import
    const viewerImp = await request(app)
      .post(`/api/v1/sites/${SITE_A}/languages/import`)
      .set('Cookie', viewerA.cookie)
      .set('X-CSRF-Token', viewerA.csrf)
      .send({ defaultLocale: 'en' });
    expect(viewerImp.status).toBe(403);

    // Cross-tenant export/import returns 404
    const crossExp = await request(app)
      .get(`/api/v1/sites/${SITE_A}/languages/export`)
      .set('Cookie', ownerB.cookie);
    expect(crossExp.status).toBe(404);

    // Owner imports language pack with new Hindi locale
    const impRes = await request(app)
      .post(`/api/v1/sites/${SITE_A}/languages/import`)
      .set('Cookie', ownerA.cookie)
      .set('X-CSRF-Token', ownerA.csrf)
      .send({
        format: 'cms-language-pack-v1',
        defaultLocale: 'en',
        supportedLocales: [
          { code: 'en', name: 'English', nativeName: 'English', dir: 'ltr' },
          { code: 'bn', name: 'Bangla', nativeName: 'বাংলা', dir: 'ltr' },
          { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', dir: 'ltr' },
        ],
        categories: [{ slug: 'birthday', translations: { hi: { name: 'जन्मदिन' } } }],
        pages: [
          {
            slug: 'home',
            translations: {
              hi: { title: 'होम', blocks: [{ id: 'h1', type: 'hero', props: { heading: 'नमस्ते' } }] },
            },
          },
        ],
        localizationEntries: [
          { key: 'public.promo', values: { en: 'Fresh', bn: 'তাজা', hi: 'ताज़ा' } },
        ],
      });
    expect(impRes.status).toBe(200);
    expect(impRes.body.data).toEqual({
      localesCount: 3,
      updatedMenusCount: 0,
      updatedCategoriesCount: 1,
      updatedPagesCount: 1,
      importedKeysCount: 1,
    });
  });
});

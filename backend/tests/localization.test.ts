import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { Env } from '../src/config/env.js';
import type {
  LocalizationEntryRecord,
  LocalizationRepository,
} from '../src/modules/localization/localization.repository.js';
import type { LocalizationScope } from '../src/modules/localization/localization.schema.js';
import { ACCESS_COOKIE_NAME, CSRF_COOKIE_NAME, signAccessToken } from '../src/utils/tokens.js';

const testEnv: Env = {
  NODE_ENV: 'test',
  PORT: 3000,
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/cms_test',
  JWT_SECRET: 'n'.repeat(48),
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

class MemoryLocalizationStore implements LocalizationRepository {
  entries = new Map<string, LocalizationEntryRecord>();

  async siteExistsForTenant(tenantId: string, siteId: string) {
    return tenantId === TENANT_A && siteId === SITE_A;
  }

  async listEntries(
    tenantId: string,
    filters: { scope?: LocalizationScope; siteId?: string },
  ): Promise<LocalizationEntryRecord[]> {
    return [...this.entries.values()].filter(
      (e) =>
        e.tenantId === tenantId &&
        (!filters.scope || e.scope === filters.scope) &&
        (!filters.siteId || e.siteId === filters.siteId),
    );
  }

  async upsertEntry(params: {
    tenantId: string;
    siteId: string | null;
    actorUserId: string;
    scope: LocalizationScope;
    key: string;
    description: string;
    values: Record<string, string>;
    publish: boolean;
  }): Promise<LocalizationEntryRecord> {
    const existing = [...this.entries.values()].find(
      (e) =>
        e.tenantId === params.tenantId &&
        e.scope === params.scope &&
        e.siteId === params.siteId &&
        e.key === params.key,
    );
    const now = new Date();
    const merged = { ...(existing?.values ?? {}), ...params.values };
    const rec: LocalizationEntryRecord = {
      id: existing?.id ?? crypto.randomUUID(),
      tenantId: params.tenantId,
      siteId: params.siteId,
      scope: params.scope,
      key: params.key,
      description: params.description || existing?.description || '',
      values: merged,
      publishedValues: params.publish ? merged : existing?.publishedValues ?? {},
      status: params.publish ? 'published' : existing?.status ?? 'draft',
      publishedAt: params.publish ? now : existing?.publishedAt ?? null,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    this.entries.set(rec.id, rec);
    return rec;
  }

  async importEntries(params: {
    tenantId: string;
    siteId: string | null;
    actorUserId: string;
    scope: LocalizationScope;
    entries: Array<{ key: string; description: string; values: Record<string, string> }>;
    publish: boolean;
    overwriteExisting: boolean;
  }) {
    let createdCount = 0;
    for (const item of params.entries) {
      await this.upsertEntry({
        tenantId: params.tenantId,
        siteId: params.siteId,
        actorUserId: params.actorUserId,
        scope: params.scope,
        key: item.key,
        description: item.description,
        values: item.values,
        publish: params.publish,
      });
      createdCount += 1;
    }
    return { createdCount, updatedCount: 0 };
  }

  async publishEntries(
    tenantId: string,
    _actorUserId: string,
    filters: { scope?: LocalizationScope; siteId?: string; ids?: string[] },
  ) {
    let count = 0;
    for (const rec of this.entries.values()) {
      if (rec.tenantId !== tenantId) continue;
      if (filters.scope && rec.scope !== filters.scope) continue;
      if (filters.siteId && rec.siteId !== filters.siteId) continue;
      if (filters.ids && !filters.ids.includes(rec.id)) continue;
      rec.publishedValues = { ...rec.values };
      rec.status = 'published';
      rec.publishedAt = new Date();
      count += 1;
    }
    return count;
  }

  async deleteEntry(tenantId: string, entryId: string) {
    const rec = this.entries.get(entryId);
    if (!rec || rec.tenantId !== tenantId) return false;
    this.entries.delete(entryId);
    return true;
  }

  async getPublishedCmsBundles(tenantId: string) {
    const byLoc = new Map<string, Map<string, string>>();
    for (const rec of this.entries.values()) {
      if (rec.tenantId !== tenantId || rec.scope !== 'cms' || rec.status !== 'published') continue;
      for (const [loc, val] of Object.entries(rec.publishedValues)) {
        let locMap = byLoc.get(loc);
        if (!locMap) {
          locMap = new Map<string, string>();
          byLoc.set(loc, locMap);
        }
        locMap.set(rec.key, val);
      }
    }
    return Object.fromEntries([...byLoc.entries()].map(([loc, m]) => [loc, Object.fromEntries(m)]));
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

describe('Localization Portal (CMS & Website key-value publishing)', () => {
  it('supports draft/publish multi-language keys for CMS and sites, role limits, and tenant isolation', async () => {
    const store = new MemoryLocalizationStore();
    const app = createApp(testEnv, { localizationRepository: store });

    const ownerA = await makeSession(OWNER_A, TENANT_A, 'owner');
    const viewerA = await makeSession(VIEWER_A, TENANT_A, 'viewer');
    const ownerB = await makeSession(OWNER_B, TENANT_B, 'owner');

    // Viewer cannot write
    const viewerWrite = await request(app)
      .put('/api/v1/localization')
      .set('Cookie', viewerA.cookie)
      .set('X-CSRF-Token', viewerA.csrf)
      .send({
        scope: 'cms',
        key: 'nav.sites',
        values: { en: 'Websites', bn: 'ওয়েবসাইটসমূহ' },
      });
    expect(viewerWrite.status).toBe(403);

    // Invalid scope/siteId combination rejected
    const badScope = await request(app)
      .put('/api/v1/localization')
      .set('Cookie', ownerA.cookie)
      .set('X-CSRF-Token', ownerA.csrf)
      .send({
        scope: 'site',
        key: 'public.promo',
        values: { en: 'Fresh daily' },
      });
    expect(badScope.status).toBe(400);

    // Save draft CMS key (not yet in published cms-bundle)
    const draftRes = await request(app)
      .put('/api/v1/localization')
      .set('Cookie', ownerA.cookie)
      .set('X-CSRF-Token', ownerA.csrf)
      .send({
        scope: 'cms',
        key: 'nav.sites',
        description: 'Sidebar navigation label',
        values: { en: 'My Websites', bn: 'আমার ওয়েবসাইট', hi: 'मेरी वेबसाइट' },
        publish: false,
      });
    expect(draftRes.status).toBe(200);
    expect(draftRes.body.data.entry.status).toBe('draft');

    const bundleBefore = await request(app)
      .get('/api/v1/localization/cms-bundle')
      .set('Cookie', viewerA.cookie);
    expect(bundleBefore.status).toBe(200);
    expect(bundleBefore.body.data.bundles).toEqual({});

    // Publish all CMS keys -> now visible in cms-bundle
    const pubRes = await request(app)
      .post('/api/v1/localization/publish')
      .set('Cookie', ownerA.cookie)
      .set('X-CSRF-Token', ownerA.csrf)
      .send({ scope: 'cms' });
    expect(pubRes.status).toBe(200);
    expect(pubRes.body.data.publishedCount).toBe(1);

    const bundleAfter = await request(app)
      .get('/api/v1/localization/cms-bundle')
      .set('Cookie', viewerA.cookie);
    expect(bundleAfter.body.data.bundles.bn['nav.sites']).toBe('আমার ওয়েবসাইট');
    expect(bundleAfter.body.data.bundles.hi['nav.sites']).toBe('मेरी वेबसाइट');

    // Site-scoped import + cross-tenant protection
    const crossImport = await request(app)
      .post('/api/v1/localization/import')
      .set('Cookie', ownerB.cookie)
      .set('X-CSRF-Token', ownerB.csrf)
      .send({
        scope: 'site',
        siteId: SITE_A,
        entries: [{ key: 'public.promo', values: { en: 'Hacked' } }],
      });
    expect(crossImport.status).toBe(404);

    const siteImport = await request(app)
      .post('/api/v1/localization/import')
      .set('Cookie', ownerA.cookie)
      .set('X-CSRF-Token', ownerA.csrf)
      .send({
        scope: 'site',
        siteId: SITE_A,
        entries: [{ key: 'public.promo', values: { en: 'Baked fresh daily', bn: 'প্রতিদিন তাজা তৈরি' } }],
        publish: true,
      });
    expect(siteImport.status).toBe(200);
    expect(siteImport.body.data.createdCount).toBe(1);

    // Delete entry
    const entryId = draftRes.body.data.entry.id as string;
    const delRes = await request(app)
      .delete(`/api/v1/localization/${entryId}`)
      .set('Cookie', ownerA.cookie)
      .set('X-CSRF-Token', ownerA.csrf);
    expect(delRes.status).toBe(200);
  });
});

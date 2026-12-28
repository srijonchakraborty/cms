import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { Env } from '../src/config/env.js';
import type { MediaRecord, MediaRepository } from '../src/modules/media/media.repository.js';
import type {
  MediaStorageProvider,
  UploadedMediaResult,
  UploadMediaPayload,
} from '../src/modules/media/media.storage.js';
import { ACCESS_COOKIE_NAME, CSRF_COOKIE_NAME, signAccessToken } from '../src/utils/tokens.js';

const testEnv: Env = {
  NODE_ENV: 'test',
  PORT: 3000,
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/cms_test',
  JWT_SECRET: 'i'.repeat(48),
  JWT_EXPIRES_IN: '15m',
  REFRESH_TOKEN_EXPIRES_IN: '7d',
  FRONTEND_URL: 'http://localhost:4200',
};

const TENANT_A = '11111111-1111-4111-8111-111111111111';
const TENANT_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const SITE_A = 'aaaaaaaa-1111-4111-8111-111111111111';
const EDITOR_A = '22222222-2222-4222-8222-222222222222';
const VIEWER_A = '33333333-3333-4333-8333-333333333333';
const OWNER_B = '44444444-4444-4444-8444-444444444444';

const VALID_PNG_HEADER = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01]);

class MemoryMediaStore implements MediaRepository {
  items = new Map<string, MediaRecord>();
  quotas = new Map<string, { storageUsedBytes: number; maxStorageBytes: number }>([
    [TENANT_A, { storageUsedBytes: 0, maxStorageBytes: 200 }],
    [TENANT_B, { storageUsedBytes: 0, maxStorageBytes: 200 }],
  ]);

  async siteExistsForTenant(tenantId: string, siteId: string) {
    return tenantId === TENANT_A && siteId === SITE_A;
  }

  async getTenantStorageQuota(tenantId: string) {
    return this.quotas.get(tenantId) ?? null;
  }

  async listBySite(
    tenantId: string,
    siteId: string,
    filters: { folder?: string; limit: number; offset: number },
  ) {
    const matching = [...this.items.values()].filter(
      (m) =>
        m.tenantId === tenantId &&
        m.siteId === siteId &&
        (!filters.folder || m.folder === filters.folder),
    );
    return { items: matching.slice(filters.offset, filters.offset + filters.limit), total: matching.length };
  }

  async findById(tenantId: string, mediaId: string) {
    const found = this.items.get(mediaId);
    return found && found.tenantId === tenantId ? { ...found } : null;
  }

  async create(params: {
    tenantId: string;
    siteId: string;
    actorUserId: string;
    folder: string;
    altText: string;
    url: string;
    publicId: string;
    mimeType: string;
    sizeBytes: number;
  }): Promise<MediaRecord> {
    const record: MediaRecord = {
      id: crypto.randomUUID(),
      tenantId: params.tenantId,
      siteId: params.siteId,
      folder: params.folder,
      altText: params.altText,
      url: params.url,
      publicId: params.publicId,
      mimeType: params.mimeType,
      sizeBytes: params.sizeBytes,
      createdAt: new Date(),
    };
    this.items.set(record.id, record);
    const q = this.quotas.get(params.tenantId);
    if (q) q.storageUsedBytes += params.sizeBytes;
    return { ...record };
  }

  async update(
    tenantId: string,
    mediaId: string,
    _actorUserId: string,
    patch: { folder?: string; altText?: string },
  ) {
    const item = this.items.get(mediaId);
    if (!item || item.tenantId !== tenantId) return null;
    const updated = { ...item, ...patch };
    this.items.set(mediaId, updated);
    return { ...updated };
  }

  async delete(tenantId: string, mediaId: string) {
    const item = this.items.get(mediaId);
    if (!item || item.tenantId !== tenantId) return null;
    this.items.delete(mediaId);
    const q = this.quotas.get(tenantId);
    if (q) q.storageUsedBytes = Math.max(0, q.storageUsedBytes - item.sizeBytes);
    return { ...item };
  }
}

class StubMediaStorage implements MediaStorageProvider {
  deletedPublicIds: string[] = [];

  async upload(payload: UploadMediaPayload): Promise<UploadedMediaResult> {
    return {
      url: `https://res.cloudinary.com/demo/image/upload/${payload.publicId}`,
      publicId: payload.publicId,
    };
  }

  async delete(publicId: string): Promise<void> {
    this.deletedPublicIds.push(publicId);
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

describe('Task 6 & 6b: Media upload, magic-byte validation, folders, alt text & quotas', () => {
  it('uploads valid PNG, renames safely, generates resize variants, supports folder/alt updates and deletes', async () => {
    const repo = new MemoryMediaStore();
    const storage = new StubMediaStorage();
    const app = createApp(testEnv, { mediaRepository: repo, mediaStorage: storage });

    const editorA = await makeSession(EDITOR_A, TENANT_A, 'editor');
    const viewerA = await makeSession(VIEWER_A, TENANT_A, 'viewer');
    const ownerB = await makeSession(OWNER_B, TENANT_B, 'owner');

    // Viewer cannot upload
    const viewerUpload = await request(app)
      .post(`/api/v1/sites/${SITE_A}/media`)
      .set('Cookie', viewerA.cookie)
      .set('X-CSRF-Token', viewerA.csrf)
      .attach('file', VALID_PNG_HEADER, 'hero.png');
    expect(viewerUpload.status).toBe(403);

    // Editor uploads valid PNG with folder and alt text
    const uploadRes = await request(app)
      .post(`/api/v1/sites/${SITE_A}/media`)
      .set('Cookie', editorA.cookie)
      .set('X-CSRF-Token', editorA.csrf)
      .field('folder', '/hero')
      .field('altText', 'Company headquarters')
      .attach('file', VALID_PNG_HEADER, '../../evil-filename.png');

    expect(uploadRes.status).toBe(201);
    const uploaded = uploadRes.body.data.media;
    expect(uploaded.mimeType).toBe('image/png');
    expect(uploaded.folder).toBe('/hero');
    expect(uploaded.altText).toBe('Company headquarters');
    expect(uploaded.publicId).not.toContain('evil-filename');
    expect(uploaded.variants.thumbnailUrl).toContain('w_320,h_240');
    expect(uploaded.variants.mediumUrl).toContain('w_960');

    // Filter by folder
    const listHero = await request(app)
      .get(`/api/v1/sites/${SITE_A}/media?folder=/hero`)
      .set('Cookie', viewerA.cookie);
    expect(listHero.status).toBe(200);
    expect(listHero.body.data.items).toHaveLength(1);

    // Cross-tenant PATCH & DELETE return 404
    const crossPatch = await request(app)
      .patch(`/api/v1/media/${uploaded.id}`)
      .set('Cookie', ownerB.cookie)
      .set('X-CSRF-Token', ownerB.csrf)
      .send({ altText: 'Hacked' });
    expect(crossPatch.status).toBe(404);

    // Editor updates alt text
    const patchRes = await request(app)
      .patch(`/api/v1/media/${uploaded.id}`)
      .set('Cookie', editorA.cookie)
      .set('X-CSRF-Token', editorA.csrf)
      .send({ altText: 'Updated alt text' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.media.altText).toBe('Updated alt text');

    // Editor deletes media -> storage.delete called & quota freed
    const deleteRes = await request(app)
      .delete(`/api/v1/media/${uploaded.id}`)
      .set('Cookie', editorA.cookie)
      .set('X-CSRF-Token', editorA.csrf);
    expect(deleteRes.status).toBe(200);
    expect(storage.deletedPublicIds).toContain(uploaded.publicId);
    expect(repo.quotas.get(TENANT_A)?.storageUsedBytes).toBe(0);
  });

  it('rejects disguised SVG scripts, oversized files, and tenant quota overages', async () => {
    const repo = new MemoryMediaStore();
    const storage = new StubMediaStorage();
    const app = createApp(testEnv, { mediaRepository: repo, mediaStorage: storage });

    const editorA = await makeSession(EDITOR_A, TENANT_A, 'editor');

    // SVG disguised as image.png -> rejected by magic-byte inspection
    const svgPayload = Buffer.from('<svg onload="alert(1)"><script>alert(1)</script></svg>');
    const svgRes = await request(app)
      .post(`/api/v1/sites/${SITE_A}/media`)
      .set('Cookie', editorA.cookie)
      .set('X-CSRF-Token', editorA.csrf)
      .attach('file', svgPayload, { filename: 'disguised.png', contentType: 'image/png' });
    expect(svgRes.status).toBe(400);
    expect(svgRes.body.error.code).toBe('UNSUPPORTED_FILE_TYPE');

    // Oversize file (> 5 MB)
    const oversized = Buffer.concat([VALID_PNG_HEADER, Buffer.alloc(5 * 1024 * 1024 + 10)]);
    const overRes = await request(app)
      .post(`/api/v1/sites/${SITE_A}/media`)
      .set('Cookie', editorA.cookie)
      .set('X-CSRF-Token', editorA.csrf)
      .attach('file', oversized, 'huge.png');
    expect(overRes.status).toBe(413);
    expect(overRes.body.error.code).toBe('FILE_TOO_LARGE');

    // Exceeds tenant quota (maxStorageBytes = 200)
    const tooMuchForQuota = Buffer.concat([VALID_PNG_HEADER, Buffer.alloc(210)]);
    const quotaRes = await request(app)
      .post(`/api/v1/sites/${SITE_A}/media`)
      .set('Cookie', editorA.cookie)
      .set('X-CSRF-Token', editorA.csrf)
      .attach('file', tooMuchForQuota, 'quota.png');
    expect(quotaRes.status).toBe(403);
    expect(quotaRes.body.error.code).toBe('TENANT_STORAGE_LIMIT_REACHED');
  });
});

import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { Env } from '../src/config/env.js';
import type { SiteSettings, SiteTheme } from '../src/db/types.js';
import type {
  FormSubmissionRecord,
  FormsRepository,
  PublishedFormTarget,
} from '../src/modules/forms/forms.repository.js';
import type { SiteRecord } from '../src/modules/sites/sites.repository.js';
import type {
  SiteTemplateRecord,
  TemplatesRepository,
} from '../src/modules/templates/templates.repository.js';
import { ACCESS_COOKIE_NAME, CSRF_COOKIE_NAME, signAccessToken } from '../src/utils/tokens.js';
import { pageBlocksArraySchema } from '../src/modules/pages/blocks.schema.js';

const testEnv: Env = {
  NODE_ENV: 'test',
  PORT: 3000,
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/cms_test',
  JWT_SECRET: 'j'.repeat(48),
  JWT_EXPIRES_IN: '15m',
  REFRESH_TOKEN_EXPIRES_IN: '7d',
  FRONTEND_URL: 'http://localhost:4200',
};

const TENANT_A = '11111111-1111-4111-8111-111111111111';
const TENANT_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const SITE_A = 'aaaaaaaa-1111-4111-8111-111111111111';
const OWNER_A = '22222222-2222-4222-8222-222222222222';
const OWNER_B = '44444444-4444-4444-8444-444444444444';

class MemoryFormsStore implements FormsRepository {
  submissions: FormSubmissionRecord[] = [];
  targets = new Map<string, PublishedFormTarget>([
    ['acme:contact', { tenantId: TENANT_A, siteId: SITE_A, contactEmail: 'hello@acme.test' }],
  ]);

  async findPublishedFormTarget(siteSlug: string, formKey: string) {
    return this.targets.get(`${siteSlug}:${formKey}`) ?? null;
  }

  async createSubmission(params: {
    tenantId: string;
    siteId: string;
    formKey: string;
    data: Record<string, string>;
    ipHash: string;
  }): Promise<FormSubmissionRecord> {
    const rec: FormSubmissionRecord = {
      id: crypto.randomUUID(),
      tenantId: params.tenantId,
      siteId: params.siteId,
      formKey: params.formKey,
      data: params.data,
      ipHash: params.ipHash,
      createdAt: new Date(),
    };
    this.submissions.push(rec);
    return { ...rec };
  }

  async siteExistsForTenant(tenantId: string, siteId: string) {
    return tenantId === TENANT_A && siteId === SITE_A;
  }

  async listSubmissions(
    tenantId: string,
    siteId: string,
    filters: { formKey?: string; limit: number; offset: number },
  ) {
    const items = this.submissions.filter(
      (s) =>
        s.tenantId === tenantId &&
        s.siteId === siteId &&
        (!filters.formKey || s.formKey === filters.formKey),
    );
    return { items: items.slice(filters.offset, filters.offset + filters.limit), total: items.length };
  }
}

class MemoryTemplatesStore implements TemplatesRepository {
  templates: SiteTemplateRecord[] = [
    {
      id: '99999999-9999-4999-8999-999999999999',
      name: 'Business Starter',
      description: 'Clean landing starter',
      pages: [
        {
          slug: 'home',
          title: 'Home',
          sortOrder: 0,
          blocks: [{ id: 'h1', type: 'hero', props: { heading: 'Hello' } }],
        },
        {
          slug: 'contact',
          title: 'Contact',
          sortOrder: 1,
          blocks: [],
        },
      ],
      createdAt: new Date(),
    },
  ];
  sites = new Map<string, SiteRecord>();

  async listTemplates() {
    return this.templates;
  }

  async findTemplateById(id: string) {
    return this.templates.find((t) => t.id === id) ?? null;
  }

  async findSiteBySlug(slug: string) {
    for (const s of this.sites.values()) {
      if (s.slug === slug) return { id: s.id };
    }
    return null;
  }

  async createSiteFromTemplate(params: {
    tenantId: string;
    actorUserId: string;
    template: SiteTemplateRecord;
    title: string;
    slug: string;
    theme: SiteTheme;
    settings: SiteSettings;
  }) {
    const now = new Date();
    const site: SiteRecord = {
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
    this.sites.set(site.id, site);
    return { site, createdPagesCount: params.template.pages.length };
  }
}

async function makeSession(userId: string, tenantId: string, role: 'owner') {
  const token = await signAccessToken({ userId, tenantId, role }, testEnv);
  const csrf = 'csrf-token-value-123456';
  return {
    cookie: `${ACCESS_COOKIE_NAME}=${token}; ${CSRF_COOKIE_NAME}=${csrf}`,
    csrf,
  };
}

describe('Forms submissions & Site templates', () => {
  it('sanitizes public form submissions, hashes IP, ignores honeypot spam, and scopes reads to tenant', async () => {
    const formsStore = new MemoryFormsStore();
    const app = createApp(testEnv, { formsRepository: formsStore });

    const ownerA = await makeSession(OWNER_A, TENANT_A, 'owner');
    const ownerB = await makeSession(OWNER_B, TENANT_B, 'owner');

    // Honeypot filled -> accepted silently without storing
    const spamRes = await request(app)
      .post('/api/v1/public/sites/acme/forms/contact/submit')
      .send({
        fields: { name: 'Bot', message: 'Buy crypto' },
        _hp: 'http://spam.example.com',
      });
    expect(spamRes.status).toBe(201);
    expect(formsStore.submissions).toHaveLength(0);

    // Real submission -> XSS stripped, long HTTPS reference link preserved intact with &, IP hashed
    const longRefUrl =
      'https://www.facebook.com/profile.php?id=100063921280594&sk=photos_albums&note=' +
      'a'.repeat(2100);
    const submitRes = await request(app)
      .post('/api/v1/public/sites/acme/forms/contact/submit')
      .send({
        fields: {
          name: 'Alice',
          email: 'alice@example.com',
          reference_link: longRefUrl,
          message: 'Hi!<script>alert(1)</script>',
        },
      });
    expect(submitRes.status).toBe(201);
    expect(formsStore.submissions).toHaveLength(1);
    expect(formsStore.submissions[0]?.data['message']).toBe('Hi!');
    expect(formsStore.submissions[0]?.data['reference_link']).toBe(longRefUrl);
    expect(formsStore.submissions[0]?.ipHash).toHaveLength(64);

    // Order form large reference link + url field + large button validate strictly
    const validOrderBlocks = pageBlocksArraySchema.safeParse([
      {
        id: 'order-btn-1',
        type: 'button',
        props: {
          label: 'Open Order Reference Catalogue',
          subtitle: 'Browse cakes before ordering',
          href: '/sites/maria-cake/cakes',
          size: 'large',
          variant: 'primary',
        },
      },
      {
        id: 'order-form-1',
        type: 'contact_form',
        props: {
          formKey: 'cake_order',
          heading: 'Order Cake',
          referenceLabel: 'Maria Cake Facebook Albums',
          referenceUrl: 'https://www.facebook.com/profile.php?id=100063921280594&sk=photos_albums',
          referenceDescription: 'Pick a reference design first',
          referenceOpenInNewTab: true,
          fields: [
            { name: 'name', label: 'Name', type: 'text', required: true },
            { name: 'reference_link', label: 'Reference URL', type: 'url', required: false },
          ],
        },
      },
    ]);
    expect(validOrderBlocks.success).toBe(true);

    // Tenant A reads submissions
    const listA = await request(app)
      .get(`/api/v1/sites/${SITE_A}/forms/submissions`)
      .set('Cookie', ownerA.cookie);
    expect(listA.status).toBe(200);
    expect(listA.body.data.items).toHaveLength(1);

    // Cross-tenant read returns 404
    const listB = await request(app)
      .get(`/api/v1/sites/${SITE_A}/forms/submissions`)
      .set('Cookie', ownerB.cookie);
    expect(listB.status).toBe(404);
  });

  it('lists starter templates and clones template pages when creating a site', async () => {
    const templatesStore = new MemoryTemplatesStore();
    const app = createApp(testEnv, { templatesRepository: templatesStore });
    const ownerA = await makeSession(OWNER_A, TENANT_A, 'owner');

    const listRes = await request(app).get('/api/v1/templates').set('Cookie', ownerA.cookie);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.templates).toHaveLength(1);

    const createRes = await request(app)
      .post('/api/v1/sites/from-template')
      .set('Cookie', ownerA.cookie)
      .set('X-CSRF-Token', ownerA.csrf)
      .send({
        templateId: '99999999-9999-4999-8999-999999999999',
        title: 'Starter Studio',
        slug: 'starter-studio',
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.data.site.slug).toBe('starter-studio');
    expect(createRes.body.data.createdPagesCount).toBe(2);
  });
});

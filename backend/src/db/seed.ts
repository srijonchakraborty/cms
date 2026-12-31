import { eq } from 'drizzle-orm';
import { pathToFileURL } from 'node:url';
import { parseEnv } from '../config/env.js';
import { logger } from '../utils/logger.js';
import {
  SYSTEM_TENANT_NAME,
  SYSTEM_TENANT_SLUG,
  ensureTenant,
  ensureUser,
} from './bootstrap-helpers.js';
import { buildCakeShopPages } from './cake-shop-preset.js';
import { createDb, type Database } from './client.js';
import { buildRealEstatePages } from './real-estate-preset.js';
import { menus, pages, siteTemplates, sites } from './schema.js';
import type { PageBlock } from './types.js';

export const DEMO_TENANT_SLUG = 'demo-agency';
export const DEMO_OWNER_EMAIL = 'owner@demo.local';
export const DEMO_OWNER_PASSWORD = 'DemoOwner!ChangeMe2026';
export const DEMO_SITE_SLUG = 'demo-site';
export { SYSTEM_TENANT_SLUG };
export const SYSTEM_ADMIN_EMAIL = 'admin@platform.local';
export const SYSTEM_ADMIN_PASSWORD = 'SystemAdmin!ChangeMe2026';

export function assertSeedAllowed(nodeEnv: string | undefined): void {
  if (nodeEnv === 'production') {
    throw new Error('Refusing to run database seed when NODE_ENV is production');
  }
}

export async function seedDatabase(
  db: Database,
  nodeEnv: string | undefined = process.env['NODE_ENV'],
): Promise<{
  tenantId: string;
  ownerId: string;
  siteId: string;
  pageId: string;
  systemTenantId: string;
  systemAdminId: string;
}> {
  assertSeedAllowed(nodeEnv);

  const { tenant } = await ensureTenant(db, DEMO_TENANT_SLUG, 'Demo Agency');
  const { user: owner } = await ensureUser(db, {
    tenantId: tenant.id,
    email: DEMO_OWNER_EMAIL,
    password: DEMO_OWNER_PASSWORD,
    role: 'owner',
  });

  const existingSite = await db
    .select()
    .from(sites)
    .where(eq(sites.slug, DEMO_SITE_SLUG))
    .limit(1);

  const site =
    existingSite[0] ??
    (
      await db
        .insert(sites)
        .values({
          tenantId: tenant.id,
          slug: DEMO_SITE_SLUG,
          title: 'Demo Site',
          theme: {
            primaryColor: '#2563eb',
            secondaryColor: '#0f172a',
            backgroundColor: '#ffffff',
            textColor: '#1e293b',
            fontFamily: 'Inter, system-ui, sans-serif',
          },
          settings: {
            contactEmail: 'hello@demo.local',
            footerText: 'Built with Website Builder CMS',
          },
          isPublished: true,
        })
        .returning()
    )[0];

  if (!site) {
    throw new Error('Failed to create or load demo site');
  }

  const initialBlocks: PageBlock[] = [
    {
      id: 'hero-1',
      type: 'hero',
      props: {
        heading: 'Welcome to Demo Site',
        subheading: 'Built with our multi-tenant Website Builder CMS',
        ctaLabel: 'Learn More',
        ctaHref: '/sites/demo-site/about',
      },
    },
    {
      id: 'text-1',
      type: 'text',
      props: {
        body: 'This starter page is ready to edit and publish from the admin panel.',
      },
    },
  ];

  const existingPages = await db
    .select()
    .from(pages)
    .where(eq(pages.siteId, site.id))
    .limit(1);

  const page =
    existingPages[0] ??
    (
      await db
        .insert(pages)
        .values({
          tenantId: tenant.id,
          siteId: site.id,
          slug: 'home',
          title: 'Home',
          seoTitle: 'Demo Site — Home',
          seoDescription: 'Starter home page for Demo Site',
          status: 'published',
          sortOrder: 0,
          blocks: initialBlocks,
          publishedBlocks: initialBlocks,
          publishedAt: new Date(),
        })
        .returning()
    )[0];

  if (!page) {
    throw new Error('Failed to create or load demo page');
  }

  const existingMenus = await db
    .select()
    .from(menus)
    .where(eq(menus.siteId, site.id))
    .limit(1);

  if (existingMenus.length === 0) {
    await db.insert(menus).values({
      tenantId: tenant.id,
      siteId: site.id,
      name: 'Main Navigation',
      items: [
        {
          id: 'nav-home',
          label: 'Home',
          pageSlug: 'home',
        },
      ],
    });
  }

  await db
    .insert(siteTemplates)
    .values({
      name: 'Business Starter',
      description: 'Clean landing page starter template with hero and text sections.',
      pages: [
        {
          slug: 'home',
          title: 'Home',
          sortOrder: 0,
          blocks: initialBlocks,
        },
      ],
    })
    .onConflictDoNothing({ target: siteTemplates.name });

  const { tenant: systemTenant } = await ensureTenant(
    db,
    SYSTEM_TENANT_SLUG,
    SYSTEM_TENANT_NAME,
  );
  const { user: systemAdmin } = await ensureUser(db, {
    tenantId: systemTenant.id,
    email: SYSTEM_ADMIN_EMAIL,
    password: SYSTEM_ADMIN_PASSWORD,
    role: 'platform_admin',
  });

  const cakeShopPages = buildCakeShopPages('demo-site', 'Cake Shop Bakery');
  const cakeShopDescription =
    'Modern fresh-cream cake shop portal with cake categories (Birthday, Office Event, Anniversary, Welcome, Marriage, Halud), gallery, owner details, and custom order form.';

  await db
    .insert(siteTemplates)
    .values({
      name: 'Cake Shop Bakery',
      description: cakeShopDescription,
      pages: cakeShopPages,
    })
    .onConflictDoUpdate({
      target: siteTemplates.name,
      set: {
        description: cakeShopDescription,
        pages: cakeShopPages,
      },
    });

  const realEstatePages = buildRealEstatePages('demo-site', 'Premier Property & Commercial Real Estate');
  const realEstateDescription =
    'Real estate agency and commercial property portal (Ray White & British Land inspired) with Residential, Commercial, For Sale, For Lease, New Developments, and Investment listings.';

  await db
    .insert(siteTemplates)
    .values({
      name: 'Real Estate Portal',
      description: realEstateDescription,
      pages: realEstatePages,
    })
    .onConflictDoUpdate({
      target: siteTemplates.name,
      set: {
        description: realEstateDescription,
        pages: realEstatePages,
      },
    });

  return {
    tenantId: tenant.id,
    ownerId: owner.id,
    siteId: site.id,
    pageId: page.id,
    systemTenantId: systemTenant.id,
    systemAdminId: systemAdmin.id,
  };
}

async function main(): Promise<void> {
  const env = parseEnv(process.env);
  assertSeedAllowed(env.NODE_ENV);
  const { db, pool } = createDb(env.DATABASE_URL, 1);

  try {
    const seeded = await seedDatabase(db, env.NODE_ENV);
    logger.info(
      {
        tenantId: seeded.tenantId,
        siteId: seeded.siteId,
        pageId: seeded.pageId,
        systemTenantId: seeded.systemTenantId,
        systemAdminId: seeded.systemAdminId,
      },
      'Development database seed completed',
    );
  } finally {
    await pool.end();
  }
}

const isDirectRun =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  main().catch((err: unknown) => {
    logger.error({ err }, 'Database seed failed');
    process.exit(1);
  });
}

import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import type { Page, Site } from '../../core/models/cms.models';
import { AuthService } from '../../core/services/auth.service';
import { CmsApiService } from '../../core/services/cms-api.service';
import { SiteSeoComponent } from './site-seo.component';

describe('SiteSeoComponent', () => {
  it('audits pages, auto-fills SEO tags, and saves site and page SEO settings', () => {
    const site: Site = {
      id: 'site-1',
      tenantId: 'tenant-1',
      slug: 'maria-cake',
      title: 'Maria Cake',
      theme: {},
      settings: { robotsAllowIndexing: true },
      isPublished: true,
      createdAt: '2026-12-31T00:00:00.000Z',
      updatedAt: '2026-12-31T00:00:00.000Z',
    };
    const pages: Page[] = [
      {
        id: 'page-1',
        tenantId: 'tenant-1',
        siteId: 'site-1',
        slug: 'home',
        title: 'Home',
        seoTitle: null,
        seoDescription: null,
        seoImageUrl: null,
        canonicalUrl: null,
        status: 'published',
        sortOrder: 0,
        blocks: [
          {
            id: 'hero-1',
            type: 'hero',
            props: {
              heading: 'Maria Cake Celebration Bakery',
              subheading: 'Egg-free fresh cream cakes for birthday, marriage, and halud.',
              backgroundImageUrl: 'https://example.com/hero.jpg',
            },
          },
        ],
        publishedBlocks: [],
        publishAt: null,
        publishedAt: '2026-12-31T00:00:00.000Z',
        createdAt: '2026-12-31T00:00:00.000Z',
        updatedAt: '2026-12-31T00:00:00.000Z',
      },
    ];

    const apiMock = {
      getSite: vi.fn(() => of(site)),
      listPages: vi.fn(() => of({ items: pages, total: 1 })),
      updateSite: vi.fn((_id: string, patch: { settings: Site['settings'] }) =>
        of({ ...site, settings: patch.settings }),
      ),
      updatePage: vi.fn((_id: string, patch: Partial<Page>) => of({ ...pages[0], ...patch })),
      publishPage: vi.fn(() => of(pages[0])),
      listMedia: vi.fn(() => of({ items: [], total: 0 })),
    };

    TestBed.configureTestingModule({
      imports: [SiteSeoComponent],
      providers: [
        { provide: CmsApiService, useValue: apiMock },
        {
          provide: AuthService,
          useValue: {
            user: () => ({ id: 'u1', tenantId: 'tenant-1', email: 'o@demo.local', role: 'owner' }),
          },
        },
        {
          provide: ActivatedRoute,
          useValue: { parent: { snapshot: { paramMap: { get: () => 'site-1' } } } },
        },
      ],
    });

    const fixture = TestBed.createComponent(SiteSeoComponent);
    fixture.detectChanges();
    const comp = fixture.componentInstance;

    expect(comp.auditedPages()).toHaveLength(1);
    expect(comp.averageScore()).toBeLessThan(60);

    // Auto-fill and save+publish page SEO
    comp.autoFillSelectedPage();
    expect(comp.pageForm.controls.seoTitle.value).toContain('Maria Cake Celebration Bakery');
    comp.savePageSeo(true);
    expect(apiMock.updatePage).toHaveBeenCalled();
    expect(apiMock.publishPage).toHaveBeenCalledWith('page-1');

    // Save site-wide SEO defaults
    comp.siteForm.patchValue({
      defaultSeoTitle: 'Maria Cake — Fresh Cream Cakes',
      defaultSeoDescription: 'Order bespoke celebration cakes online.',
      robotsAllowIndexing: false,
    });
    comp.saveSiteSeo();
    expect(apiMock.updateSite).toHaveBeenCalledWith('site-1', {
      settings: expect.objectContaining({
        defaultSeoTitle: 'Maria Cake — Fresh Cream Cakes',
        robotsAllowIndexing: false,
      }),
    });
  });
});

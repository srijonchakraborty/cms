import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import type { Page, Site, SiteCategory, SiteMenu } from '../../core/models/cms.models';
import { AuthService } from '../../core/services/auth.service';
import { CmsApiService } from '../../core/services/cms-api.service';
import { SiteLanguagesComponent } from './site-languages.component';

describe('SiteLanguagesComponent', () => {
  it('enables future languages and saves Bangla translations for site, menus, and categories', () => {
    const site: Site = {
      id: 'site-1',
      tenantId: 'tenant-1',
      slug: 'maria-cake',
      title: 'Maria Cake',
      theme: {},
      settings: {
        defaultLocale: 'en',
        supportedLocales: [
          { code: 'en', name: 'English', nativeName: 'English', dir: 'ltr' },
          { code: 'bn', name: 'Bangla', nativeName: 'বাংলা', dir: 'ltr' },
        ],
      },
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
        blocks: [],
        publishedBlocks: [],
        publishAt: null,
        publishedAt: null,
        createdAt: '2026-12-31T00:00:00.000Z',
        updatedAt: '2026-12-31T00:00:00.000Z',
      },
    ];
    const menus: SiteMenu[] = [
      {
        id: 'menu-1',
        siteId: 'site-1',
        name: 'Main',
        items: [{ id: 'nav-home', label: 'Home', pageSlug: 'home' }],
      },
    ];
    const categories: SiteCategory[] = [
      {
        id: 'cat-1',
        tenantId: 'tenant-1',
        siteId: 'site-1',
        name: 'Birthday',
        slug: 'birthday',
        description: '',
        sortOrder: 0,
        createdAt: '2026-12-31T00:00:00.000Z',
        updatedAt: '2026-12-31T00:00:00.000Z',
      },
    ];

    const apiMock = {
      getSite: vi.fn(() => of(site)),
      listPages: vi.fn(() => of({ items: pages, total: 1 })),
      listMenus: vi.fn(() => of(menus)),
      listCategories: vi.fn(() => of(categories)),
      updateSite: vi.fn((_id: string, patch: { settings: Site['settings'] }) =>
        of({ ...site, settings: patch.settings }),
      ),
      upsertMenu: vi.fn((_id: string, payload: { name: string; items: SiteMenu['items'] }) =>
        of({ ...menus[0], items: payload.items }),
      ),
      updateCategory: vi.fn((id: string, patch: Partial<SiteCategory>) =>
        of({ ...categories[0], id, ...patch }),
      ),
      exportSiteLanguages: vi.fn(() =>
        of({
          format: 'cms-language-pack-v1' as const,
          exportedAt: '2026-12-31T00:00:00.000Z',
          site: { slug: 'maria-cake', title: 'Maria Cake' },
          defaultLocale: 'en',
          showLanguageSwitcher: true,
          supportedLocales: site.settings.supportedLocales ?? [],
          localizedSettings: {},
          menus: [],
          categories: [],
          pages: [],
          localizationEntries: [],
        }),
      ),
      importSiteLanguages: vi.fn(() =>
        of({
          localesCount: 3,
          updatedMenusCount: 1,
          updatedCategoriesCount: 1,
          updatedPagesCount: 1,
          importedKeysCount: 2,
        }),
      ),
    };

    TestBed.configureTestingModule({
      imports: [SiteLanguagesComponent],
      providers: [
        provideRouter([]),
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

    const fixture = TestBed.createComponent(SiteLanguagesComponent);
    fixture.detectChanges();
    const comp = fixture.componentInstance;

    expect(comp.supportedLocales()).toHaveLength(2);

    // Add a custom future language (Arabic)
    comp.addLocaleForm.setValue({
      code: 'ar',
      name: 'Arabic',
      nativeName: 'العربية',
      dir: 'rtl',
    });
    comp.addCustomLocale();
    expect(comp.supportedLocales().map((l) => l.code)).toEqual(['en', 'bn', 'ar']);

    // Switch to Bangla and save localized site, menu, and category (name + description) translations
    comp.selectEditLocale('bn');
    comp.locSiteTitle = 'মারিয়া কেক';
    comp.menuLabelMap['nav-home'] = 'হোম';
    comp.setCatField('cat-1', 'name', 'জন্মদিন');
    comp.setCatField('cat-1', 'description', 'জন্মদিনের কেক');
    comp.saveAllLocalizedMetadata();

    expect(apiMock.updateSite).toHaveBeenCalled();
    expect(apiMock.upsertMenu).toHaveBeenCalledWith('site-1', {
      name: 'Main',
      items: [{ id: 'nav-home', label: 'Home', labelTranslations: { bn: 'হোম' }, pageSlug: 'home' }],
    });
    expect(apiMock.updateCategory).toHaveBeenCalledWith('cat-1', {
      translations: { bn: { name: 'জন্মদিন', description: 'জন্মদিনের কেক' } },
    });

    // Import language pack JSON
    comp.importLanguagePackData({ defaultLocale: 'en', supportedLocales: [] });
    expect(apiMock.importSiteLanguages).toHaveBeenCalledWith('site-1', {
      defaultLocale: 'en',
      supportedLocales: [],
      publish: true,
    });
  });
});

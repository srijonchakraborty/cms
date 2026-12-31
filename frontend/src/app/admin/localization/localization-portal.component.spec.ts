import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { I18nService } from '../../core/i18n/i18n.service';
import type { LocalizationEntry, Site } from '../../core/models/cms.models';
import { AuthService } from '../../core/services/auth.service';
import { CmsApiService } from '../../core/services/cms-api.service';
import { LocalizationPortalComponent } from './localization-portal.component';

describe('LocalizationPortalComponent', () => {
  it('manages one key with multiple language values, publishes, and updates CMS i18n runtime', () => {
    const sites: Site[] = [
      {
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
      },
    ];

    const storedEntries: LocalizationEntry[] = [
      {
        id: 'entry-1',
        tenantId: 'tenant-1',
        siteId: null,
        scope: 'cms',
        key: 'nav.sites',
        description: 'Sidebar link',
        values: { en: 'Sites', bn: 'ওয়েবসাইটসমূহ' },
        publishedValues: { en: 'Sites', bn: 'ওয়েবসাইটসমূহ' },
        status: 'published',
        publishedAt: '2026-12-31T00:00:00.000Z',
        createdAt: '2026-12-31T00:00:00.000Z',
        updatedAt: '2026-12-31T00:00:00.000Z',
      },
    ];

    const apiMock = {
      listSites: vi.fn(() => of({ items: sites, total: 1 })),
      listLocalizationEntries: vi.fn(() => of(storedEntries)),
      upsertLocalizationEntry: vi.fn((payload: {
        scope: 'cms' | 'site';
        siteId?: string | null;
        key: string;
        description?: string;
        values: Record<string, string>;
        publish?: boolean;
      }) =>
        of({
          id: 'entry-2',
          tenantId: 'tenant-1',
          siteId: payload.siteId ?? null,
          scope: payload.scope,
          key: payload.key,
          description: payload.description ?? '',
          values: payload.values,
          publishedValues: payload.publish ? payload.values : {},
          status: payload.publish ? ('published' as const) : ('draft' as const),
          publishedAt: payload.publish ? '2026-12-31T00:00:00.000Z' : null,
          createdAt: '2026-12-31T00:00:00.000Z',
          updatedAt: '2026-12-31T00:00:00.000Z',
        }),
      ),
      getPublishedCmsLocalizationBundle: vi.fn(() =>
        of({
          en: { 'nav.sites': 'Cake Websites' },
          bn: { 'nav.sites': 'কেক ওয়েবসাইট' },
        }),
      ),
      publishLocalizationEntries: vi.fn(() => of({ publishedCount: 1 })),
      importLocalizationEntries: vi.fn(() => of({ createdCount: 5, updatedCount: 0 })),
      deleteLocalizationEntry: vi.fn(() => of(undefined)),
      updateSite: vi.fn((_id: string, patch: { settings: Site['settings'] }) =>
        of({ ...sites[0], settings: patch.settings }),
      ),
    };

    TestBed.configureTestingModule({
      imports: [LocalizationPortalComponent],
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
          useValue: { parent: { snapshot: { paramMap: { get: () => null } } } },
        },
      ],
    });

    const fixture = TestBed.createComponent(LocalizationPortalComponent);
    fixture.detectChanges();
    const comp = fixture.componentInstance;
    const i18n = TestBed.inject(I18nService);

    expect(comp.entries()).toHaveLength(1);

    // Add a new language column dynamically (Hindi)
    comp.newLangCode = 'hi';
    comp.newLangNative = 'हिन्दी';
    comp.addLanguageColumn();
    expect(comp.locales().map((l) => l.code)).toContain('hi');

    // Add & publish a new key with en, bn, hi values
    comp.newKey = 'dashboard.welcome';
    comp.setNewValue('en', 'Welcome');
    comp.setNewValue('bn', 'স্বাগতম');
    comp.setNewValue('hi', 'स्वागत है');
    comp.createOrUpdateNewKey(true);

    expect(apiMock.upsertLocalizationEntry).toHaveBeenCalledWith({
      scope: 'cms',
      siteId: null,
      key: 'dashboard.welcome',
      description: '',
      values: { en: 'Welcome', bn: 'স্বাগতম', hi: 'स्वागत है' },
      publish: true,
    });
    expect(apiMock.getPublishedCmsLocalizationBundle).toHaveBeenCalled();
    expect(i18n.t('nav.sites', 'bn')).toBe('কেক ওয়েবসাইট');

    // Switch to site scope and control the website's default language & switcher visibility
    comp.switchScope('site');
    comp.updateSiteLanguageControl('bn', false);
    expect(apiMock.updateSite).toHaveBeenCalledWith(
      'site-1',
      expect.objectContaining({
        settings: expect.objectContaining({
          defaultLocale: 'bn',
          showLanguageSwitcher: false,
        }),
      }),
    );

    // Import key entries via Localization Portal
    comp.importKeyEntries([{ key: 'public.promo', values: { en: 'Fresh', bn: 'তাজা' } }]);
    expect(apiMock.importLocalizationEntries).toHaveBeenCalledWith(
      expect.objectContaining({
        scope: 'site',
        siteId: 'site-1',
        publish: true,
        overwriteExisting: true,
      }),
    );
  });
});

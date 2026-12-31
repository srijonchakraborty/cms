import { TestBed } from '@angular/core/testing';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import type { PublicPagePayload } from '../core/models/cms.models';
import { CmsApiService } from '../core/services/cms-api.service';
import { PublicPageComponent } from './public-page.component';

const publishedPayload: PublicPagePayload = {
  site: {
    slug: 'acme-studio',
    title: 'Acme Studio',
    theme: { primaryColor: '#1d4ed8', backgroundColor: '#ffffff' },
    settings: { footerText: '© Acme Studio' },
  },
  page: {
    slug: 'home',
    title: 'Home',
    seoTitle: 'Acme Studio — Home',
    seoDescription: 'Published landing page',
    seoImageUrl: null,
    canonicalUrl: null,
    publishedAt: '2026-12-28T00:00:00.000Z',
    blocks: [{ id: 'h1', type: 'hero', props: { heading: 'Published Hero Heading' } }],
  },
  menus: [
    {
      name: 'Main',
      items: [{ id: 'm1', label: 'Home', pageSlug: 'home' }],
    },
  ],
};

describe('PublicPageComponent', () => {
  it('renders published blocks, navigation, and SEO meta tags', () => {
    const apiMock = {
      getPublicPage: vi.fn(() => of(publishedPayload)),
      getPreviewByToken: vi.fn(),
    };

    TestBed.configureTestingModule({
      imports: [PublicPageComponent],
      providers: [
        provideRouter([]),
        { provide: CmsApiService, useValue: apiMock },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ slug: 'acme-studio', pageSlug: 'home' })),
            snapshot: {
              routeConfig: { path: 'sites/:slug/:pageSlug' },
              queryParamMap: convertToParamMap({}),
            },
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(PublicPageComponent);
    fixture.detectChanges();

    const title = TestBed.inject(Title);
    const meta = TestBed.inject(Meta);
    expect(title.getTitle()).toBe('Acme Studio — Home');
    expect(meta.getTag("name='description'")?.content).toBe('Published landing page');

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Published Hero Heading');
    expect(text).toContain('Acme Studio');
    expect(text).toContain('© Acme Studio');
  });

  it('shows not-found message when page is draft or missing', () => {
    const apiMock = {
      getPublicPage: vi.fn(() => throwError(() => new Error('404'))),
      getPreviewByToken: vi.fn(),
    };

    TestBed.configureTestingModule({
      imports: [PublicPageComponent],
      providers: [
        provideRouter([]),
        { provide: CmsApiService, useValue: apiMock },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ slug: 'acme-studio', pageSlug: 'draft-page' })),
            snapshot: {
              routeConfig: { path: 'sites/:slug/:pageSlug' },
              queryParamMap: convertToParamMap({}),
            },
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(PublicPageComponent);
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Page not found or not yet published');
  });

  it('renders draft preview banner and noindex meta tag on /preview?token=...', () => {
    const apiMock = {
      getPublicPage: vi.fn(),
      getPreviewByToken: vi.fn(() => of({ ...publishedPayload, isPreview: true })),
    };

    TestBed.configureTestingModule({
      imports: [PublicPageComponent],
      providers: [
        provideRouter([]),
        { provide: CmsApiService, useValue: apiMock },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({})),
            snapshot: {
              routeConfig: { path: 'preview' },
              queryParamMap: convertToParamMap({ token: 'signed-preview-token' }),
            },
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(PublicPageComponent);
    fixture.detectChanges();

    const meta = TestBed.inject(Meta);
    expect(meta.getTag("name='robots'")?.content).toBe('noindex, nofollow');
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Draft Preview');
  });

  it('applies site SEO defaults and respects robotsAllowIndexing=false', () => {
    const fallbackPayload: PublicPagePayload = {
      ...publishedPayload,
      site: {
        ...publishedPayload.site,
        settings: {
          defaultSeoTitle: 'Acme Default Home Title',
          defaultSeoDescription: 'Acme site default meta description',
          defaultSeoImageUrl: 'https://example.com/default-og.jpg',
          robotsAllowIndexing: false,
        },
      },
      page: {
        ...publishedPayload.page,
        seoTitle: null,
        seoDescription: null,
        seoImageUrl: null,
      },
    };
    const apiMock = {
      getPublicPage: vi.fn(() => of(fallbackPayload)),
      getPreviewByToken: vi.fn(),
    };

    TestBed.configureTestingModule({
      imports: [PublicPageComponent],
      providers: [
        provideRouter([]),
        { provide: CmsApiService, useValue: apiMock },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ slug: 'acme-studio', pageSlug: 'home' })),
            snapshot: {
              routeConfig: { path: 'sites/:slug/:pageSlug' },
              queryParamMap: convertToParamMap({}),
            },
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(PublicPageComponent);
    fixture.detectChanges();

    const title = TestBed.inject(Title);
    const meta = TestBed.inject(Meta);
    expect(title.getTitle()).toBe('Acme Default Home Title');
    expect(meta.getTag("name='description'")?.content).toBe('Acme site default meta description');
    expect(meta.getTag("property='og:image'")?.content).toBe('https://example.com/default-og.jpg');
    expect(meta.getTag("name='robots'")?.content).toBe('noindex, nofollow');
  });

  it('renders public language switcher and fetches requested ?lang=bn', () => {
    const bnPayload: PublicPagePayload = {
      ...publishedPayload,
      locale: 'bn',
      defaultLocale: 'en',
      supportedLocales: [
        { code: 'en', name: 'English', nativeName: 'English', dir: 'ltr' },
        { code: 'bn', name: 'Bangla', nativeName: 'বাংলা', dir: 'ltr' },
      ],
      site: {
        ...publishedPayload.site,
        title: 'মারিয়া কেক',
      },
      page: {
        ...publishedPayload.page,
        blocks: [{ id: 'h1', type: 'hero', props: { heading: 'স্বাগতম মারিয়া কেক-এ' } }],
      },
    };
    const apiMock = {
      getPublicPage: vi.fn(() => of(bnPayload)),
      getPreviewByToken: vi.fn(),
    };

    TestBed.configureTestingModule({
      imports: [PublicPageComponent],
      providers: [
        provideRouter([]),
        { provide: CmsApiService, useValue: apiMock },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ slug: 'maria-cake', pageSlug: 'home' })),
            queryParamMap: of(convertToParamMap({ lang: 'bn' })),
            snapshot: {
              routeConfig: { path: 'sites/:slug/:pageSlug' },
              queryParamMap: convertToParamMap({ lang: 'bn' }),
            },
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(PublicPageComponent);
    fixture.detectChanges();

    expect(apiMock.getPublicPage).toHaveBeenCalledWith('maria-cake', 'home', 'bn');
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('মারিয়া কেক');
    expect(el.textContent).toContain('স্বাগতম মারিয়া কেক-এ');
    expect(el.querySelectorAll('.pub-lang-btn')).toHaveLength(2);
  });

  it('hides visitor language switcher when showLanguageSwitcher is false', () => {
    const lockedPayload: PublicPagePayload = {
      ...publishedPayload,
      locale: 'bn',
      defaultLocale: 'bn',
      supportedLocales: [
        { code: 'en', name: 'English', nativeName: 'English', dir: 'ltr' },
        { code: 'bn', name: 'Bangla', nativeName: 'বাংলা', dir: 'ltr' },
      ],
      site: {
        ...publishedPayload.site,
        settings: {
          ...publishedPayload.site.settings,
          defaultLocale: 'bn',
          showLanguageSwitcher: false,
        },
      },
    };
    const apiMock = {
      getPublicPage: vi.fn(() => of(lockedPayload)),
      getPreviewByToken: vi.fn(),
    };

    TestBed.configureTestingModule({
      imports: [PublicPageComponent],
      providers: [
        provideRouter([]),
        { provide: CmsApiService, useValue: apiMock },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ slug: 'maria-cake', pageSlug: 'home' })),
            queryParamMap: of(convertToParamMap({})),
            snapshot: {
              routeConfig: { path: 'sites/:slug/:pageSlug' },
              queryParamMap: convertToParamMap({}),
            },
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(PublicPageComponent);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.public-lang-switch')).toBeNull();
  });
});

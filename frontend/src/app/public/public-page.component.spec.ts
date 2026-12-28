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
});

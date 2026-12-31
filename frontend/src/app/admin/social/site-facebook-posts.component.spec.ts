import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import type { Page, Site } from '../../core/models/cms.models';
import { AuthService } from '../../core/services/auth.service';
import { CmsApiService } from '../../core/services/cms-api.service';
import { SiteFacebookPostsComponent } from './site-facebook-posts.component';

const mockSite: Site = {
  id: 'site-1',
  tenantId: 'tenant-1',
  slug: 'maria-cake',
  title: 'Maria Cake',
  theme: {},
  settings: { socialLinks: { facebook: 'https://www.facebook.com/MariaCakeShop' } },
  isPublished: true,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const mockPage: Page = {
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
  blocks: [{ id: 'hero-1', type: 'hero', props: { heading: 'Welcome' } }],
  publishedBlocks: [{ id: 'hero-1', type: 'hero', props: { heading: 'Welcome' } }],
  publishAt: null,
  publishedAt: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

describe('SiteFacebookPostsComponent', () => {
  it('fetches preview details and publishes a Facebook post block onto the selected page', () => {
    const previewFacebookPost = vi.fn(() =>
      of({
        fetched: true,
        postUrl: 'https://www.facebook.com/MariaCakeShop/posts/99',
        authorName: 'Maria Cake Official',
        caption: 'Weekend Halud special cake booking open!',
        imageUrl: 'https://cdn.example.com/halud.jpg',
      }),
    );

    const updatedPage: Page = {
      ...mockPage,
      blocks: [
        ...mockPage.blocks,
        {
          id: 'facebook_post_abc12345',
          type: 'facebook_post',
          props: {
            authorName: 'Maria Cake Official',
            postUrl: 'https://www.facebook.com/MariaCakeShop/posts/99',
            caption: 'Weekend Halud special cake booking open!',
          },
        },
      ],
    };
    const publishFacebookPost = vi.fn(() =>
      of({ page: updatedPage, block: updatedPage.blocks[1]! }),
    );

    TestBed.configureTestingModule({
      imports: [SiteFacebookPostsComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { parent: { snapshot: { paramMap: { get: () => 'site-1' } } } },
        },
        {
          provide: AuthService,
          useValue: { user: () => ({ id: 'u1', tenantId: 'tenant-1', role: 'owner' }) },
        },
        {
          provide: CmsApiService,
          useValue: {
            getSite: () => of(mockSite),
            listPages: () => of({ items: [mockPage], total: 1 }),
            previewFacebookPost,
            publishFacebookPost,
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(SiteFacebookPostsComponent);
    fixture.detectChanges();
    const cmp = fixture.componentInstance;

    cmp.form.controls.postUrl.setValue('https://www.facebook.com/MariaCakeShop/posts/99');
    cmp.fetchPreview();

    expect(previewFacebookPost).toHaveBeenCalledWith(
      'site-1',
      'https://www.facebook.com/MariaCakeShop/posts/99',
    );
    expect(cmp.form.controls.caption.value).toBe('Weekend Halud special cake booking open!');

    cmp.publishPost();
    expect(publishFacebookPost).toHaveBeenCalledOnce();
    expect(cmp.existingPosts().length).toBe(1);
    expect(cmp.feedback()).toContain('published live');
  });
});

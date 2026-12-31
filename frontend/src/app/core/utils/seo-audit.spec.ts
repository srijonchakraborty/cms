import { describe, expect, it } from 'vitest';
import { auditPageSeo, suggestSeoFromPage } from './seo-audit';

describe('SEO audit & suggestion helpers', () => {
  it('scores a fully optimized page at 100 and flags missing fields on sparse pages', () => {
    const full = auditPageSeo({
      pageTitle: 'Our Cakes',
      pageSlug: 'cakes',
      seoTitle: 'Maria Cake — Fresh Cream & Celebration Cakes in London',
      seoDescription:
        'Order 100% egg-free birthday, office event, anniversary, welcome, marriage, and halud cakes baked fresh daily.',
      seoImageUrl: 'https://example.com/cakes.jpg',
      blocks: [
        { id: 'h1', type: 'hero', props: { heading: 'Our Fresh Cream Cakes' } },
        {
          id: 'g1',
          type: 'gallery',
          props: {
            images: [{ url: 'https://example.com/a.jpg', alt: 'Birthday cake' }],
          },
        },
      ],
      siteTitle: 'Maria Cake',
    });

    expect(full.score).toBe(100);
    expect(full.level).toBe('good');
    expect(full.actionItems).toEqual([]);

    const sparse = auditPageSeo({
      pageTitle: 'Home',
      pageSlug: 'home',
      blocks: [{ id: 'i1', type: 'image', props: { url: 'https://example.com/a.jpg', alt: '' } }],
      siteTitle: 'Maria Cake',
    });
    expect(sparse.score).toBeLessThan(50);
    expect(sparse.level).toBe('poor');
    expect(sparse.actionItems.length).toBeGreaterThanOrEqual(3);
    expect(sparse.checks.find((c) => c.id === 'seo_desc')?.status).toBe('fail');
    expect(sparse.checks.find((c) => c.id === 'og_image')?.status).toBe('fail');
  });

  it('extracts suggested SEO title, description, and image from page blocks', () => {
    const suggestion = suggestSeoFromPage({
      pageTitle: 'Home',
      siteTitle: 'Maria Cake',
      blocks: [
        {
          id: 'h1',
          type: 'hero',
          props: {
            heading: 'Fresh Cream Celebration Cakes',
            subheading: 'Handcrafted egg-free cakes for birthdays, anniversaries, and halud.',
            backgroundImageUrl: 'https://example.com/hero.jpg',
          },
        },
      ],
    });

    expect(suggestion.seoTitle).toContain('Fresh Cream Celebration Cakes');
    expect(suggestion.seoDescription).toContain('Handcrafted egg-free cakes');
    expect(suggestion.seoImageUrl).toBe('https://example.com/hero.jpg');
  });
});

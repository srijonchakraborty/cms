import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { GalleryBlockComponent } from './gallery-block.component';

describe('GalleryBlockComponent', () => {
  const sampleProps = {
    heading: 'Signature Cakes',
    showCategoryFilter: true,
    categories: ['Birthday', 'Office Event', 'Anniversary', 'Welcome', 'Marriage', 'Halud'],
    images: [
      {
        url: 'https://example.com/bday.jpg',
        alt: 'Strawberry Birthday Cake',
        caption: '£34.99',
        category: 'Birthday',
      },
      {
        url: 'https://example.com/halud.jpg',
        alt: 'Marigold Halud Cake',
        caption: '£44.00',
        category: 'Halud',
      },
      {
        url: 'https://example.com/marriage.jpg',
        alt: 'Tiered Marriage Cake',
        caption: '£95.00',
        category: 'Marriage',
      },
    ],
  };

  it('renders category filter pills and filters cards when clicked', () => {
    TestBed.configureTestingModule({
      imports: [GalleryBlockComponent],
    });

    const fixture = TestBed.createComponent(GalleryBlockComponent);
    fixture.componentRef.setInput('props', sampleProps);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const pills = [...el.querySelectorAll('.cat-pill')].map((btn) => btn.textContent?.trim());
    expect(pills[0]).toBe('All (3)');
    expect(pills).toContain('Birthday (1)');
    expect(pills).toContain('Halud (1)');
    expect(pills).toContain('Marriage (1)');
    expect(el.querySelectorAll('.gallery-card')).toHaveLength(3);

    const haludBtn = [...el.querySelectorAll<HTMLButtonElement>('.cat-pill')].find((b) =>
      b.textContent?.includes('Halud'),
    );
    haludBtn?.click();
    fixture.detectChanges();

    const cards = el.querySelectorAll('.gallery-card');
    expect(cards).toHaveLength(1);
    expect(cards[0]?.textContent).toContain('Marigold Halud Cake');
    expect(haludBtn?.getAttribute('aria-pressed')).toBe('true');

    // Empty category displays empty message
    const officeBtn = [...el.querySelectorAll<HTMLButtonElement>('.cat-pill')].find((b) =>
      b.textContent?.includes('Office Event'),
    );
    officeBtn?.click();
    fixture.detectChanges();
    expect(el.querySelectorAll('.gallery-card')).toHaveLength(0);
    expect(el.querySelector('.empty-category')?.textContent).toContain('Office Event');
  });

  it('supports initialCategory input and hiding filter bar', () => {
    TestBed.configureTestingModule({
      imports: [GalleryBlockComponent],
    });

    const fixture = TestBed.createComponent(GalleryBlockComponent);
    fixture.componentRef.setInput('props', sampleProps);
    fixture.componentRef.setInput('initialCategory', 'marriage');
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('.gallery-card')).toHaveLength(1);
    expect(el.textContent).toContain('Tiered Marriage Cake');

    fixture.componentRef.setInput('props', { ...sampleProps, showCategoryFilter: false });
    fixture.detectChanges();
    expect(el.querySelector('.category-bar')).toBeNull();
  });
});

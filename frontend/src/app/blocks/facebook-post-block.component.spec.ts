import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { FacebookPostBlockComponent } from './facebook-post-block.component';

describe('FacebookPostBlockComponent', () => {
  it('renders caption, photo, and sanitized Facebook link while blocking javascript URLs', () => {
    TestBed.configureTestingModule({
      imports: [FacebookPostBlockComponent],
    });

    const fixture = TestBed.createComponent(FacebookPostBlockComponent);
    fixture.componentRef.setInput('props', {
      heading: 'Latest Offer',
      authorName: 'Maria Cake',
      postUrl: 'https://www.facebook.com/MariaCakeShop/posts/12345',
      publishedDate: 'Today',
      caption: 'Fresh strawberry cream cake available for order today!',
      imageUrl: 'https://example.com/cake.jpg',
      ctaLabel: 'Open Post',
    });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Maria Cake');
    expect(el.textContent).toContain('Fresh strawberry cream cake available for order today!');
    const link = el.querySelector('a.fb-link-btn') as HTMLAnchorElement | null;
    expect(link?.getAttribute('href')).toBe('https://www.facebook.com/MariaCakeShop/posts/12345');

    // Non-Facebook or javascript: URLs must be stripped
    fixture.componentRef.setInput('props', {
      authorName: 'Maria Cake',
      postUrl: 'javascript:alert(1)',
      caption: 'Unsafe link check',
      imageUrl: 'javascript:alert(2)',
    });
    fixture.detectChanges();
    expect(el.querySelector('a.fb-link-btn')).toBeNull();
    expect(el.querySelector('img.fb-media-img')).toBeNull();
  });
});

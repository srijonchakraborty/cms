import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { asString, safeImageUrl } from './safe-url';

interface GalleryItem {
  url: string;
  alt: string;
  caption: string;
}

@Component({
  selector: 'app-gallery-block',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="gallery-block">
      @if (heading()) {
        <h2 class="gallery-heading">{{ heading() }}</h2>
      }
      <div class="gallery-grid">
        @for (item of images(); track $index) {
          <figure class="gallery-card">
            <div class="gallery-img-wrap">
              <img [src]="item.url" [alt]="item.alt" loading="lazy" />
            </div>
            <figcaption class="gallery-body">
              <div class="gallery-title">{{ item.alt }}</div>
              @if (item.caption) {
                <div class="gallery-caption">{{ item.caption }}</div>
              }
            </figcaption>
          </figure>
        }
      </div>
    </section>
  `,
  styles: [
    `
      .gallery-heading {
        margin: 0 0 18px;
        font-size: 24px;
        font-weight: 700;
        letter-spacing: -0.02em;
      }
      .gallery-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
        gap: 18px;
      }
      .gallery-card {
        margin: 0;
        background: var(--site-surface, #ffffff);
        border-radius: 14px;
        border: 1px solid var(--site-border, rgba(0, 0, 0, 0.08));
        overflow: hidden;
        box-shadow: 0 4px 16px rgba(24, 24, 27, 0.05);
        transition: transform 0.16s ease, box-shadow 0.16s ease;
      }
      .gallery-card:hover {
        transform: translateY(-2px);
        box-shadow: 0 12px 26px rgba(24, 24, 27, 0.1);
      }
      .gallery-img-wrap {
        overflow: hidden;
        background: var(--bg-subtle);
      }
      img {
        display: block;
        width: 100%;
        height: 210px;
        object-fit: cover;
        transition: transform 0.25s ease;
      }
      .gallery-card:hover img {
        transform: scale(1.04);
      }
      .gallery-body {
        padding: 14px 16px;
      }
      .gallery-title {
        font-size: 15px;
        font-weight: 700;
        color: var(--site-ink, var(--ink-primary));
      }
      .gallery-caption {
        margin-top: 4px;
        font-size: 13px;
        color: var(--site-primary, var(--ink-secondary));
        font-weight: 600;
      }
    `,
  ],
})
export class GalleryBlockComponent {
  readonly props = input<Record<string, unknown>>({});

  readonly heading = computed(() => asString(this.props()['heading']));
  readonly images = computed<GalleryItem[]>(() => {
    const raw = this.props()['images'];
    if (!Array.isArray(raw)) {
      return [];
    }
    const items: GalleryItem[] = [];
    for (const entry of raw) {
      if (!entry || typeof entry !== 'object') continue;
      const rec = entry as Record<string, unknown>;
      const url = safeImageUrl(rec['url']);
      if (!url) continue;
      items.push({
        url,
        alt: asString(rec['alt'], 'Gallery image'),
        caption: asString(rec['caption']),
      });
    }
    return items;
  });
}

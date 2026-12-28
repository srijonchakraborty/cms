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
          <figure class="gallery-item">
            <img [src]="item.url" [alt]="item.alt" loading="lazy" />
            @if (item.caption) {
              <figcaption>{{ item.caption }}</figcaption>
            }
          </figure>
        }
      </div>
    </section>
  `,
  styles: [
    `
      .gallery-heading {
        margin: 0 0 14px;
        font-size: 20px;
      }
      .gallery-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
        gap: 14px;
      }
      .gallery-item {
        margin: 0;
      }
      img {
        width: 100%;
        height: 180px;
        object-fit: cover;
        border-radius: var(--radius-md);
        border: 1px solid var(--border-hairline);
      }
      figcaption {
        margin-top: 6px;
        font-size: 12px;
        color: var(--ink-muted);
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

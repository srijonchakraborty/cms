import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { asString, safeImageUrl } from './safe-url';

interface GalleryItem {
  url: string;
  alt: string;
  caption: string;
  category: string;
}

interface CategoryPill {
  label: string;
  count: number;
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

      @if (showFilterBar() && categoryPills().length > 0) {
        <div class="category-bar" role="group" aria-label="Filter items by category">
          <button
            type="button"
            class="cat-pill"
            [class.active]="activeCategory() === 'All'"
            [attr.aria-pressed]="activeCategory() === 'All'"
            (click)="selectCategory('All')"
          >
            {{ allLabel() }} ({{ images().length }})
          </button>
          @for (cat of categoryPills(); track cat.label) {
            <button
              type="button"
              class="cat-pill"
              [class.active]="activeCategory().toLowerCase() === cat.label.toLowerCase()"
              [attr.aria-pressed]="activeCategory().toLowerCase() === cat.label.toLowerCase()"
              (click)="selectCategory(cat.label)"
            >
              {{ cat.label }} ({{ cat.count }})
            </button>
          }
        </div>
      }

      @if (filteredImages().length > 0) {
        <div class="gallery-grid">
          @for (item of filteredImages(); track $index) {
            <figure class="gallery-card">
              <div class="gallery-img-wrap">
                <img [src]="item.url" [alt]="item.alt" loading="lazy" />
                @if (item.category) {
                  <span class="card-cat-badge">{{ item.category }}</span>
                }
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
      } @else {
        <p class="empty-category">No items in "{{ activeCategory() }}" yet.</p>
      }
    </section>
  `,
  styles: [
    `
      .gallery-heading {
        margin: 0 0 14px;
        font-size: 24px;
        font-weight: 700;
        letter-spacing: -0.02em;
      }
      .category-bar {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-bottom: 18px;
      }
      .cat-pill {
        border: 1px solid var(--site-border, rgba(0, 0, 0, 0.14));
        background: var(--site-surface, #ffffff);
        color: var(--site-ink, var(--ink-primary));
        border-radius: 999px;
        padding: 7px 14px;
        font-family: inherit;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
        transition:
          background-color 0.15s ease,
          border-color 0.15s ease,
          color 0.15s ease;
      }
      .cat-pill:hover {
        border-color: var(--site-primary, var(--accent-primary));
        color: var(--site-primary, var(--accent-primary));
      }
      .cat-pill.active {
        background: var(--site-primary, var(--accent-primary));
        border-color: var(--site-primary, var(--accent-primary));
        color: #ffffff;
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
        transition:
          transform 0.16s ease,
          box-shadow 0.16s ease;
      }
      .gallery-card:hover {
        transform: translateY(-2px);
        box-shadow: 0 12px 26px rgba(24, 24, 27, 0.1);
      }
      .gallery-img-wrap {
        position: relative;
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
      .card-cat-badge {
        position: absolute;
        top: 10px;
        left: 10px;
        padding: 4px 10px;
        border-radius: 999px;
        background: rgba(15, 23, 42, 0.78);
        color: #ffffff;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.02em;
        backdrop-filter: blur(4px);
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
      .empty-category {
        margin: 0;
        padding: 24px 16px;
        border-radius: 12px;
        border: 1px dashed var(--site-border, rgba(0, 0, 0, 0.16));
        color: var(--site-ink-muted, var(--ink-secondary));
        font-size: 14px;
        text-align: center;
      }
    `,
  ],
})
export class GalleryBlockComponent {
  readonly props = input<Record<string, unknown>>({});
  readonly initialCategory = input<string | null>(null);
  readonly allLabel = input<string>('All');

  private readonly userSelectedCategory = signal<string | null>(null);

  readonly heading = computed(() => asString(this.props()['heading']));
  readonly showFilterBar = computed(() => this.props()['showCategoryFilter'] !== false);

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
        category: asString(rec['category']),
      });
    }
    return items;
  });

  readonly categoryPills = computed<CategoryPill[]>(() => {
    const orderedNames: string[] = [];
    const seen = new Set<string>();
    const addName = (raw: unknown): void => {
      if (typeof raw !== 'string') return;
      const trimmed = raw.trim();
      if (!trimmed) return;
      const key = trimmed.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      orderedNames.push(trimmed);
    };

    const configured = this.props()['categories'];
    if (Array.isArray(configured)) {
      for (const c of configured) addName(c);
    }
    for (const item of this.images()) {
      addName(item.category);
    }

    return orderedNames.map((label) => {
      const target = label.toLowerCase();
      const count = this.images().filter((img) => img.category.toLowerCase() === target).length;
      return { label, count };
    });
  });

  private readonly matchedInitialCategory = computed<string | null>(() => {
    const rawInit = this.initialCategory()?.trim();
    if (!rawInit) return null;
    const normalized = rawInit.toLowerCase();
    const match = this.categoryPills().find(
      (p) =>
        p.label.toLowerCase() === normalized ||
        p.label.toLowerCase().replace(/[^a-z0-9]+/g, '-') === normalized,
    );
    return match?.label ?? null;
  });

  readonly activeCategory = computed<string>(
    () => this.userSelectedCategory() ?? this.matchedInitialCategory() ?? 'All',
  );

  readonly filteredImages = computed<GalleryItem[]>(() => {
    const selected = this.activeCategory();
    if (!selected || selected === 'All') {
      return this.images();
    }
    const target = selected.toLowerCase();
    return this.images().filter((item) => item.category.toLowerCase() === target);
  });

  selectCategory(category: string): void {
    this.userSelectedCategory.set(category);
  }
}

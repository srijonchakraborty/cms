import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { asString, safeFacebookHref, safeImageUrl } from './safe-url';

@Component({
  selector: 'app-facebook-post-block',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="fb-section">
      @if (heading()) {
        <h2 class="fb-section-heading">{{ heading() }}</h2>
      }

      <article class="fb-card" [class.featured]="displayStyle() === 'featured'">
        <header class="fb-card-header">
          <div class="fb-author-wrap">
            @if (authorAvatarUrl(); as avatar) {
              <img class="fb-avatar" [src]="avatar" [alt]="authorName()" loading="lazy" />
            } @else {
              <span class="fb-avatar-fallback" aria-hidden="true">{{ authorInitial() }}</span>
            }
            <div>
              <div class="fb-author-name">{{ authorName() }}</div>
              @if (publishedDate()) {
                <div class="fb-date">{{ publishedDate() }}</div>
              }
            </div>
          </div>
          <span class="fb-pill" aria-label="Facebook post">f Facebook</span>
        </header>

        <p class="fb-caption">{{ caption() }}</p>

        @if (imageUrl(); as img) {
          <div class="fb-media-wrap">
            <img class="fb-media-img" [src]="img" [alt]="imageAlt()" loading="lazy" />
          </div>
        }

        @if (postHref(); as link) {
          <footer class="fb-card-footer">
            <a
              class="fb-link-btn"
              [href]="link"
              target="_blank"
              rel="noopener noreferrer"
            >
              {{ ctaLabel() }} ↗
            </a>
          </footer>
        }
      </article>
    </section>
  `,
  styles: [
    `
      .fb-section-heading {
        margin: 0 0 14px;
        font-size: 24px;
        font-weight: 700;
        letter-spacing: -0.02em;
      }
      .fb-card {
        background: var(--site-surface, #ffffff);
        border: 1px solid var(--site-border, rgba(15, 23, 42, 0.12));
        border-radius: 14px;
        overflow: hidden;
        box-shadow: 0 2px 10px rgba(15, 23, 42, 0.05);
      }
      .fb-card.featured {
        border-color: #1877f2;
        box-shadow: 0 8px 24px rgba(24, 119, 242, 0.12);
      }
      .fb-card-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
        padding: 16px 18px 10px;
      }
      .fb-author-wrap {
        display: flex;
        align-items: center;
        gap: 10px;
      }
      .fb-avatar,
      .fb-avatar-fallback {
        width: 40px;
        height: 40px;
        border-radius: 999px;
        object-fit: cover;
        flex-shrink: 0;
      }
      .fb-avatar-fallback {
        background: #1877f2;
        color: #ffffff;
        display: grid;
        place-items: center;
        font-weight: 700;
        font-size: 16px;
      }
      .fb-author-name {
        font-weight: 700;
        font-size: 15px;
        color: var(--site-ink, #0f172a);
      }
      .fb-date {
        font-size: 12px;
        color: var(--site-ink-muted, #64748b);
      }
      .fb-pill {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 4px 10px;
        border-radius: 999px;
        background: rgba(24, 119, 242, 0.12);
        color: #1877f2;
        font-size: 12px;
        font-weight: 700;
      }
      .fb-caption {
        margin: 0;
        padding: 6px 18px 14px;
        font-size: 15px;
        line-height: 1.65;
        white-space: pre-wrap;
        color: var(--site-ink, #1e293b);
      }
      .fb-media-wrap {
        background: rgba(15, 23, 42, 0.04);
        max-height: 480px;
        overflow: hidden;
      }
      .fb-media-img {
        display: block;
        width: 100%;
        max-height: 480px;
        object-fit: cover;
      }
      .fb-card-footer {
        padding: 12px 18px 16px;
        border-top: 1px solid var(--site-border, rgba(15, 23, 42, 0.08));
        display: flex;
        justify-content: flex-end;
      }
      .fb-link-btn {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 8px 16px;
        border-radius: 8px;
        background: #1877f2;
        color: #ffffff;
        font-size: 13px;
        font-weight: 600;
        text-decoration: none;
      }
      .fb-link-btn:hover {
        filter: brightness(0.95);
        text-decoration: none;
      }
    `,
  ],
})
export class FacebookPostBlockComponent {
  readonly props = input.required<Record<string, unknown>>();

  readonly heading = computed(() => asString(this.props()['heading']));
  readonly authorName = computed(() => asString(this.props()['authorName'], 'Facebook Page'));
  readonly authorInitial = computed(() => this.authorName().trim().slice(0, 1).toUpperCase() || 'F');
  readonly authorAvatarUrl = computed(() => safeImageUrl(this.props()['authorAvatarUrl']));
  readonly publishedDate = computed(() => asString(this.props()['publishedDate']));
  readonly caption = computed(() => asString(this.props()['caption']));
  readonly imageUrl = computed(() => safeImageUrl(this.props()['imageUrl']));
  readonly imageAlt = computed(
    () => asString(this.props()['imageAlt']) || `${this.authorName()} Facebook post photo`,
  );
  readonly postHref = computed(() => safeFacebookHref(this.props()['postUrl']));
  readonly ctaLabel = computed(() => asString(this.props()['ctaLabel'], 'View on Facebook'));
  readonly displayStyle = computed(() =>
    asString(this.props()['displayStyle']) === 'featured' ? 'featured' : 'card',
  );
}

import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { asString, safeHref, safeImageUrl } from './safe-url';

@Component({
  selector: 'app-hero-block',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      class="hero-block"
      [class.center]="align() === 'center'"
      [style.background-image]="bgStyle()"
    >
      <div class="hero-inner">
        <h1 class="hero-heading">{{ heading() }}</h1>
        @if (subheading()) {
          <p class="hero-sub">{{ subheading() }}</p>
        }
        @if (ctaLabel()) {
          <a class="hero-cta" [href]="ctaHref()">{{ ctaLabel() }}</a>
        }
      </div>
    </section>
  `,
  styles: [
    `
      .hero-block {
        padding: 56px 28px;
        border-radius: var(--radius-lg);
        background: var(--bg-subtle);
        background-size: cover;
        background-position: center;
        border: 1px solid var(--border-hairline);
      }
      .hero-block.center {
        text-align: center;
      }
      .hero-inner {
        max-width: 720px;
        margin: 0 auto;
      }
      .hero-block:not(.center) .hero-inner {
        margin: 0;
      }
      .hero-heading {
        margin: 0 0 12px;
        font-size: clamp(26px, 4vw, 40px);
        line-height: 1.15;
        letter-spacing: -0.02em;
      }
      .hero-sub {
        margin: 0 0 20px;
        font-size: 16px;
        color: var(--ink-secondary);
      }
      .hero-cta {
        display: inline-flex;
        align-items: center;
        padding: 10px 18px;
        border-radius: var(--radius-md);
        background: var(--site-primary, var(--accent-primary));
        color: #ffffff;
        font-weight: 600;
        font-size: 14px;
        text-decoration: none;
      }
    `,
  ],
})
export class HeroBlockComponent {
  readonly props = input<Record<string, unknown>>({});

  readonly heading = computed(() => asString(this.props()['heading'], 'Hero heading'));
  readonly subheading = computed(() => asString(this.props()['subheading']));
  readonly ctaLabel = computed(() => asString(this.props()['ctaLabel']));
  readonly ctaHref = computed(() => safeHref(this.props()['ctaHref']));
  readonly align = computed(() => (this.props()['align'] === 'center' ? 'center' : 'left'));
  readonly bgStyle = computed(() => {
    const url = safeImageUrl(this.props()['backgroundImageUrl']);
    return url ? `linear-gradient(rgba(255,255,255,0.82), rgba(255,255,255,0.82)), url("${url}")` : 'none';
  });
}

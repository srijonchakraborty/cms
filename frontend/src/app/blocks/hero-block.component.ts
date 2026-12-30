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
      [class.has-bg]="hasBgImage()"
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
        padding: 64px 36px;
        border-radius: 18px;
        background: linear-gradient(135deg, rgba(157, 23, 77, 0.06), rgba(255, 255, 255, 0.96));
        background-size: cover;
        background-position: center;
        border: 1px solid rgba(0, 0, 0, 0.08);
        box-shadow: 0 12px 32px rgba(24, 24, 27, 0.06);
      }
      .hero-block.has-bg {
        padding: 84px 40px;
        color: #ffffff;
        border-color: transparent;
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
        margin: 0 0 14px;
        font-size: clamp(28px, 4.2vw, 46px);
        font-weight: 800;
        line-height: 1.12;
        letter-spacing: -0.025em;
      }
      .hero-sub {
        margin: 0 0 24px;
        font-size: 17px;
        line-height: 1.6;
        color: var(--ink-secondary);
      }
      .hero-block.has-bg .hero-sub {
        color: rgba(255, 255, 255, 0.92);
      }
      .hero-cta {
        display: inline-flex;
        align-items: center;
        padding: 12px 24px;
        border-radius: 999px;
        background: var(--site-primary, var(--accent-primary));
        color: #ffffff;
        font-weight: 700;
        font-size: 14px;
        text-decoration: none;
        box-shadow: 0 6px 18px rgba(0, 0, 0, 0.16);
        transition: transform 0.15s ease, opacity 0.15s ease;
      }
      .hero-cta:hover {
        transform: translateY(-1px);
        opacity: 0.94;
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
  readonly hasBgImage = computed(() => Boolean(safeImageUrl(this.props()['backgroundImageUrl'])));
  readonly bgStyle = computed(() => {
    const url = safeImageUrl(this.props()['backgroundImageUrl']);
    return url
      ? `linear-gradient(115deg, rgba(39, 18, 27, 0.78), rgba(157, 23, 77, 0.48)), url("${url}")`
      : 'none';
  });
}

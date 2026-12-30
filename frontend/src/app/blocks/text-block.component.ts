import {
  ChangeDetectionStrategy,
  Component,
  SecurityContext,
  computed,
  inject,
  input,
} from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { asString } from './safe-url';

@Component({
  selector: 'app-text-block',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="text-block">
      @if (heading()) {
        <h2 class="text-heading">{{ heading() }}</h2>
      }
      <div class="text-body" [innerHTML]="sanitizedBody()"></div>
    </section>
  `,
  styles: [
    `
      .text-block {
        padding: 24px 28px;
        background: var(--site-surface, #ffffff);
        border: 1px solid var(--site-border, rgba(0, 0, 0, 0.08));
        border-radius: 14px;
        box-shadow: 0 4px 14px rgba(24, 24, 27, 0.04);
      }
      .text-heading {
        margin: 0 0 12px;
        font-size: 24px;
        font-weight: 700;
        letter-spacing: -0.02em;
        color: var(--site-ink, var(--ink-primary));
      }
      .text-body {
        font-size: 15px;
        line-height: 1.75;
        color: var(--site-ink-muted, var(--ink-secondary));
        max-width: 78ch;
      }
      .text-body :where(h2, h3, h4) {
        color: var(--site-ink, var(--ink-primary));
        margin: 18px 0 8px;
      }
      .text-body :where(ul, ol) {
        padding-left: 20px;
      }
      .text-body blockquote {
        margin: 14px 0;
        padding: 10px 16px;
        border-left: 3px solid var(--site-primary, var(--accent-primary));
        background: rgba(0, 0, 0, 0.02);
        border-radius: 0 8px 8px 0;
      }
    `,
  ],
})
export class TextBlockComponent {
  private readonly sanitizer = inject(DomSanitizer);
  readonly props = input<Record<string, unknown>>({});

  readonly heading = computed(() => asString(this.props()['heading']));
  readonly sanitizedBody = computed(() => {
    const raw = asString(this.props()['body']);
    return this.sanitizer.sanitize(SecurityContext.HTML, raw) ?? '';
  });
}

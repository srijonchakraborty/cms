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
        padding: 12px 0;
        max-width: 72ch;
      }
      .text-heading {
        margin: 0 0 10px;
        font-size: 22px;
        font-weight: 600;
        letter-spacing: -0.01em;
      }
      .text-body {
        font-size: 15px;
        line-height: 1.7;
        color: var(--ink-secondary);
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

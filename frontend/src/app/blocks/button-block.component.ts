import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { asString, safeHref } from './safe-url';

@Component({
  selector: 'app-button-block',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="button-wrap">
      <a
        class="btn-link"
        [class.secondary]="variant() === 'secondary'"
        [class.outline]="variant() === 'outline'"
        [href]="href()"
        [attr.target]="openInNewTab() ? '_blank' : null"
        [attr.rel]="openInNewTab() ? 'noopener noreferrer' : null"
      >
        {{ label() }}
      </a>
    </div>
  `,
  styles: [
    `
      .button-wrap {
        padding: 6px 0;
      }
      .btn-link {
        display: inline-flex;
        align-items: center;
        padding: 11px 22px;
        border-radius: 999px;
        font-weight: 700;
        font-size: 14px;
        background: var(--site-primary, var(--accent-primary));
        color: #ffffff;
        text-decoration: none;
        box-shadow: 0 4px 14px rgba(0, 0, 0, 0.12);
        transition: transform 0.14s ease, opacity 0.14s ease;
      }
      .btn-link:hover {
        transform: translateY(-1px);
        opacity: 0.94;
        text-decoration: none;
      }
      .btn-link.secondary {
        background: var(--site-secondary, var(--ink-primary));
      }
      .btn-link.outline {
        background: transparent;
        color: var(--site-ink, var(--ink-primary));
        border: 1px solid var(--site-border, var(--border-strong));
      }
    `,
  ],
})
export class ButtonBlockComponent {
  readonly props = input<Record<string, unknown>>({});

  readonly label = computed(() => asString(this.props()['label'], 'Learn more'));
  readonly href = computed(() => safeHref(this.props()['href']));
  readonly variant = computed(() => {
    const v = this.props()['variant'];
    return v === 'secondary' || v === 'outline' ? v : 'primary';
  });
  readonly openInNewTab = computed(() => this.props()['openInNewTab'] === true);
}

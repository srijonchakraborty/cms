import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { asString, safeHref } from './safe-url';

interface FooterLink {
  label: string;
  href: string;
}

@Component({
  selector: 'app-footer-block',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <footer class="footer-block">
      <p class="copyright">{{ copyrightText() }}</p>
      @if (links().length > 0) {
        <nav class="footer-links" aria-label="Footer navigation">
          @for (link of links(); track $index) {
            <a [href]="link.href">{{ link.label }}</a>
          }
        </nav>
      }
    </footer>
  `,
  styles: [
    `
      .footer-block {
        margin-top: 24px;
        padding: 20px 0;
        border-top: 1px solid var(--site-border, var(--border-hairline));
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
        font-size: 13px;
        color: var(--site-ink-muted, var(--ink-muted));
      }
      .copyright {
        margin: 0;
      }
      .footer-links {
        display: flex;
        gap: 16px;
        flex-wrap: wrap;
      }
    `,
  ],
})
export class FooterBlockComponent {
  readonly props = input<Record<string, unknown>>({});

  readonly copyrightText = computed(() =>
    asString(this.props()['copyrightText'], '© 2026 All rights reserved.'),
  );

  readonly links = computed<FooterLink[]>(() => {
    const raw = this.props()['links'];
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item) => ({
        label: asString(item['label'], 'Link'),
        href: safeHref(item['href']),
      }));
  });
}

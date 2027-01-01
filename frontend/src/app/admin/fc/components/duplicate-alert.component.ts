import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { FcDuplicateWarning } from '../fc.models';

@Component({
  selector: 'app-fc-duplicate-alert',
  standalone: true,
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (warning(); as dup) {
      <div class="studio-card warn-banner" role="alert">
        {{ 'fc.dupAlertText' | t }}: <strong>{{ dup.recentInvoiceCode }}</strong> ({{ windowHours() }}h).
      </div>
    }
  `,
  styles: [
    `
      .warn-banner {
        background: #fef3c7;
        color: #92400e;
        margin-bottom: 12px;
      }
    `,
  ],
})
export class DuplicateAlertComponent {
  readonly warning = input<FcDuplicateWarning | null>(null);
  readonly windowHours = input<number>(48);
}

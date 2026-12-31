import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { FcRiskLevel } from '../fc.models';

@Component({
  selector: 'app-fc-risk-badge',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="risk-pill" [class]="'risk-' + level()">
      @switch (level()) {
        @case ('green') { Low Risk }
        @case ('yellow') { Medium Risk }
        @case ('red') { High Risk }
        @default { Unknown Risk }
      }
      @if (score() !== null && score() !== undefined) {
        ({{ score() }})
      }
    </span>
  `,
  styles: [
    `
      .risk-pill {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 2px 8px;
        border-radius: 999px;
        font-size: 11px;
        font-weight: 600;
      }
      .risk-green { background: #dcfce7; color: #166534; }
      .risk-yellow { background: #fef9c3; color: #854d0e; }
      .risk-red { background: #fee2e2; color: #991b1b; }
      .risk-unknown { background: #f3f4f6; color: #374151; }
    `,
  ],
})
export class RiskBadgeComponent {
  readonly level = input.required<FcRiskLevel>();
  readonly score = input<number | null>(null);
}

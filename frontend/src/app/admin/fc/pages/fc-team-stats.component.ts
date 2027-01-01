import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { FcModeratorStats } from '../fc.models';
import { FcApiService } from '../services/fc-api.service';

@Component({
  selector: 'app-fc-team-stats',
  standalone: true,
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-head">
      <div>
        <h1>{{ 'fc.teamStatsTitle' | t }}</h1>
        <p class="muted">{{ 'fc.teamStatsSubtitle' | t }}</p>
      </div>
    </div>

    @if (loading()) {
      <div class="studio-card">{{ 'fc.loading' | t }}</div>
    } @else if (error()) {
      <div class="studio-card error-banner">{{ error() }}</div>
    } @else if (stats().length === 0) {
      <div class="studio-card muted">No order performance records yet.</div>
    } @else {
      <div class="studio-card table-wrap">
        <table class="stats-table">
          <thead>
            <tr>
              <th>Member</th>
              <th>Total Orders</th>
              <th>Delivered</th>
              <th>Returned</th>
              <th>Delivery %</th>
              <th>Return %</th>
              <th>Risk Overrides</th>
            </tr>
          </thead>
          <tbody>
            @for (row of stats(); track row.userId) {
              <tr>
                <td><strong>{{ row.displayName }}</strong></td>
                <td>{{ row.totalOrders }}</td>
                <td>{{ row.deliveredOrders }}</td>
                <td>{{ row.returnedOrders }}</td>
                <td>{{ row.deliveryRatePct }}%</td>
                <td>{{ row.returnRatePct }}%</td>
                <td>{{ row.redOverridesCount }}</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    }
  `,
  styles: [
    `
      .page-head { margin-bottom: 16px; }
      .muted { color: var(--ink-muted); }
      .table-wrap { padding: 0; overflow-x: auto; }
      .stats-table { width: 100%; border-collapse: collapse; font-size: 13px; }
      .stats-table th, .stats-table td { padding: 10px 14px; border-bottom: 1px solid var(--border-hairline); text-align: left; }
      .error-banner { color: #b91c1c; }
    `,
  ],
})
export class FcTeamStatsComponent implements OnInit {
  private readonly fcApi = inject(FcApiService);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly stats = signal<FcModeratorStats[]>([]);

  ngOnInit(): void {
    this.fcApi.getTeamStats().subscribe({
      next: (rows) => {
        this.stats.set(rows);
        this.loading.set(false);
      },
      error: (err: { error?: { error?: { message?: string } } }) => {
        this.loading.set(false);
        this.error.set(err.error?.error?.message ?? 'Failed to load team performance');
      },
    });
  }
}

import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { FcFinanceSummary, FcPayout } from '../fc.models';
import { FcApiService } from '../services/fc-api.service';

@Component({
  selector: 'app-fc-money-tracker',
  standalone: true,
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-head">
      <div>
        <h1>{{ 'fc.financeTitle' | t }}</h1>
        <p class="muted">{{ 'fc.financeSubtitle' | t }}</p>
      </div>
      <div class="head-actions">
        <button type="button" class="studio-btn" [disabled]="syncing()" (click)="sync()">
          {{ syncing() ? 'Syncing...' : ('fc.syncPayoutsBtn' | t) }}
        </button>
        <button type="button" class="studio-btn studio-btn-primary" (click)="exportCsv()">
          {{ 'fc.exportCsvBtn' | t }}
        </button>
      </div>
    </div>

    @if (error()) {
      <div class="studio-card error-banner">{{ error() }}</div>
    }

    @if (loading()) {
      <div class="studio-card">{{ 'fc.loading' | t }}</div>
    } @else if (summary(); as s) {
      <div class="kpi-grid">
        <div class="studio-card">
          <div class="kpi-label">{{ 'fc.kpiPendingCod' | t }}</div>
          <div class="kpi-val">৳{{ s.pendingCodBdt }}</div>
          <div class="small muted">{{ s.inTransitOrBookedOrders }} in-flight parcels</div>
        </div>
        <div class="studio-card">
          <div class="kpi-label">{{ 'fc.kpiReturnLoss' | t }}</div>
          <div class="kpi-val warn">৳{{ s.twoWayReturnLossBdt }}</div>
          <div class="small muted">{{ s.returnedOrders }} returned / cancelled</div>
        </div>
        <div class="studio-card">
          <div class="kpi-label">{{ 'fc.kpiNetProfit' | t }}</div>
          <div class="kpi-val ok">৳{{ s.estimatedNetProfitBdt }}</div>
          <div class="small muted">Gross sales ৳{{ s.grossDeliveredSalesBdt }} ({{ s.deliveredOrders }} delivered)</div>
        </div>
        <div class="studio-card">
          <div class="kpi-label">{{ 'fc.kpiDiscrepancies' | t }}</div>
          <div class="kpi-val" [class.warn]="s.discrepancyCount > 0">৳{{ s.totalDiscrepancyBdt }}</div>
          <div class="small muted">{{ s.discrepancyCount }} mismatched settlements</div>
        </div>
      </div>

      <div class="studio-card table-wrap">
        <h2>{{ 'fc.payoutHistoryHeading' | t }}</h2>
        @if (payouts().length === 0) {
          <p class="muted small">No Steadfast settlements synced yet.</p>
        } @else {
          <table class="payout-table">
            <thead>
              <tr>
                <th>Payment ID</th>
                <th>Date</th>
                <th>Expected</th>
                <th>Received</th>
                <th>Diff</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              @for (p of payouts(); track p.id) {
                <tr>
                  <td>{{ p.externalPaymentId }}</td>
                  <td>{{ p.payoutDate || '-' }}</td>
                  <td>৳{{ p.expectedBdt }}</td>
                  <td>৳{{ p.receivedBdt }}</td>
                  <td>৳{{ p.discrepancyBdt }}</td>
                  <td><span class="badge">{{ p.status }}</span></td>
                </tr>
              }
            </tbody>
          </table>
        }
      </div>
    }
  `,
  styles: [
    `
      .page-head { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; margin-bottom: 16px; }
      .head-actions { display: flex; gap: 8px; }
      .kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 12px; margin-bottom: 16px; }
      .kpi-label { font-size: 11px; font-weight: 600; text-transform: uppercase; color: var(--ink-muted); }
      .kpi-val { font-size: 22px; font-weight: 700; margin-top: 6px; }
      .kpi-val.ok { color: #166534; }
      .kpi-val.warn { color: #b91c1c; }
      .muted { color: var(--ink-muted); }
      .small { font-size: 12px; margin-top: 4px; }
      .table-wrap { overflow-x: auto; }
      .payout-table { width: 100%; border-collapse: collapse; font-size: 13px; margin-top: 10px; }
      .payout-table th, .payout-table td { padding: 8px 10px; border-bottom: 1px solid var(--border-hairline); text-align: left; }
      .error-banner { color: #b91c1c; margin-bottom: 12px; }
    `,
  ],
})
export class FcMoneyTrackerComponent implements OnInit {
  private readonly fcApi = inject(FcApiService);

  readonly loading = signal(true);
  readonly syncing = signal(false);
  readonly error = signal<string | null>(null);
  readonly summary = signal<FcFinanceSummary | null>(null);
  readonly payouts = signal<FcPayout[]>([]);

  ngOnInit(): void {
    this.loadData();
  }

  private loadData(): void {
    this.loading.set(true);
    this.fcApi.getFinanceSummary().subscribe({
      next: (sum) => {
        this.summary.set(sum);
        this.loading.set(false);
      },
      error: (err: { error?: { error?: { message?: string } } }) => {
        this.loading.set(false);
        this.error.set(err.error?.error?.message ?? 'Failed to load COD finance summary');
      },
    });
    this.fcApi.listPayouts().subscribe({
      next: (rows) => this.payouts.set(rows),
      error: () => this.payouts.set([]),
    });
  }

  sync(): void {
    if (this.syncing()) return;
    this.syncing.set(true);
    this.error.set(null);
    this.fcApi.syncPayouts().subscribe({
      next: (rows) => {
        this.payouts.set(rows);
        this.syncing.set(false);
        this.loadData();
      },
      error: (err: { error?: { error?: { message?: string } } }) => {
        this.syncing.set(false);
        this.error.set(err.error?.error?.message ?? 'Steadfast payout sync failed');
      },
    });
  }

  exportCsv(): void {
    this.fcApi.downloadLedgerCsv().subscribe({
      next: (blob) => {
        if (typeof window === 'undefined') return;
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'fcommerce-ledger.csv';
        link.click();
        URL.revokeObjectURL(url);
      },
    });
  }
}

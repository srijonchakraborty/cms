import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { AuthService } from '../../../core/services/auth.service';
import { AdvancePaymentModalComponent } from '../components/advance-payment-modal.component';
import { RiskBadgeComponent } from '../components/risk-badge.component';
import type { FcOrder, FcShop } from '../fc.models';
import { FcApiService } from '../services/fc-api.service';

@Component({
  selector: 'app-fc-orders-list',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    TranslatePipe,
    RiskBadgeComponent,
    AdvancePaymentModalComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="no-print">
      <div class="page-head">
        <div>
          <h1>{{ 'fc.ordersTitle' | t }}</h1>
          <p class="muted">{{ 'fc.ordersSubtitle' | t }}</p>
        </div>
        <a class="studio-btn studio-btn-primary" routerLink="/admin/fc/quick-order">
          + {{ 'fc.nav.quickOrder' | t }}
        </a>
      </div>

      <div class="studio-card filter-bar">
        <div class="status-pills">
          @for (st of statuses; track st) {
            <button
              type="button"
              class="studio-btn"
              [class.studio-btn-primary]="statusFilter() === st"
              (click)="setStatus(st)"
            >
              {{ st }}
            </button>
          }
        </div>
        <div class="search-box">
          <label class="sr-only" for="fc-order-search">Search orders</label>
          <input
            id="fc-order-search"
            class="studio-input"
            type="text"
            [ngModel]="searchText()"
            (ngModelChange)="searchText.set($event)"
            placeholder="Invoice, phone, name"
          />
          <button type="button" class="studio-btn" (click)="loadOrders()">{{ 'fc.searchBtn' | t }}</button>
        </div>
      </div>

      @if (notice()) {
        <div class="studio-card success-banner">{{ notice() }}</div>
      }
      @if (loading()) {
        <div class="studio-card">{{ 'fc.loading' | t }}</div>
      } @else if (error()) {
        <div class="studio-card error-banner">{{ error() }}</div>
      } @else if (orders().length === 0) {
        <div class="studio-card muted">No orders match the current filter.</div>
      } @else {
        <div class="studio-card table-wrap">
          <table class="order-table">
            <thead>
              <tr>
                <th>Invoice</th>
                <th>Customer</th>
                <th>Zone</th>
                <th>COD Total</th>
                <th>Risk & Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              @for (order of orders(); track order.id) {
                <tr>
                  <td>
                    <strong>{{ order.invoiceCode }}</strong>
                    @if (order.trackingCode) {
                      <div class="small muted">Track: {{ order.trackingCode }}</div>
                    }
                  </td>
                  <td>
                    <div>{{ order.recipientName }}</div>
                    <div class="small muted">{{ order.recipientPhone }}</div>
                  </td>
                  <td>{{ order.district || order.deliveryZone }}</td>
                  <td>৳{{ order.codAmountBdt }}</td>
                  <td>
                    <div style="display: flex; flex-wrap: wrap; gap: 4px; align-items: center;">
                      <span class="badge">{{ order.status }}</span>
                      @if (order.placedVia && order.placedVia !== 'manual') {
                        <span class="badge">{{ order.placedVia }}</span>
                      }
                      @if (order.riskLevelSnapshot) {
                        <app-fc-risk-badge [level]="order.riskLevelSnapshot" />
                      }
                      @if (order.fraudScoreSnapshot !== null && order.fraudScoreSnapshot !== undefined) {
                        <span class="small muted">Score: {{ order.fraudScoreSnapshot }}</span>
                      }
                    </div>
                  </td>
                  <td>
                    <div class="row-actions">
                      @if (!order.consignmentId) {
                        <button
                          type="button"
                          class="studio-btn studio-btn-primary"
                          [disabled]="bookingId() === order.id"
                          (click)="bookParcel(order)"
                        >
                          {{ bookingId() === order.id ? 'Booking...' : ('fc.bookSteadfast' | t) }}
                        </button>
                      } @else {
                        <button
                          type="button"
                          class="studio-btn"
                          [disabled]="syncingId() === order.id"
                          (click)="syncStatus(order)"
                        >
                          {{ syncingId() === order.id ? 'Syncing...' : ('fc.syncStatusBtn' | t) }}
                        </button>
                      }
                      <button type="button" class="studio-btn" (click)="advanceModalOrder.set(order)">
                        {{ 'fc.advanceBtn' | t }}
                      </button>
                      <button type="button" class="studio-btn" (click)="openSlip(order)">
                        {{ 'fc.printSlip' | t }}
                      </button>
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </div>

    <app-fc-advance-payment-modal
      [order]="advanceModalOrder()"
      [isOwner]="isOwner()"
      (saveAdvance)="handleSaveAdvance($event)"
      (bookWithOverride)="handleBookOverride($event)"
      (closed)="advanceModalOrder.set(null)"
    />

    @if (printOrder(); as slip) {
      <div class="packing-slip-overlay">
        <div class="studio-card slip-sheet">
          <div class="slip-header">
            <div>
              <h2>{{ shop()?.name || 'F-Commerce Packing Slip' }}</h2>
              <div>Invoice: <strong>{{ slip.invoiceCode }}</strong></div>
            </div>
            @if (slip.trackingCode) {
              <div>Tracking: <strong>{{ slip.trackingCode }}</strong></div>
            }
          </div>
          <div class="slip-body">
            <div><strong>Recipient:</strong> {{ slip.recipientName }} ({{ slip.recipientPhone }})</div>
            <div><strong>Address:</strong> {{ slip.recipientAddress }}</div>
            <div><strong>District:</strong> {{ slip.district || slip.deliveryZone }}</div>
            <div><strong>COD Collectible:</strong> ৳{{ slip.codAmountBdt }}</div>
          </div>
          <table class="order-table">
            <thead>
              <tr>
                <th>Item</th>
                <th>Qty</th>
                <th>Unit BDT</th>
              </tr>
            </thead>
            <tbody>
              @for (item of slip.itemsJson; track $index) {
                <tr>
                  <td>{{ item.name }}</td>
                  <td>{{ item.qty }}</td>
                  <td>৳{{ item.unitPriceBdt }}</td>
                </tr>
              }
            </tbody>
          </table>
          <div class="slip-actions no-print">
            <button type="button" class="studio-btn studio-btn-primary" (click)="triggerPrint()">
              Print Label / Slip
            </button>
            <button type="button" class="studio-btn" (click)="printOrder.set(null)">{{ 'common.cancel' | t }}</button>
          </div>
        </div>
      </div>
    }
  `,
  styles: [
    `
      .page-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px; gap: 12px; }
      .filter-bar { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 10px; margin-bottom: 14px; }
      .status-pills, .search-box, .slip-actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
      .table-wrap { padding: 0; overflow-x: auto; }
      .order-table { width: 100%; border-collapse: collapse; font-size: 13px; }
      .order-table th, .order-table td { padding: 10px 14px; border-bottom: 1px solid var(--border-hairline); text-align: left; }
      .muted { color: var(--ink-muted); }
      .small { font-size: 12px; }
      .slip-sheet { margin-top: 16px; display: flex; flex-direction: column; gap: 12px; border: 2px solid var(--ink-primary); }
      .slip-header { display: flex; justify-content: space-between; border-bottom: 1px dashed var(--border-hairline); padding-bottom: 8px; }
      .slip-body { display: grid; gap: 4px; font-size: 13px; }
      .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0, 0, 0, 0); }
      .row-actions { display: flex; flex-wrap: wrap; gap: 6px; }
      .success-banner { color: #166534; border-color: #bbf7d0; margin-bottom: 12px; }
      .error-banner { color: #b91c1c; margin-bottom: 12px; }
      @media print { .no-print { display: none !important; } }
    `,
  ],
})
export class FcOrdersListComponent implements OnInit {
  private readonly fcApi = inject(FcApiService);
  private readonly authService = inject(AuthService);

  readonly statuses = ['all', 'draft', 'hold_advance', 'booked', 'in_transit', 'delivered', 'returned'];
  readonly statusFilter = signal('all');
  readonly searchText = signal('');
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly bookingId = signal<string | null>(null);
  readonly syncingId = signal<string | null>(null);
  readonly shop = signal<FcShop | null>(null);
  readonly orders = signal<FcOrder[]>([]);
  readonly printOrder = signal<FcOrder | null>(null);
  readonly advanceModalOrder = signal<FcOrder | null>(null);

  isOwner(): boolean {
    const role = this.authService.user()?.role;
    return role === 'owner' || role === 'platform_admin';
  }

  ngOnInit(): void {
    this.fcApi.getMyShop().subscribe({
      next: (overview) => this.shop.set(overview.shop),
      error: () => this.shop.set(null),
    });
    this.loadOrders();
  }

  setStatus(st: string): void {
    this.statusFilter.set(st);
    this.loadOrders();
  }

  loadOrders(): void {
    this.loading.set(true);
    this.error.set(null);
    this.fcApi
      .listOrders({ status: this.statusFilter(), q: this.searchText() })
      .subscribe({
        next: (rows) => {
          this.orders.set(rows);
          this.loading.set(false);
        },
        error: (err: { error?: { error?: { message?: string } } }) => {
          this.loading.set(false);
          this.error.set(err.error?.error?.message ?? 'Failed to load orders');
        },
      });
  }

  openSlip(order: FcOrder): void {
    this.printOrder.set(order);
  }

  bookParcel(order: FcOrder, overrideNote?: string): void {
    if (this.bookingId()) return;
    this.bookingId.set(order.id);
    this.error.set(null);
    this.notice.set(null);
    this.fcApi.bookOrder(order.id, overrideNote).subscribe({
      next: (res) => {
        this.bookingId.set(null);
        this.notice.set(`Booked parcel ${res.order.invoiceCode} (Tracking: ${res.order.trackingCode ?? ''}).`);
        this.loadOrders();
      },
      error: (err: { status?: number; error?: { error?: { code?: string; message?: string } } }) => {
        this.bookingId.set(null);
        if (err.error?.error?.code === 'RISK_GATE_ADVANCE_REQUIRED') {
          this.advanceModalOrder.set(order);
        }
        this.error.set(err.error?.error?.message ?? 'Failed to book parcel with Steadfast');
      },
    });
  }

  handleSaveAdvance(event: {
    orderId: string;
    advancePaidBdt: number;
    advanceTrxId: string;
  }): void {
    this.fcApi
      .updateOrderAdvance(event.orderId, {
        advancePaidBdt: event.advancePaidBdt,
        advanceTrxId: event.advanceTrxId,
        advanceVerified: true,
      })
      .subscribe({
        next: () => {
          this.advanceModalOrder.set(null);
          this.notice.set('Advance TrxID verified. Order unlocked for Steadfast booking.');
          this.loadOrders();
        },
        error: (err: { error?: { error?: { message?: string } } }) => {
          this.error.set(err.error?.error?.message ?? 'Failed to record advance');
        },
      });
  }

  handleBookOverride(event: { orderId: string; note: string }): void {
    const target = this.orders().find((o) => o.id === event.orderId);
    this.advanceModalOrder.set(null);
    if (target) {
      this.bookParcel(target, event.note);
    }
  }

  syncStatus(order: FcOrder): void {
    if (this.syncingId()) return;
    this.syncingId.set(order.id);
    this.error.set(null);
    this.notice.set(null);
    this.fcApi.syncOrderStatus(order.id).subscribe({
      next: (updated) => {
        this.syncingId.set(null);
        this.orders.update((list) => list.map((o) => (o.id === updated.id ? updated : o)));
        this.notice.set(`Synced ${updated.invoiceCode}: ${updated.status}`);
      },
      error: (err: { error?: { error?: { message?: string } } }) => {
        this.syncingId.set(null);
        this.error.set(err.error?.error?.message ?? 'Failed to sync order status');
      },
    });
  }

  triggerPrint(): void {
    if (typeof window !== 'undefined') {
      window.print();
    }
  }
}

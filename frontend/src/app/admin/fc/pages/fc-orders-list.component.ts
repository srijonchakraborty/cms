import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { FcOrder, FcShop } from '../fc.models';
import { FcApiService } from '../services/fc-api.service';

@Component({
  selector: 'app-fc-orders-list',
  standalone: true,
  imports: [FormsModule, RouterLink, TranslatePipe],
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
          <button type="button" class="studio-btn" (click)="loadOrders()">Search</button>
        </div>
      </div>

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
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              @for (order of orders(); track order.id) {
                <tr>
                  <td><strong>{{ order.invoiceCode }}</strong></td>
                  <td>
                    <div>{{ order.recipientName }}</div>
                    <div class="small muted">{{ order.recipientPhone }}</div>
                  </td>
                  <td>{{ order.district || order.deliveryZone }}</td>
                  <td>৳{{ order.codAmountBdt }}</td>
                  <td><span class="badge">{{ order.status }}</span></td>
                  <td>
                    <button type="button" class="studio-btn" (click)="openSlip(order)">
                      {{ 'fc.printSlip' | t }}
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </div>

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
            <button type="button" class="studio-btn" (click)="printOrder.set(null)">Close</button>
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
      .error-banner { color: #b91c1c; }
      @media print { .no-print { display: none !important; } }
    `,
  ],
})
export class FcOrdersListComponent implements OnInit {
  private readonly fcApi = inject(FcApiService);

  readonly statuses = ['all', 'draft', 'hold_advance', 'booked', 'in_transit', 'delivered', 'returned'];
  readonly statusFilter = signal('all');
  readonly searchText = signal('');
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly shop = signal<FcShop | null>(null);
  readonly orders = signal<FcOrder[]>([]);
  readonly printOrder = signal<FcOrder | null>(null);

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

  triggerPrint(): void {
    if (typeof window !== 'undefined') {
      window.print();
    }
  }
}

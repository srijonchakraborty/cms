import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { SiteCategory } from '../../../core/models/cms.models';
import { CmsApiService } from '../../../core/services/cms-api.service';
import { DuplicateAlertComponent } from '../components/duplicate-alert.component';
import { RiskBadgeComponent } from '../components/risk-badge.component';
import type { FcDuplicateWarning, FcRiskEvaluation, FcShop, FcWebsiteOrder } from '../fc.models';
import { FcApiService } from '../services/fc-api.service';

@Component({
  selector: 'app-fc-quick-order',
  standalone: true,
  imports: [
    FormsModule,
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
    DuplicateAlertComponent,
    RiskBadgeComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-head">
      <div>
        <h1>{{ 'fc.quickOrderTitle' | t }}</h1>
        <p class="muted">{{ 'fc.quickOrderSubtitle' | t }}</p>
      </div>
      <a class="studio-btn" routerLink="/admin/fc/orders">{{ 'fc.nav.orders' | t }}</a>
    </div>

    <app-fc-duplicate-alert
      [warning]="duplicateWarning()"
      [windowHours]="shop()?.dupWindowHours ?? 48"
    />
    @if (savedInvoice()) {
      <div class="studio-card success-banner">
        Order <strong>{{ savedInvoice() }}</strong> created!
        <a routerLink="/admin/fc/orders">View in Orders List →</a>
      </div>
    }
    @if (error()) {
      <div class="studio-card error-banner">{{ error() }}</div>
    }

    <div class="split-grid">
      <div class="studio-card stack">
        <div class="tab-bar">
          <button
            type="button"
            class="studio-btn"
            [class.studio-btn-primary]="sourceTab() === 'chat'"
            (click)="sourceTab.set('chat')"
          >
            {{ 'fc.pasteChatTab' | t }}
          </button>
          <button
            type="button"
            class="studio-btn"
            [class.studio-btn-primary]="sourceTab() === 'website'"
            (click)="sourceTab.set('website')"
          >
            {{ 'fc.websiteOrdersTab' | t }} ({{ websiteOrders().length }})
          </button>
        </div>

        @if (sourceTab() === 'chat') {
          <label for="fc-raw-chat">{{ 'fc.pasteChatLabel' | t }}</label>
          <textarea
            id="fc-raw-chat"
            class="studio-input"
            rows="6"
            [ngModel]="rawChatText()"
            (ngModelChange)="rawChatText.set($event)"
            placeholder="Name, 017XXXXXXXX, Full Address, Product & Price"
          ></textarea>
          <div class="small muted">{{ 'fc.quickHelpTip' | t }}</div>
          <div class="tab-bar">
            <button
              type="button"
              class="studio-btn studio-btn-primary"
              [disabled]="parsing() || rawChatText().trim().length < 3"
              (click)="parseChat()"
            >
              {{ parsing() ? 'Parsing...' : ('fc.parseBtn' | t) }}
            </button>
            <button type="button" class="studio-btn" (click)="insertSampleChat()">
              {{ 'fc.sampleChatBtn' | t }}
            </button>
          </div>
        } @else {
          @if (websiteOrders().length === 0) {
            <p class="muted">{{ 'fc.noWebsiteOrders' | t }}</p>
          } @else {
            <div class="sub-list">
              @for (sub of websiteOrders(); track sub.id) {
                <div class="sub-item">
                  <div class="sub-meta">
                    <strong>{{ readSubField(sub.data, 'name') || 'Website Inquiry' }}</strong>
                    <span>{{ readSubField(sub.data, 'phone') }}</span>
                  </div>
                  <div class="small muted">{{ readSubField(sub.data, 'message') }}</div>
                  <button
                    type="button"
                    class="studio-btn"
                    (click)="importWebsiteOrder(sub)"
                  >
                    {{ sub.alreadyImportedOrderId ? 'Already Imported (Re-fill)' : 'Fill Quick Order' }}
                  </button>
                </div>
              }
            </div>
          }
        }

        @if (categories().length > 0) {
          <div class="catalog-box">
            <div class="small"><strong>{{ 'fc.catalogQuickPick' | t }}</strong></div>
            <div class="chip-row">
              @for (cat of categories(); track cat.id) {
                <button
                  type="button"
                  class="studio-btn"
                  (click)="applyCatalogCategory(cat.name)"
                >
                  + {{ cat.name }}
                </button>
              }
            </div>
          </div>
        }
      </div>

      <form class="studio-card stack" [formGroup]="orderForm" (ngSubmit)="saveOrder()">
        <h2>{{ 'fc.orderPreviewHeading' | t }}</h2>
        <div class="row-2">
          <div class="field">
            <label for="qo-name">{{ 'fc.custName' | t }}</label>
            <input id="qo-name" class="studio-input" formControlName="recipientName" type="text" />
          </div>
          <div class="field">
            <label for="qo-phone">{{ 'fc.phoneLabel' | t }}</label>
            <div style="display: flex; gap: 6px;">
              <input id="qo-phone" class="studio-input" formControlName="recipientPhone" type="text" />
              <button
                type="button"
                class="studio-btn"
                [disabled]="checkingRisk() || !orderForm.getRawValue().recipientPhone.trim()"
                (click)="checkPhoneRisk()"
              >
                {{ checkingRisk() ? '...' : 'Risk' }}
              </button>
            </div>
            @if (riskPreview(); as risk) {
              <div class="small" style="display: flex; align-items: center; gap: 6px; margin-top: 4px;">
                <app-fc-risk-badge [level]="risk.riskLevel" [score]="risk.score" />
                <span class="muted">{{ risk.message }}</span>
              </div>
            }
          </div>
        </div>

        <div class="row-2">
          <div class="field">
            <label for="qo-zone">{{ 'fc.zoneLabel' | t }}</label>
            <select
              id="qo-zone"
              class="studio-select"
              formControlName="deliveryZone"
              (change)="onZoneChanged()"
            >
              <option value="dhaka">Inside Dhaka (৳{{ shop()?.dhakaFeeBdt ?? 70 }})</option>
              <option value="outside">Outside Dhaka (৳{{ shop()?.outsideFeeBdt ?? 130 }})</option>
            </select>
          </div>
          <div class="field">
            <label for="qo-district">{{ 'fc.districtLabel' | t }}</label>
            <input id="qo-district" class="studio-input" formControlName="district" type="text" />
          </div>
        </div>

        <div class="field">
          <label for="qo-address">{{ 'fc.addressLabel' | t }}</label>
          <input id="qo-address" class="studio-input" formControlName="recipientAddress" type="text" />
        </div>

        <div class="row-3">
          <div class="field">
            <label for="qo-item">{{ 'fc.itemLabel' | t }}</label>
            <input id="qo-item" class="studio-input" formControlName="itemName" type="text" />
          </div>
          <div class="field">
            <label for="qo-qty">{{ 'fc.qtyLabel' | t }}</label>
            <input id="qo-qty" class="studio-input" formControlName="qty" type="number" />
          </div>
          <div class="field">
            <label for="qo-price">{{ 'fc.unitPriceLabel' | t }}</label>
            <input id="qo-price" class="studio-input" formControlName="unitPriceBdt" type="number" />
          </div>
        </div>

        <div class="row-2">
          <div class="field">
            <label for="qo-delivery">{{ 'fc.deliveryFeeLabel' | t }}</label>
            <input
              id="qo-delivery"
              class="studio-input"
              formControlName="deliveryChargeBdt"
              type="number"
            />
          </div>
          <div class="field">
            <label for="qo-advance">{{ 'fc.advancePaidLabel' | t }}</label>
            <input
              id="qo-advance"
              class="studio-input"
              formControlName="advancePaidBdt"
              type="number"
            />
          </div>
        </div>

        <div class="cod-summary">
          <span>{{ 'fc.codTotalLabel' | t }}:</span>
          <strong>৳{{ liveCodTotal() }}</strong>
        </div>

        <button
          class="studio-btn studio-btn-primary"
          type="submit"
          [disabled]="saving() || orderForm.invalid"
        >
          {{ saving() ? ('fc.saving' | t) : ('fc.saveOrderBtn' | t) }}
        </button>
      </form>
    </div>
  `,
  styles: [
    `
      .page-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 16px; }
      .split-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 16px; }
      .stack { display: flex; flex-direction: column; gap: 12px; }
      .tab-bar, .chip-row { display: flex; flex-wrap: wrap; gap: 8px; }
      .row-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 10px; }
      .row-3 { display: grid; grid-template-columns: 2fr 1fr 1fr; gap: 10px; }
      .field { display: flex; flex-direction: column; gap: 4px; }
      .muted { color: var(--ink-muted); }
      .small { font-size: 12px; }
      .sub-list { display: flex; flex-direction: column; gap: 10px; max-height: 280px; overflow-y: auto; }
      .sub-item { border: 1px solid var(--border-hairline); padding: 10px; border-radius: var(--radius-md); display: flex; flex-direction: column; gap: 6px; }
      .sub-meta { display: flex; justify-content: space-between; font-size: 13px; }
      .cod-summary { display: flex; justify-content: space-between; padding: 10px 12px; background: var(--bg-subtle); border-radius: var(--radius-md); font-size: 16px; }
      .warn-banner { background: #fef3c7; color: #92400e; margin-bottom: 12px; }
      .success-banner { color: #166534; border-color: #bbf7d0; margin-bottom: 12px; }
      .error-banner { color: #b91c1c; border-color: #fecaca; margin-bottom: 12px; }
    `,
  ],
})
export class FcQuickOrderComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly fcApi = inject(FcApiService);
  private readonly cmsApi = inject(CmsApiService);
  private readonly route = inject(ActivatedRoute);

  readonly shop = signal<FcShop | null>(null);
  readonly sourceTab = signal<'chat' | 'website'>('chat');
  readonly rawChatText = signal('');
  readonly websiteOrders = signal<FcWebsiteOrder[]>([]);
  readonly categories = signal<SiteCategory[]>([]);
  readonly sourceSubmissionId = signal<string | null>(null);

  readonly parsing = signal(false);
  readonly checkingRisk = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly savedInvoice = signal<string | null>(null);
  readonly duplicateWarning = signal<FcDuplicateWarning | null>(null);
  readonly riskPreview = signal<FcRiskEvaluation | null>(null);

  readonly orderForm = this.fb.nonNullable.group({
    recipientName: ['', [Validators.required, Validators.minLength(2)]],
    recipientPhone: ['', [Validators.required, Validators.minLength(10)]],
    deliveryZone: ['dhaka' as 'dhaka' | 'outside'],
    district: ['Dhaka'],
    recipientAddress: ['', [Validators.required, Validators.minLength(4)]],
    itemName: ['Order Item', [Validators.required]],
    qty: [1, [Validators.required, Validators.min(1)]],
    unitPriceBdt: [0, [Validators.required, Validators.min(0)]],
    deliveryChargeBdt: [70, [Validators.required, Validators.min(0)]],
    advancePaidBdt: [0, [Validators.required, Validators.min(0)]],
  });

  private readonly formValue = toSignal(this.orderForm.valueChanges, {
    initialValue: this.orderForm.getRawValue(),
  });

  readonly liveCodTotal = computed(() => {
    const val = this.formValue();
    return Math.max(
      0,
      Number(val.qty ?? 1) * Number(val.unitPriceBdt ?? 0) +
        Number(val.deliveryChargeBdt ?? 0) -
        Number(val.advancePaidBdt ?? 0),
    );
  });

  ngOnInit(): void {
    this.fcApi.getMyShop().subscribe({
      next: (overview) => {
        this.shop.set(overview.shop);
        this.orderForm.patchValue({ deliveryChargeBdt: overview.shop.dhakaFeeBdt });
        if (overview.shop.siteId) {
          this.cmsApi.listCategories(overview.shop.siteId).subscribe({
            next: (cats) => this.categories.set(cats),
            error: () => this.categories.set([]),
          });
        }
        this.loadWebsiteOrders();
      },
      error: () => this.error.set('F-Commerce shop setup required first.'),
    });
  }

  private loadWebsiteOrders(): void {
    const targetSubId = this.route.snapshot.queryParamMap.get('submissionId');
    this.fcApi.listWebsiteOrders().subscribe({
      next: (items) => {
        this.websiteOrders.set(items);
        if (targetSubId) {
          const match = items.find((i) => i.id === targetSubId);
          if (match) {
            this.sourceTab.set('website');
            this.importWebsiteOrder(match);
          }
        }
      },
      error: () => this.websiteOrders.set([]),
    });
  }

  readSubField(data: Record<string, unknown>, key: string): string {
    const match = Object.entries(data).find(([k]) => k === key)?.[1];
    return typeof match === 'string' ? match : '';
  }

  insertSampleChat(): void {
    this.rawChatText.set(
      'Nusrat Jahan\n01711223344\nHouse 12, Road 4, Dhanmondi, Dhaka\nChocolate Truffle Cake 1lb - 1200 taka, Advance 200',
    );
  }

  parseChat(): void {
    if (this.parsing() || !this.rawChatText().trim()) {
      return;
    }
    this.parsing.set(true);
    this.error.set(null);
    this.fcApi.parseOrderText(this.rawChatText()).subscribe({
      next: (res) => {
        this.parsing.set(false);
        this.orderForm.patchValue({
          recipientName: res.recipientName,
          recipientPhone: res.recipientPhone,
          deliveryZone: res.deliveryZone,
          district: res.district ?? '',
          recipientAddress: res.recipientAddress,
          itemName: res.items[0]?.name ?? 'Order Item',
          qty: res.items[0]?.qty ?? 1,
          unitPriceBdt: res.items[0]?.unitPriceBdt ?? res.subtotalBdt,
          deliveryChargeBdt: res.deliveryChargeBdt,
          advancePaidBdt: res.advancePaidBdt,
        });
      },
      error: (err: { error?: { error?: { message?: string } } }) => {
        this.parsing.set(false);
        this.error.set(err.error?.error?.message ?? 'Could not parse chat message');
      },
    });
  }

  importWebsiteOrder(sub: FcWebsiteOrder): void {
    this.sourceSubmissionId.set(sub.id);
    const name = this.readSubField(sub.data, 'name');
    const phone = this.readSubField(sub.data, 'phone');
    const message = this.readSubField(sub.data, 'message');
    const refUrl = this.readSubField(sub.data, 'referenceUrl');
    const combined = [name, phone, message, refUrl ? `Ref: ${refUrl}` : ''].filter(Boolean).join('\n');
    this.rawChatText.set(combined);
    this.orderForm.patchValue({
      recipientName: name,
      recipientPhone: phone,
      recipientAddress: message,
      itemName: message.slice(0, 80) || 'Website Order',
    });
    if (combined.length >= 3) {
      this.parseChat();
    }
  }

  applyCatalogCategory(catName: string): void {
    this.orderForm.patchValue({ itemName: catName });
  }

  checkPhoneRisk(): void {
    const phone = this.orderForm.getRawValue().recipientPhone.trim();
    if (!phone || this.checkingRisk()) {
      return;
    }
    this.checkingRisk.set(true);
    this.fcApi.evaluateRisk(phone).subscribe({
      next: (res) => {
        this.riskPreview.set(res);
        this.checkingRisk.set(false);
      },
      error: () => {
        this.checkingRisk.set(false);
      },
    });
  }

  onZoneChanged(): void {
    const s = this.shop();
    if (!s) return;
    const zone = this.orderForm.getRawValue().deliveryZone;
    this.orderForm.patchValue({
      deliveryChargeBdt: zone === 'dhaka' ? s.dhakaFeeBdt : s.outsideFeeBdt,
      district: zone === 'dhaka' ? 'Dhaka' : '',
    });
  }

  saveOrder(): void {
    if (this.orderForm.invalid || this.saving()) {
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    this.savedInvoice.set(null);
    this.duplicateWarning.set(null);

    const val = this.orderForm.getRawValue();
    this.fcApi
      .createOrder({
        recipientName: val.recipientName.trim(),
        recipientPhone: val.recipientPhone.trim(),
        district: val.district.trim() || null,
        recipientAddress: val.recipientAddress.trim(),
        deliveryZone: val.deliveryZone,
        items: [
          {
            name: val.itemName.trim(),
            qty: Number(val.qty),
            unitPriceBdt: Number(val.unitPriceBdt),
          },
        ],
        deliveryChargeBdt: Number(val.deliveryChargeBdt),
        advancePaidBdt: Number(val.advancePaidBdt),
        rawMessage: this.rawChatText().trim() || null,
        sourceSubmissionId: this.sourceSubmissionId(),
      })
      .subscribe({
        next: (res) => {
          this.saving.set(false);
          this.savedInvoice.set(res.order.invoiceCode);
          this.duplicateWarning.set(res.duplicateWarning);
          this.sourceSubmissionId.set(null);
        },
        error: (err: { error?: { error?: { message?: string } } }) => {
          this.saving.set(false);
          this.error.set(err.error?.error?.message ?? 'Failed to save order');
        },
      });
  }
}

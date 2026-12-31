import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/translate.pipe';

@Component({
  selector: 'app-cod-calculator',
  standalone: true,
  imports: [FormsModule, RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="calc-shell">
      <header class="calc-head">
        <div>
          <h1>{{ 'fc.calcTitle' | t }}</h1>
          <p class="muted">{{ 'fc.calcSubtitle' | t }}</p>
        </div>
        <div class="lang-switcher">
          @for (loc of i18n.availableLocales(); track loc.code) {
            <button
              type="button"
              class="studio-btn"
              [class.studio-btn-primary]="i18n.locale() === loc.code"
              (click)="i18n.setLocale(loc.code)"
            >
              {{ loc.nativeName }}
            </button>
          }
          <a class="studio-btn" routerLink="/fc/track">{{ 'fc.nav.trackParcel' | t }}</a>
        </div>
      </header>

      <div class="calc-grid">
        <section class="studio-card stack">
          <div class="field">
            <label for="calc-orders">{{ 'fc.calcMonthlyOrders' | t }}</label>
            <input
              id="calc-orders"
              class="studio-input"
              type="number"
              [ngModel]="monthlyOrders()"
              (ngModelChange)="monthlyOrders.set(+$event || 0)"
            />
          </div>
          <div class="field">
            <label for="calc-aov">{{ 'fc.calcAvgOrderValue' | t }} (BDT)</label>
            <input
              id="calc-aov"
              class="studio-input"
              type="number"
              [ngModel]="avgOrderValueBdt()"
              (ngModelChange)="avgOrderValueBdt.set(+$event || 0)"
            />
          </div>
          <div class="field">
            <label for="calc-cogs">{{ 'fc.calcAvgCogs' | t }} (BDT)</label>
            <input
              id="calc-cogs"
              class="studio-input"
              type="number"
              [ngModel]="avgCogsBdt()"
              (ngModelChange)="avgCogsBdt.set(+$event || 0)"
            />
          </div>
          <div class="field">
            <label for="calc-return-rate">{{ 'fc.calcReturnRate' | t }} (%)</label>
            <input
              id="calc-return-rate"
              class="studio-input"
              type="number"
              [ngModel]="returnRatePct()"
              (ngModelChange)="returnRatePct.set(+$event || 0)"
            />
          </div>
          <div class="field">
            <label for="calc-fee">{{ 'fc.calcCourierFee' | t }} (BDT)</label>
            <input
              id="calc-fee"
              class="studio-input"
              type="number"
              [ngModel]="avgCourierFeeBdt()"
              (ngModelChange)="avgCourierFeeBdt.set(+$event || 0)"
            />
          </div>
        </section>

        <section class="studio-card stack results">
          <div class="res-card">
            <div class="res-label">{{ 'fc.calcReturnedParcels' | t }}</div>
            <div class="res-val">{{ stats().returnedParcels }}</div>
          </div>
          <div class="res-card">
            <div class="res-label">{{ 'fc.calcReturnCourierLoss' | t }}</div>
            <div class="res-val warn">৳{{ stats().wastedCourierLossBdt }}</div>
          </div>
          <div class="res-card">
            <div class="res-label">{{ 'fc.calcMonthlyNetProfit' | t }}</div>
            <div class="res-val ok">৳{{ stats().netProfitBdt }}</div>
          </div>
          <div class="res-card">
            <div class="res-label">{{ 'fc.calcRecoverableSavings' | t }}</div>
            <div class="res-val ok">+৳{{ stats().recoverableSavingsBdt }} / mo</div>
          </div>
          <a class="studio-btn studio-btn-primary" routerLink="/login">
            {{ 'fc.calcCtaLogin' | t }}
          </a>
        </section>
      </div>
    </main>
  `,
  styles: [
    `
      .calc-shell { max-width: 920px; margin: 32px auto; padding: 0 16px; }
      .calc-head { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; margin-bottom: 18px; }
      .lang-switcher { display: flex; gap: 8px; flex-wrap: wrap; }
      .calc-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 16px; }
      .stack { display: flex; flex-direction: column; gap: 12px; }
      .field { display: flex; flex-direction: column; gap: 4px; }
      .res-card { padding: 12px; background: var(--bg-subtle); border-radius: var(--radius-md); }
      .res-label { font-size: 11px; text-transform: uppercase; color: var(--ink-muted); font-weight: 600; }
      .res-val { font-size: 22px; font-weight: 700; margin-top: 4px; }
      .res-val.warn { color: #b91c1c; }
      .res-val.ok { color: #166534; }
      .muted { color: var(--ink-muted); }
    `,
  ],
})
export class CodCalculatorComponent {
  readonly i18n = inject(I18nService);

  readonly monthlyOrders = signal(300);
  readonly avgOrderValueBdt = signal(1200);
  readonly avgCogsBdt = signal(650);
  readonly returnRatePct = signal(18);
  readonly avgCourierFeeBdt = signal(110);

  readonly stats = computed(() => {
    const orders = Math.max(0, this.monthlyOrders());
    const aov = Math.max(0, this.avgOrderValueBdt());
    const cogs = Math.max(0, this.avgCogsBdt());
    const rate = Math.min(100, Math.max(0, this.returnRatePct())) / 100;
    const fee = Math.max(0, this.avgCourierFeeBdt());

    const returnedParcels = Math.round(orders * rate);
    const deliveredParcels = Math.max(0, orders - returnedParcels);
    const wastedCourierLossBdt = Math.round(returnedParcels * fee * 1.5);
    const deliveredProfit = deliveredParcels * (aov - cogs - fee);
    const netProfitBdt = Math.round(deliveredProfit - wastedCourierLossBdt);
    const recoverableSavingsBdt = Math.round(wastedCourierLossBdt * 0.4 + returnedParcels * 0.4 * (aov - cogs));

    return {
      returnedParcels,
      wastedCourierLossBdt,
      netProfitBdt,
      recoverableSavingsBdt,
    };
  });
}

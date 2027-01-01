import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { AuthService } from '../../../core/services/auth.service';
import type { FcShopOverview } from '../fc.models';
import { FcApiService } from '../services/fc-api.service';

@Component({
  selector: 'app-fc-hub',
  standalone: true,
  imports: [RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-head">
      <div>
        <h1>{{ 'fc.title' | t }}</h1>
        <p class="muted">{{ 'fc.subtitle' | t }}</p>
      </div>
    </div>

    @if (loading()) {
      <div class="studio-card">{{ 'fc.loading' | t }}</div>
    } @else if (notConfigured()) {
      <div class="studio-card empty-card">
        <h2>{{ 'fc.notSetupTitle' | t }}</h2>
        <p class="muted">{{ 'fc.notSetupBody' | t }}</p>
        @if (isOwner()) {
          <a class="studio-btn studio-btn-primary" routerLink="/admin/fc/onboarding">
            {{ 'fc.startSetup' | t }}
          </a>
        }
      </div>
    } @else if (error()) {
      <div class="studio-card error-banner">{{ error() }}</div>
    } @else if (overview(); as data) {
      <div class="kpi-grid">
        <div class="studio-card">
          <div class="kpi-label">{{ 'fc.shopName' | t }}</div>
          <div class="kpi-value">{{ data.shop.name }}</div>
          <div class="muted small">Plan: {{ data.shop.plan }} · Role: {{ data.role }}</div>
        </div>
        <div class="studio-card">
          <div class="kpi-label">{{ 'fc.courierStatus' | t }}</div>
          <div class="kpi-value">
            @if (data.courier.isConfigured && data.courier.isValid) {
              Steadfast Connected
            } @else if (data.courier.isConfigured) {
              Auth Locked (Check Keys)
            } @else {
              Not Connected
            }
          </div>
          <div class="muted small">
            Inside Dhaka: ৳{{ data.shop.dhakaFeeBdt }} · Outside: ৳{{ data.shop.outsideFeeBdt }}
          </div>
        </div>
      </div>

      <div class="studio-card quick-nav-card">
        <div class="kpi-label">{{ 'fc.quickNavTitle' | t }}</div>
        <div class="action-row">
          <a class="studio-btn studio-btn-primary" routerLink="/admin/fc/inbox">
            {{ 'fc.nav.inbox' | t }}
          </a>
          <a class="studio-btn studio-btn-primary" routerLink="/admin/fc/quick-order">
            + {{ 'fc.nav.quickOrder' | t }}
          </a>
          <a class="studio-btn" routerLink="/admin/fc/orders">{{ 'fc.nav.orders' | t }}</a>
          @if (isOwner()) {
            <a class="studio-btn" routerLink="/admin/fc/channels">{{ 'fc.nav.channels' | t }}</a>
            <a class="studio-btn" routerLink="/admin/fc/finance">{{ 'fc.nav.finance' | t }}</a>
            <a class="studio-btn" routerLink="/admin/fc/team-stats">{{ 'fc.nav.teamStats' | t }}</a>
            <a class="studio-btn" routerLink="/admin/fc/billing">{{ 'fc.nav.billing' | t }}</a>
            <a class="studio-btn" routerLink="/admin/fc/settings">{{ 'fc.nav.settings' | t }}</a>
          }
          <a class="studio-btn" routerLink="/fc/calculator">{{ 'fc.calcTitle' | t }}</a>
          <a class="studio-btn" routerLink="/fc/track">{{ 'fc.trackTitle' | t }}</a>
        </div>
      </div>
    }

    @if (!loading() && !error()) {
      <section class="studio-card guide-card" aria-labelledby="fc-guide-title">
        <div class="guide-head">
          <div>
            <h2 id="fc-guide-title">{{ 'fc.guideTitle' | t }}</h2>
            <p class="muted small">{{ 'fc.guideSubtitle' | t }}</p>
          </div>
          <span class="progress-pill">{{ completedCount() }}/4</span>
        </div>

        <ol class="step-list">
          <li class="step-item" [class.done]="step1Done()">
            <div>
              <strong>{{ 'fc.step1Title' | t }}</strong>
              <p class="muted small">{{ 'fc.step1Desc' | t }}</p>
            </div>
            <div class="step-right">
              <span class="badge">{{ (step1Done() ? 'fc.stepDone' : 'fc.stepPending') | t }}</span>
              @if (isOwner() && !step1Done()) {
                <a class="studio-btn" routerLink="/admin/fc/onboarding">{{ 'fc.stepActionSetup' | t }}</a>
              }
            </div>
          </li>

          <li class="step-item" [class.done]="step2Done()">
            <div>
              <strong>{{ 'fc.step2Title' | t }}</strong>
              <p class="muted small">{{ 'fc.step2Desc' | t }}</p>
            </div>
            <div class="step-right">
              <span class="badge">{{ (step2Done() ? 'fc.stepDone' : 'fc.stepPending') | t }}</span>
              @if (isOwner() && step1Done()) {
                <a class="studio-btn" routerLink="/admin/fc/settings">{{ 'fc.stepActionSettings' | t }}</a>
              }
            </div>
          </li>

          <li class="step-item" [class.done]="step3Done()">
            <div>
              <strong>{{ 'fc.step3Title' | t }}</strong>
              <p class="muted small">{{ 'fc.step3Desc' | t }}</p>
            </div>
            <div class="step-right">
              <span class="badge">{{ (step3Done() ? 'fc.stepDone' : 'fc.stepPending') | t }}</span>
              @if (isOwner() && step1Done()) {
                <a class="studio-btn" routerLink="/admin/fc/settings">{{ 'fc.stepActionSettings' | t }}</a>
              }
            </div>
          </li>

          <li class="step-item" [class.done]="step4Done()">
            <div>
              <strong>{{ 'fc.step4Title' | t }}</strong>
              <p class="muted small">{{ 'fc.step4Desc' | t }}</p>
            </div>
            <div class="step-right">
              <span class="badge">{{ (step4Done() ? 'fc.stepDone' : 'fc.stepPending') | t }}</span>
              @if (step1Done()) {
                <a class="studio-btn" routerLink="/admin/fc/inbox">{{ 'fc.stepInboxAction' | t }}</a>
                <a class="studio-btn" routerLink="/admin/fc/quick-order">{{ 'fc.stepActionOrders' | t }}</a>
              }
            </div>
          </li>

          <li class="step-item" [class.done]="channelsDone()">
            <div>
              <strong>{{ 'fc.stepChannelsTitle' | t }}</strong>
              <p class="muted small">{{ 'fc.stepChannelsDesc' | t }}</p>
            </div>
            <div class="step-right">
              <span class="badge">{{ (channelsDone() ? 'fc.stepDone' : 'fc.stepPending') | t }}</span>
              @if (isOwner() && step1Done()) {
                <a class="studio-btn" routerLink="/admin/fc/channels">{{ 'fc.stepChannelsAction' | t }}</a>
              }
            </div>
          </li>
        </ol>
      </section>

      <section class="studio-card guide-card" style="margin-top: 16px;" aria-labelledby="fc-where-title">
        <div>
          <h2 id="fc-where-title">{{ 'fc.whereTitle' | t }}</h2>
          <p class="muted small">{{ 'fc.whereSubtitle' | t }}</p>
        </div>
        <div class="where-table-wrap">
          <table class="where-table">
            <thead>
              <tr>
                <th>{{ 'fc.whereColTask' | t }}</th>
                <th>{{ 'fc.whereColMenu' | t }}</th>
                <th>{{ 'fc.whereColHow' | t }}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>{{ 'fc.whereRow1Task' | t }}</strong></td>
                <td><a routerLink="/admin/workspaces">{{ 'nav.workspaces' | t }}</a></td>
                <td class="muted">{{ 'fc.whereRow1How' | t }}</td>
              </tr>
              <tr>
                <td><strong>{{ 'fc.whereRow2Task' | t }}</strong></td>
                <td><a routerLink="/admin/fc/onboarding">{{ 'fc.nav.onboarding' | t }}</a></td>
                <td class="muted">{{ 'fc.whereRow2How' | t }}</td>
              </tr>
              <tr>
                <td><strong>{{ 'fc.whereRow3Task' | t }}</strong></td>
                <td><a routerLink="/admin/fc/channels">{{ 'fc.nav.channels' | t }}</a></td>
                <td class="muted">{{ 'fc.whereRow3How' | t }}</td>
              </tr>
              <tr>
                <td><strong>{{ 'fc.whereRow4Task' | t }}</strong></td>
                <td><a routerLink="/admin/fc/settings">{{ 'fc.nav.settings' | t }}</a></td>
                <td class="muted">{{ 'fc.whereRow4How' | t }}</td>
              </tr>
              <tr>
                <td><strong>{{ 'fc.whereRow5Task' | t }}</strong></td>
                <td><a routerLink="/admin/fc/inbox">{{ 'fc.nav.inbox' | t }}</a></td>
                <td class="muted">{{ 'fc.whereRow5How' | t }}</td>
              </tr>
              <tr>
                <td><strong>{{ 'fc.whereRow6Task' | t }}</strong></td>
                <td><a routerLink="/admin/fc/quick-order">{{ 'fc.nav.quickOrder' | t }}</a></td>
                <td class="muted">{{ 'fc.whereRow6How' | t }}</td>
              </tr>
              <tr>
                <td><strong>{{ 'fc.whereRow7Task' | t }}</strong></td>
                <td><a routerLink="/admin/fc/orders">{{ 'fc.nav.orders' | t }}</a></td>
                <td class="muted">{{ 'fc.whereRow7How' | t }}</td>
              </tr>
              <tr>
                <td><strong>{{ 'fc.whereRow8Task' | t }}</strong></td>
                <td><a routerLink="/admin/fc/finance">{{ 'fc.nav.finance' | t }}</a></td>
                <td class="muted">{{ 'fc.whereRow8How' | t }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    }
  `,
  styles: [
    `
      .page-head {
        margin-bottom: 18px;
      }
      .muted {
        color: var(--ink-muted);
      }
      .small {
        font-size: 12px;
        margin-top: 6px;
      }
      .empty-card {
        display: flex;
        flex-direction: column;
        gap: 12px;
        align-items: flex-start;
        margin-bottom: 16px;
      }
      .kpi-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
        gap: 14px;
        margin-bottom: 16px;
      }
      .kpi-label {
        font-size: 11px;
        font-weight: 600;
        text-transform: uppercase;
        color: var(--ink-muted);
      }
      .kpi-value {
        font-size: 20px;
        font-weight: 700;
        margin-top: 6px;
      }
      .quick-nav-card {
        margin-bottom: 16px;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .action-row {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
      }
      .guide-card {
        display: flex;
        flex-direction: column;
        gap: 14px;
      }
      .guide-head {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 12px;
      }
      .progress-pill {
        padding: 4px 10px;
        border-radius: 999px;
        border: 1px solid var(--border-hairline);
        font-size: 12px;
        font-weight: 700;
      }
      .step-list {
        list-style: none;
        padding: 0;
        margin: 0;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .step-item {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
        padding: 12px;
        border: 1px solid var(--border-hairline);
        border-radius: var(--radius-md);
      }
      .step-item.done {
        border-color: #bbf7d0;
      }
      .step-right {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-shrink: 0;
      }
      .badge {
        font-size: 11px;
        padding: 2px 8px;
        border-radius: 999px;
        border: 1px solid var(--border-hairline);
      }
      .error-banner {
        color: #b91c1c;
        border-color: #fecaca;
      }
      .where-table-wrap {
        overflow-x: auto;
      }
      .where-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 13px;
      }
      .where-table th,
      .where-table td {
        text-align: left;
        padding: 9px 10px;
        border-bottom: 1px solid var(--border-hairline);
        vertical-align: top;
      }
    `,
  ],
})
export class FcHubComponent implements OnInit {
  private readonly fcApi = inject(FcApiService);
  private readonly authService = inject(AuthService);

  readonly loading = signal(true);
  readonly notConfigured = signal(false);
  readonly error = signal<string | null>(null);
  readonly overview = signal<FcShopOverview | null>(null);
  readonly ordersCount = signal(0);
  readonly channelsCount = signal(0);

  readonly step1Done = computed(() => this.overview() !== null);
  readonly step2Done = computed(() => {
    const c = this.overview()?.courier;
    return Boolean(c?.isConfigured && c.isValid);
  });
  readonly step3Done = computed(() => Boolean(this.overview()?.courier.hasWebhookToken));
  readonly step4Done = computed(() => this.ordersCount() > 0);
  readonly channelsDone = computed(() => this.channelsCount() > 0);
  readonly completedCount = computed(
    () =>
      (this.step1Done() ? 1 : 0) +
      (this.step2Done() ? 1 : 0) +
      (this.step3Done() ? 1 : 0) +
      (this.step4Done() ? 1 : 0),
  );

  isOwner(): boolean {
    const role = this.authService.user()?.role;
    return role === 'owner' || role === 'platform_admin';
  }

  ngOnInit(): void {
    this.fcApi.getMyShop().subscribe({
      next: (data) => {
        this.overview.set(data);
        this.loading.set(false);
        if (typeof this.fcApi.listOrders === 'function') {
          this.fcApi
            .listOrders()
            .pipe(catchError(() => of([])))
            .subscribe((orders) => this.ordersCount.set(orders.length));
        }
        if (typeof this.fcApi.listChannels === 'function') {
          this.fcApi
            .listChannels()
            .pipe(catchError(() => of([])))
            .subscribe((channels) => this.channelsCount.set(channels.length));
        }
      },
      error: (err: { status?: number; error?: { error?: { message?: string } } }) => {
        this.loading.set(false);
        if (err.status === 404) {
          this.notConfigured.set(true);
          return;
        }
        this.error.set(err.error?.error?.message ?? 'Failed to load F-Commerce workspace');
      },
    });
  }
}

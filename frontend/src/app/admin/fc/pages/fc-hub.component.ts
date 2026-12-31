import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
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

      @if (isOwner()) {
        <div class="action-row">
          <a class="studio-btn studio-btn-primary" routerLink="/admin/fc/settings">
            {{ 'fc.nav.settings' | t }}
          </a>
        </div>
      }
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
      .action-row {
        display: flex;
        gap: 10px;
      }
      .error-banner {
        color: #b91c1c;
        border-color: #fecaca;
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

  isOwner(): boolean {
    const role = this.authService.user()?.role;
    return role === 'owner' || role === 'platform_admin';
  }

  ngOnInit(): void {
    this.fcApi.getMyShop().subscribe({
      next: (data) => {
        this.overview.set(data);
        this.loading.set(false);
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

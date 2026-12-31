import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { Site } from '../../../core/models/cms.models';
import { CmsApiService } from '../../../core/services/cms-api.service';
import { FcApiService } from '../services/fc-api.service';

@Component({
  selector: 'app-fc-onboarding',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-head">
      <div>
        <h1>{{ 'fc.onboardingTitle' | t }}</h1>
        <p class="muted">{{ 'fc.onboardingSubtitle' | t }}</p>
      </div>
      <a class="studio-btn" routerLink="/admin/fc">{{ 'fc.backToOverview' | t }}</a>
    </div>

    @if (error()) {
      <div class="studio-card error-banner">{{ error() }}</div>
    }

    <form class="studio-card form-grid" [formGroup]="form" (ngSubmit)="submit()">
      <div class="field">
        <label for="fc-shop-name">{{ 'fc.shopName' | t }}</label>
        <input id="fc-shop-name" class="studio-input" formControlName="name" type="text" />
      </div>

      <div class="field">
        <label for="fc-site-select">{{ 'fc.bindSiteLabel' | t }}</label>
        <select id="fc-site-select" class="studio-select" formControlName="siteId">
          <option value="">{{ 'fc.noSiteBound' | t }}</option>
          @for (site of sites(); track site.id) {
            <option [value]="site.id">{{ site.title }} ({{ site.slug }})</option>
          }
        </select>
      </div>

      <div class="row-2">
        <div class="field">
          <label for="fc-dhaka-fee">{{ 'fc.dhakaFee' | t }} (BDT)</label>
          <input id="fc-dhaka-fee" class="studio-input" formControlName="dhakaFeeBdt" type="number" />
        </div>
        <div class="field">
          <label for="fc-outside-fee">{{ 'fc.outsideFee' | t }} (BDT)</label>
          <input
            id="fc-outside-fee"
            class="studio-input"
            formControlName="outsideFeeBdt"
            type="number"
          />
        </div>
      </div>

      <div class="field">
        <label for="fc-dup-window">{{ 'fc.dupWindowHours' | t }}</label>
        <input
          id="fc-dup-window"
          class="studio-input"
          formControlName="dupWindowHours"
          type="number"
        />
      </div>

      <div class="actions">
        <button
          class="studio-btn studio-btn-primary"
          type="submit"
          [disabled]="submitting() || form.invalid"
        >
          {{ submitting() ? ('fc.saving' | t) : ('fc.createShopBtn' | t) }}
        </button>
      </div>
    </form>
  `,
  styles: [
    `
      .page-head {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
        margin-bottom: 16px;
      }
      .muted {
        color: var(--ink-muted);
      }
      .form-grid {
        display: flex;
        flex-direction: column;
        gap: 14px;
        max-width: 620px;
      }
      .row-2 {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
        gap: 12px;
      }
      .field {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .actions {
        display: flex;
        justify-content: flex-end;
      }
      .error-banner {
        color: #b91c1c;
        margin-bottom: 14px;
      }
    `,
  ],
})
export class FcOnboardingComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly fcApi = inject(FcApiService);
  private readonly cmsApi = inject(CmsApiService);
  private readonly router = inject(Router);

  readonly sites = signal<Site[]>([]);
  readonly submitting = signal(false);
  readonly error = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    siteId: [''],
    dhakaFeeBdt: [70, [Validators.required, Validators.min(0), Validators.max(2000)]],
    outsideFeeBdt: [130, [Validators.required, Validators.min(0), Validators.max(5000)]],
    dupWindowHours: [48, [Validators.required, Validators.min(1), Validators.max(720)]],
  });

  ngOnInit(): void {
    this.cmsApi.listSites(1, 50).subscribe({
      next: (res) => this.sites.set(res.items),
      error: () => this.sites.set([]),
    });
  }

  submit(): void {
    if (this.form.invalid || this.submitting()) {
      return;
    }
    this.submitting.set(true);
    this.error.set(null);

    const val = this.form.getRawValue();
    this.fcApi
      .createShop({
        name: val.name.trim(),
        siteId: val.siteId ? val.siteId : null,
        dhakaFeeBdt: Number(val.dhakaFeeBdt),
        outsideFeeBdt: Number(val.outsideFeeBdt),
        dupWindowHours: Number(val.dupWindowHours),
      })
      .subscribe({
        next: () => {
          this.submitting.set(false);
          void this.router.navigate(['/admin/fc/settings']);
        },
        error: (err: { error?: { error?: { message?: string } } }) => {
          this.submitting.set(false);
          this.error.set(err.error?.error?.message ?? 'Could not create F-Commerce shop');
        },
      });
  }
}

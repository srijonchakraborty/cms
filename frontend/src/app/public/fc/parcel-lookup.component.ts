import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { FcApiService } from '../../admin/fc/services/fc-api.service';
import { TranslatePipe } from '../../core/i18n/translate.pipe';

@Component({
  selector: 'app-parcel-lookup',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="track-shell">
      <div class="track-head">
        <div>
          <h1>{{ 'fc.trackTitle' | t }}</h1>
          <p class="muted">{{ 'fc.trackSubtitle' | t }}</p>
        </div>
        <a class="studio-btn" routerLink="/fc/calculator">{{ 'fc.calcTitle' | t }}</a>
      </div>

      <form class="studio-card stack" [formGroup]="form" (ngSubmit)="lookup()">
        <div class="field">
          <label for="trk-inv">Invoice Code</label>
          <input id="trk-inv" class="studio-input" formControlName="invoice" type="text" placeholder="FC-20261231-ABC123" />
        </div>
        <div class="field">
          <label for="trk-last4">Last 4 Digits of Phone</label>
          <input id="trk-last4" class="studio-input" formControlName="phoneLast4" type="text" maxlength="4" placeholder="3344" />
        </div>
        <button class="studio-btn studio-btn-primary" type="submit" [disabled]="loading() || form.invalid">
          {{ loading() ? 'Checking...' : ('fc.trackSubmitBtn' | t) }}
        </button>
      </form>

      @if (error()) {
        <div class="studio-card error-banner">{{ error() }}</div>
      }
      @if (result(); as res) {
        <div class="studio-card stack result-box">
          <div><strong>Invoice:</strong> {{ res.invoiceCode }}</div>
          <div><strong>Order Status:</strong> <span class="badge">{{ res.status }}</span></div>
          @if (res.courierStatus) {
            <div><strong>Courier Status:</strong> {{ res.courierStatus }}</div>
          }
          @if (res.trackingCode) {
            <div><strong>Tracking Code:</strong> {{ res.trackingCode }}</div>
          }
          <div class="small muted">Zone: {{ res.deliveryZone }} · Updated: {{ res.updatedAt }}</div>
        </div>
      }
    </main>
  `,
  styles: [
    `
      .track-shell { max-width: 560px; margin: 36px auto; padding: 0 16px; display: flex; flex-direction: column; gap: 14px; }
      .track-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; }
      .stack { display: flex; flex-direction: column; gap: 12px; }
      .field { display: flex; flex-direction: column; gap: 4px; }
      .muted { color: var(--ink-muted); }
      .small { font-size: 12px; }
      .error-banner { color: #b91c1c; border-color: #fecaca; }
    `,
  ],
})
export class ParcelLookupComponent {
  private readonly fb = inject(FormBuilder);
  private readonly fcApi = inject(FcApiService);

  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly result = signal<{
    invoiceCode: string;
    status: string;
    courierStatus: string | null;
    trackingCode: string | null;
    deliveryZone: string;
    updatedAt: string;
  } | null>(null);

  readonly form = this.fb.nonNullable.group({
    invoice: ['', [Validators.required, Validators.minLength(3)]],
    phoneLast4: ['', [Validators.required, Validators.pattern(/^\d{4}$/)]],
  });

  lookup(): void {
    if (this.form.invalid || this.loading()) return;
    this.loading.set(true);
    this.error.set(null);
    this.result.set(null);
    const val = this.form.getRawValue();
    this.fcApi.trackPublicParcel(val.invoice, val.phoneLast4).subscribe({
      next: (res) => {
        this.loading.set(false);
        this.result.set(res);
      },
      error: (err: { error?: { error?: { message?: string } } }) => {
        this.loading.set(false);
        this.error.set(err.error?.error?.message ?? 'No matching parcel found');
      },
    });
  }
}

import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { AuthService } from '../../../core/services/auth.service';
import type { FcSubscription } from '../fc.models';
import { FcApiService } from '../services/fc-api.service';

@Component({
  selector: 'app-fc-billing',
  standalone: true,
  imports: [ReactiveFormsModule, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-head">
      <div>
        <h1>{{ 'fc.billingTitle' | t }}</h1>
        <p class="muted">{{ 'fc.billingSubtitle' | t }}</p>
      </div>
    </div>

    @if (notice()) {
      <div class="studio-card success-banner">{{ notice() }}</div>
    }
    @if (error()) {
      <div class="studio-card error-banner">{{ error() }}</div>
    }

    <div class="grid-2">
      <form class="studio-card stack" [formGroup]="form" (ngSubmit)="submitRequest()">
        <h2>{{ 'fc.billingSubmitTitle' | t }}</h2>
        <div class="field">
          <label for="bill-plan">Plan</label>
          <select id="bill-plan" class="studio-select" formControlName="plan">
            <option value="starter">Starter (৳499 / month)</option>
            <option value="growth">Growth (৳1499 / month)</option>
          </select>
        </div>
        <div class="field">
          <label for="bill-method">Method</label>
          <select id="bill-method" class="studio-select" formControlName="method">
            <option value="bkash">bKash</option>
            <option value="nagad">Nagad</option>
          </select>
        </div>
        <div class="field">
          <label for="bill-amount">Amount Paid (BDT)</label>
          <input id="bill-amount" class="studio-input" formControlName="amountBdt" type="number" />
        </div>
        <div class="field">
          <label for="bill-trx">Transaction ID (TrxID)</label>
          <input id="bill-trx" class="studio-input" formControlName="trxId" type="text" />
        </div>
        <button
          class="studio-btn studio-btn-primary"
          type="submit"
          [disabled]="submitting() || form.invalid"
        >
          {{ submitting() ? 'Submitting...' : 'Submit Payment TrxID' }}
        </button>
      </form>

      <div class="studio-card stack">
        <h2>{{ isPlatformAdmin() ? ('fc.billingQueueTitle' | t) : ('fc.myRequestsTitle' | t) }}</h2>
        @if (subscriptions().length === 0) {
          <p class="muted small">No subscription requests submitted yet.</p>
        } @else {
          <table class="sub-table">
            <thead>
              <tr>
                <th>Plan</th>
                <th>Method / TrxID</th>
                <th>Amount</th>
                <th>Status</th>
                @if (isPlatformAdmin()) {
                  <th>Review</th>
                }
              </tr>
            </thead>
            <tbody>
              @for (item of subscriptions(); track item.id) {
                <tr>
                  <td>{{ item.plan }}</td>
                  <td>{{ item.method }}: <strong>{{ item.trxId }}</strong></td>
                  <td>৳{{ item.amountBdt }}</td>
                  <td><span class="badge">{{ item.status }}</span></td>
                  @if (isPlatformAdmin()) {
                    <td>
                      @if (item.status === 'pending') {
                        <div class="act-row">
                          <button
                            type="button"
                            class="studio-btn studio-btn-primary"
                            (click)="review(item.id, 'active')"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            class="studio-btn"
                            (click)="review(item.id, 'rejected')"
                          >
                            Reject
                          </button>
                        </div>
                      }
                    </td>
                  }
                </tr>
              }
            </tbody>
          </table>
        }
      </div>
    </div>
  `,
  styles: [
    `
      .page-head { margin-bottom: 16px; }
      .grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 16px; }
      .stack { display: flex; flex-direction: column; gap: 12px; }
      .field { display: flex; flex-direction: column; gap: 4px; }
      .act-row { display: flex; gap: 6px; }
      .sub-table { width: 100%; border-collapse: collapse; font-size: 13px; }
      .sub-table th, .sub-table td { padding: 8px; border-bottom: 1px solid var(--border-hairline); text-align: left; }
      .muted { color: var(--ink-muted); }
      .small { font-size: 12px; }
      .success-banner { color: #166534; border-color: #bbf7d0; margin-bottom: 12px; }
      .error-banner { color: #b91c1c; border-color: #fecaca; margin-bottom: 12px; }
    `,
  ],
})
export class FcBillingComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly fcApi = inject(FcApiService);
  private readonly authService = inject(AuthService);

  readonly subscriptions = signal<FcSubscription[]>([]);
  readonly submitting = signal(false);
  readonly notice = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    plan: ['starter' as 'starter' | 'growth'],
    method: ['bkash' as 'bkash' | 'nagad'],
    amountBdt: [499, [Validators.required, Validators.min(100)]],
    trxId: ['', [Validators.required, Validators.minLength(4)]],
  });

  isPlatformAdmin(): boolean {
    return this.authService.user()?.role === 'platform_admin';
  }

  ngOnInit(): void {
    this.loadSubscriptions();
  }

  private loadSubscriptions(): void {
    const obs = this.isPlatformAdmin()
      ? this.fcApi.listAllSubscriptionsAdmin()
      : this.fcApi.listMySubscriptions();
    obs.subscribe({
      next: (rows) => this.subscriptions.set(rows),
      error: () => this.subscriptions.set([]),
    });
  }

  submitRequest(): void {
    if (this.form.invalid || this.submitting()) return;
    this.submitting.set(true);
    this.error.set(null);
    this.notice.set(null);
    const val = this.form.getRawValue();
    this.fcApi
      .requestSubscription({
        plan: val.plan,
        method: val.method,
        amountBdt: Number(val.amountBdt),
        trxId: val.trxId.trim(),
      })
      .subscribe({
        next: () => {
          this.submitting.set(false);
          this.form.patchValue({ trxId: '' });
          this.notice.set('Payment TrxID submitted for verification.');
          this.loadSubscriptions();
        },
        error: (err: { error?: { error?: { message?: string } } }) => {
          this.submitting.set(false);
          this.error.set(err.error?.error?.message ?? 'Submission failed');
        },
      });
  }

  review(id: string, status: 'active' | 'rejected'): void {
    this.fcApi.reviewSubscription(id, { status, periodDays: 30 }).subscribe({
      next: () => {
        this.notice.set(`Subscription marked ${status}.`);
        this.loadSubscriptions();
      },
      error: (err: { error?: { error?: { message?: string } } }) => {
        this.error.set(err.error?.error?.message ?? 'Review update failed');
      },
    });
  }
}

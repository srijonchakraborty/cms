import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { FcOrder } from '../fc.models';

@Component({
  selector: 'app-fc-advance-payment-modal',
  standalone: true,
  imports: [FormsModule, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (order(); as target) {
      <div class="modal-backdrop" role="dialog" aria-modal="true" aria-label="Verify Advance or Override">
        <div class="studio-card modal-box">
          <h3>{{ 'fc.advModalTitle' | t }} ({{ target.invoiceCode }})</h3>
          <p class="small muted">
            {{ 'fc.advModalHint' | t }}
          </p>

          <div class="field">
            <label for="adv-bdt">{{ 'fc.advAmountLabel' | t }}</label>
            <input
              id="adv-bdt"
              class="studio-input"
              type="number"
              [ngModel]="advancePaidBdt()"
              (ngModelChange)="advancePaidBdt.set($event)"
            />
          </div>

          <div class="field">
            <label for="adv-trx">{{ 'fc.advTrxLabel' | t }}</label>
            <input
              id="adv-trx"
              class="studio-input"
              type="text"
              [ngModel]="advanceTrxId()"
              (ngModelChange)="advanceTrxId.set($event)"
              placeholder="e.g. BKASH9911AA"
            />
          </div>

          @if (isOwner()) {
            <div class="field">
              <label for="adv-override">{{ 'fc.advOverrideLabel' | t }}</label>
              <input
                id="adv-override"
                class="studio-input"
                type="text"
                [ngModel]="overrideNote()"
                (ngModelChange)="overrideNote.set($event)"
                placeholder="Verified repeat buyer on call"
              />
            </div>
          }

          <div class="modal-actions">
            <button
              type="button"
              class="studio-btn studio-btn-primary"
              [disabled]="advanceTrxId().trim().length < 3"
              (click)="saveAdvance.emit({ orderId: target.id, advancePaidBdt: advancePaidBdt(), advanceTrxId: advanceTrxId().trim() })"
            >
              {{ 'fc.advVerifyBtn' | t }}
            </button>
            @if (isOwner() && overrideNote().trim().length >= 4) {
              <button
                type="button"
                class="studio-btn"
                (click)="bookWithOverride.emit({ orderId: target.id, note: overrideNote().trim() })"
              >
                {{ 'fc.advOverrideBtn' | t }}
              </button>
            }
            <button type="button" class="studio-btn" (click)="closed.emit()">{{ 'common.cancel' | t }}</button>
          </div>
        </div>
      </div>
    }
  `,
  styles: [
    `
      .modal-backdrop { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.45); display: grid; place-items: center; z-index: 60; padding: 16px; }
      .modal-box { max-width: 460px; width: 100%; display: flex; flex-direction: column; gap: 12px; }
      .field { display: flex; flex-direction: column; gap: 4px; }
      .modal-actions { display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-end; }
      .muted { color: var(--ink-muted); }
      .small { font-size: 12px; }
    `,
  ],
})
export class AdvancePaymentModalComponent {
  readonly order = input<FcOrder | null>(null);
  readonly isOwner = input<boolean>(false);

  readonly advancePaidBdt = signal(200);
  readonly advanceTrxId = signal('');
  readonly overrideNote = signal('');

  readonly saveAdvance = output<{
    orderId: string;
    advancePaidBdt: number;
    advanceTrxId: string;
  }>();
  readonly bookWithOverride = output<{ orderId: string; note: string }>();
  readonly closed = output<void>();
}

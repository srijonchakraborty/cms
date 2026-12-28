import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-status-banner',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (loading()) {
      <div class="status-state" role="status" aria-live="polite">
        <span class="spinner" aria-hidden="true"></span>
        <span>{{ loadingText() }}</span>
      </div>
    } @else if (error()) {
      <div class="alert-banner alert-error" role="alert">
        {{ error() }}
      </div>
    } @else if (empty()) {
      <div class="empty-state">
        <p class="empty-title">{{ emptyTitle() }}</p>
        @if (emptyDescription()) {
          <p class="empty-desc">{{ emptyDescription() }}</p>
        }
      </div>
    }
  `,
  styles: [
    `
      .status-state {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 18px 16px;
        color: var(--ink-secondary);
        font-size: 13px;
      }
      .spinner {
        width: 15px;
        height: 15px;
        border: 2px solid var(--border-strong);
        border-top-color: var(--accent-primary);
        border-radius: 50%;
        animation: spin 0.7s linear infinite;
      }
      @keyframes spin {
        to {
          transform: rotate(360deg);
        }
      }
      .empty-state {
        border: 1px dashed var(--border-strong);
        border-radius: var(--radius-lg);
        padding: 32px 20px;
        text-align: center;
        background: var(--bg-surface);
      }
      .empty-title {
        margin: 0 0 4px;
        font-weight: 600;
        color: var(--ink-primary);
      }
      .empty-desc {
        margin: 0;
        font-size: 13px;
        color: var(--ink-secondary);
      }
    `,
  ],
})
export class StatusBannerComponent {
  readonly loading = input(false);
  readonly error = input<string | null>(null);
  readonly empty = input(false);
  readonly loadingText = input('Loading…');
  readonly emptyTitle = input('Nothing here yet');
  readonly emptyDescription = input('');
}

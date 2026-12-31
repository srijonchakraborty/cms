import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { SeoAuditResult } from '../../core/utils/seo-audit';

@Component({
  selector: 'app-seo-preview-panel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="seo-panel">
      <div class="seo-score-row">
        <span class="seo-score-label">SEO Readiness</span>
        <span
          class="seo-score-badge"
          [class.score-good]="audit().level === 'good'"
          [class.score-fair]="audit().level === 'fair'"
          [class.score-poor]="audit().level === 'poor'"
        >
          {{ audit().score }} / 100
        </span>
      </div>

      <div class="serp-preview" aria-label="Search engine snippet preview">
        <div class="serp-url">{{ previewUrl() }}</div>
        <div class="serp-title">{{ audit().effectiveTitle }}</div>
        <div class="serp-desc">
          {{ audit().effectiveDescription || 'No meta description set yet.' }}
        </div>
      </div>

      <ul class="seo-checks">
        @for (chk of audit().checks; track chk.id) {
          <li class="seo-check-item">
            <span
              class="check-dot"
              [class.dot-pass]="chk.status === 'pass'"
              [class.dot-warn]="chk.status === 'warn'"
              [class.dot-fail]="chk.status === 'fail'"
              aria-hidden="true"
            >
              {{ chk.status === 'pass' ? '✓' : chk.status === 'warn' ? '!' : '✕' }}
            </span>
            <div>
              <div class="check-title">{{ chk.label }}</div>
              <div class="check-detail">{{ chk.detail }}</div>
            </div>
          </li>
        }
      </ul>

      @if (audit().actionItems.length > 0) {
        <div class="todo-box" aria-label="What to do next">
          <div class="todo-heading">What to do next</div>
          <ol class="todo-list">
            @for (tip of audit().actionItems; track tip) {
              <li>{{ tip }}</li>
            }
          </ol>
        </div>
      } @else {
        <div class="todo-box todo-done">
          <div class="todo-heading">Ready for search &amp; social sharing</div>
          <p class="todo-ok-copy">All SEO checks pass. Save &amp; publish to make updates live.</p>
        </div>
      }
    </div>
  `,
  styles: [
    `
      .seo-panel {
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .seo-score-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
      }
      .seo-score-label {
        font-size: 12px;
        font-weight: 600;
        color: var(--ink-secondary);
      }
      .seo-score-badge {
        font-size: 12px;
        font-weight: 700;
        padding: 3px 9px;
        border-radius: 999px;
      }
      .score-good {
        background: #dcfce7;
        color: #166534;
      }
      .score-fair {
        background: #fef3c7;
        color: #92400e;
      }
      .score-poor {
        background: #fee2e2;
        color: #991b1b;
      }
      .serp-preview {
        padding: 10px 12px;
        border-radius: var(--radius-md);
        border: 1px solid var(--border-hairline);
        background: var(--bg-surface);
      }
      .serp-url {
        font-size: 11px;
        color: #15803d;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .serp-title {
        margin-top: 2px;
        font-size: 14px;
        font-weight: 600;
        color: #1d4ed8;
        line-height: 1.3;
      }
      .serp-desc {
        margin-top: 3px;
        font-size: 12px;
        color: var(--ink-secondary);
        line-height: 1.45;
      }
      .seo-checks {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .seo-check-item {
        display: flex;
        align-items: flex-start;
        gap: 8px;
        font-size: 12px;
      }
      .check-dot {
        width: 18px;
        height: 18px;
        border-radius: 999px;
        display: grid;
        place-items: center;
        font-size: 10px;
        font-weight: 700;
        flex-shrink: 0;
        margin-top: 1px;
      }
      .dot-pass {
        background: #dcfce7;
        color: #166534;
      }
      .dot-warn {
        background: #fef3c7;
        color: #92400e;
      }
      .dot-fail {
        background: #fee2e2;
        color: #991b1b;
      }
      .check-title {
        font-weight: 600;
        color: var(--ink-primary);
      }
      .check-detail {
        color: var(--ink-muted);
        font-size: 11px;
      }
      .todo-box {
        padding: 10px 12px;
        border-radius: var(--radius-md);
        border: 1px solid #fde68a;
        background: #fffbeb;
      }
      .todo-box.todo-done {
        border-color: #bbf7d0;
        background: #f0fdf4;
      }
      .todo-heading {
        font-size: 12px;
        font-weight: 700;
        color: var(--ink-primary);
        margin-bottom: 4px;
      }
      .todo-list {
        margin: 0;
        padding-left: 16px;
        font-size: 11px;
        color: var(--ink-secondary);
        display: flex;
        flex-direction: column;
        gap: 3px;
        line-height: 1.4;
      }
      .todo-ok-copy {
        margin: 0;
        font-size: 11px;
        color: #166534;
      }
    `,
  ],
})
export class SeoPreviewPanelComponent {
  readonly audit = input.required<SeoAuditResult>();
  readonly previewUrl = input<string>('https://example.com');
}

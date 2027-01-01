import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { safeImageUrl } from '../../blocks/safe-url';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import type { FormSubmission } from '../../core/models/cms.models';
import { CmsApiService } from '../../core/services/cms-api.service';
import { StatusBannerComponent } from '../../shared/components/status-banner.component';

@Component({
  selector: 'app-form-submissions',
  standalone: true,
  imports: [RouterLink, StatusBannerComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 style="margin: 0 0 14px; font-size: 16px;">{{ 'forms.title' | t }}</h2>

    <app-status-banner
      [loading]="loading()"
      [error]="error()"
      [empty]="!loading() && !error() && submissions().length === 0"
      loadingText="Loading submissions…"
      emptyTitle="No submissions yet"
      emptyDescription="Visitor messages submitted through Contact Form blocks will appear here."
    />

    @if (!loading() && submissions().length > 0) {
      <div class="studio-card" style="padding: 0; overflow-x: auto;">
        <table class="sub-table">
          <thead>
            <tr>
              <th>Form</th>
              <th>Submitted</th>
              <th>Fields</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            @for (sub of submissions(); track sub.id) {
              <tr>
                <td><span class="badge badge-draft">{{ sub.formKey }}</span></td>
                <td class="tabular-nums">{{ sub.createdAt }}</td>
                <td>
                  @for (entry of entries(sub.data); track entry[0]) {
                    <div>
                      <strong>{{ entry[0] }}:</strong>
                      @if (externalUrl(entry[1]); as link) {
                        <a
                          [href]="link"
                          target="_blank"
                          rel="noopener noreferrer"
                          style="margin-left: 4px; word-break: break-all; font-weight: 600;"
                        >
                          {{ link }} ↗
                        </a>
                      } @else {
                        <span style="margin-left: 4px;">{{ entry[1] }}</span>
                      }
                    </div>
                  }
                </td>
                <td>
                  <a
                    class="studio-btn"
                    [routerLink]="['/admin/fc/quick-order']"
                    [queryParams]="{ submissionId: sub.id }"
                  >
                    {{ 'forms.sendQuickOrder' | t }}
                  </a>
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    }
  `,
  styles: [
    `
      .sub-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 13px;
      }
      .sub-table th,
      .sub-table td {
        padding: 12px 16px;
        border-bottom: 1px solid var(--border-hairline);
        text-align: left;
        vertical-align: top;
      }
      .sub-table th {
        font-size: 11px;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: var(--ink-muted);
        background: var(--bg-canvas);
      }
    `,
  ],
})
export class FormSubmissionsComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(CmsApiService);

  readonly submissions = signal<FormSubmission[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    const siteId = this.route.parent?.snapshot.paramMap.get('siteId') ?? '';
    if (!siteId) return;

    this.api.listSubmissions(siteId).subscribe({
      next: (res) => {
        this.submissions.set(res.items);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.error.set('Failed to load form submissions.');
      },
    });
  }

  entries(data: Record<string, string>): Array<[string, string]> {
    return Object.entries(data);
  }

  externalUrl(val: string): string | null {
    return safeImageUrl(val);
  }
}

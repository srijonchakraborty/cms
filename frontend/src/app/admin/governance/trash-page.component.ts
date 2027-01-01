import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { CmsApiService } from '../../core/services/cms-api.service';
import { StatusBannerComponent } from '../../shared/components/status-banner.component';

@Component({
  selector: 'app-trash-page',
  standalone: true,
  imports: [StatusBannerComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div style="margin-bottom: 18px;">
      <h1 style="margin: 0; font-size: 22px;">{{ 'trash.title' | t }}</h1>
      <p style="margin: 4px 0 0; font-size: 13px; color: var(--ink-secondary);">
        {{ 'trash.subtitle' | t }}
      </p>
    </div>

    <app-status-banner
      [loading]="loading()"
      [error]="error()"
      [empty]="!loading() && !error() && sites().length === 0 && pages().length === 0"
      loadingText="Loading trash…"
      emptyTitle="Trash is empty"
      emptyDescription="Deleted sites and pages can be restored from here."
    />

    @if (!loading() && (sites().length > 0 || pages().length > 0)) {
      <div class="trash-stack">
        @for (site of sites(); track site.id) {
          <div class="studio-card trash-row">
            <div>
              <span class="badge badge-draft">Site</span>
              <strong style="margin-left: 8px;">{{ site.title }}</strong>
              <span class="slug">/{{ site.slug }}</span>
            </div>
            <button class="studio-btn" type="button" (click)="restoreSite(site.id)">{{ 'common.restore' | t }}</button>
          </div>
        }
        @for (page of pages(); track page.id) {
          <div class="studio-card trash-row">
            <div>
              <span class="badge badge-draft">Page</span>
              <strong style="margin-left: 8px;">{{ page.title }}</strong>
              <span class="slug">/{{ page.slug }}</span>
            </div>
            <button class="studio-btn" type="button" (click)="restorePage(page.id)">{{ 'common.restore' | t }}</button>
          </div>
        }
      </div>
    }
  `,
  styles: [
    `
      .trash-stack {
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .trash-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
      }
      .slug {
        margin-left: 8px;
        font-family: var(--font-mono);
        font-size: 12px;
        color: var(--ink-muted);
      }
    `,
  ],
})
export class TrashPageComponent implements OnInit {
  private readonly api = inject(CmsApiService);

  readonly sites = signal<Array<{ id: string; slug: string; title: string; deletedAt: string }>>([]);
  readonly pages = signal<
    Array<{ id: string; siteId: string; slug: string; title: string; deletedAt: string }>
  >([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.api.listTrash().subscribe({
      next: (res) => {
        this.sites.set(res.sites);
        this.pages.set(res.pages);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.error.set('Failed to load trash.');
      },
    });
  }

  restoreSite(id: string): void {
    this.api.restoreSite(id).subscribe(() => this.load());
  }

  restorePage(id: string): void {
    this.api.restorePage(id).subscribe(() => this.load());
  }
}

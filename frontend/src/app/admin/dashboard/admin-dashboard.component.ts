import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { map } from 'rxjs';
import type { ApiErrorBody, Site, SiteTemplate, TenantInfo } from '../../core/models/cms.models';
import { AuthService } from '../../core/services/auth.service';
import { CmsApiService } from '../../core/services/cms-api.service';
import { StatusBannerComponent } from '../../shared/components/status-banner.component';

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, StatusBannerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-head">
      <div>
        <h1 class="page-title">Sites</h1>
        <p class="page-subtitle">Manage your websites, themes, pages, and publishing state.</p>
      </div>
      <div class="head-actions">
        @if (canExport()) {
          <button class="studio-btn" type="button" (click)="downloadExport()">
            Export JSON
          </button>
        }
        @if (canCreate()) {
          <button
            class="studio-btn studio-btn-primary"
            type="button"
            (click)="showCreatePanel.set(!showCreatePanel())"
          >
            {{ showCreatePanel() ? 'Close' : 'New site' }}
          </button>
        }
      </div>
    </div>

    @if (tenant(); as t) {
      <section class="quota-strip studio-card" aria-label="Workspace quotas">
        <div class="quota-item">
          <span class="quota-label">Workspace</span>
          <strong class="quota-value">{{ t.name }}</strong>
        </div>
        <div class="quota-item">
          <span class="quota-label">Sites used</span>
          <strong class="quota-value tabular-nums">{{ sites().length }} / {{ t.maxSites }}</strong>
        </div>
        <div class="quota-item">
          <span class="quota-label">Storage used</span>
          <strong class="quota-value tabular-nums">
            {{ formatMb(t.storageUsedBytes) }} / {{ formatMb(t.maxStorageBytes) }} MB
          </strong>
        </div>
      </section>
    }

    @if (showCreatePanel()) {
      <section class="studio-card create-panel" aria-labelledby="new-site-heading">
        <h2 id="new-site-heading" class="section-title">Create a new site</h2>
        <form [formGroup]="createForm" (ngSubmit)="createSite()" novalidate>
          <div class="form-grid">
            <div class="field-group">
              <label class="field-label" for="site-title">Site title</label>
              <input
                id="site-title"
                class="studio-input"
                type="text"
                formControlName="title"
                placeholder="Acme Studio"
              />
            </div>
            <div class="field-group">
              <label class="field-label" for="site-slug">URL slug</label>
              <input
                id="site-slug"
                class="studio-input"
                type="text"
                formControlName="slug"
                placeholder="acme-studio"
              />
            </div>
            <div class="field-group">
              <label class="field-label" for="site-template">Starter template</label>
              <select id="site-template" class="studio-select" formControlName="templateId">
                <option value="">Blank site</option>
                @for (tpl of templates(); track tpl.id) {
                  <option [value]="tpl.id">{{ tpl.name }}</option>
                }
              </select>
            </div>
          </div>
          <div class="form-actions">
            <button
              class="studio-btn studio-btn-primary"
              type="submit"
              [disabled]="creating()"
            >
              {{ creating() ? 'Creating…' : 'Create site' }}
            </button>
          </div>
        </form>
      </section>
    }

    <app-status-banner
      [loading]="loading()"
      [error]="error()"
      [empty]="!loading() && !error() && sites().length === 0"
      loadingText="Loading sites…"
      emptyTitle="No sites yet"
      emptyDescription="Create your first website to start building pages and blocks."
    />

    @if (!loading() && sites().length > 0) {
      <div class="sites-grid">
        @for (site of sites(); track site.id) {
          <article class="studio-card site-card">
            <div class="site-card-top">
              <div>
                <h2 class="site-title">{{ site.title }}</h2>
                <p class="site-slug">/sites/{{ site.slug }}</p>
              </div>
              <span class="badge" [class.badge-published]="site.isPublished" [class.badge-draft]="!site.isPublished">
                {{ site.isPublished ? 'Published' : 'Draft' }}
              </span>
            </div>

            <div class="site-actions">
              <a class="studio-btn studio-btn-primary" [routerLink]="['/admin/sites', site.id, 'pages']">
                Open Studio
              </a>
              <a class="studio-btn" [routerLink]="['/admin/sites', site.id, 'themes']">
                Themes
              </a>
              @if (site.isPublished) {
                <a class="studio-btn" [routerLink]="['/sites', site.slug, 'home']" target="_blank">
                  View live
                </a>
              }
              @if (canCreate()) {
                <button class="studio-btn" type="button" (click)="togglePublish(site)">
                  {{ site.isPublished ? 'Unpublish' : 'Publish' }}
                </button>
                <button class="studio-btn studio-btn-danger" type="button" (click)="deleteSite(site)">
                  Trash
                </button>
              }
            </div>
          </article>
        }
      </div>
    }
  `,
  styles: [
    `
      .page-head {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 16px;
        flex-wrap: wrap;
        margin-bottom: 18px;
      }
      .page-title {
        margin: 0;
        font-size: 22px;
        font-weight: 600;
        letter-spacing: -0.02em;
      }
      .page-subtitle {
        margin: 4px 0 0;
        font-size: 13px;
        color: var(--ink-secondary);
      }
      .head-actions {
        display: flex;
        gap: 8px;
      }
      .quota-strip {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
        gap: 16px;
        margin-bottom: 18px;
        padding: 14px 20px;
      }
      .quota-item {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .quota-label {
        font-size: 11px;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: var(--ink-muted);
      }
      .quota-value {
        font-size: 14px;
      }
      .create-panel {
        margin-bottom: 18px;
      }
      .section-title {
        margin: 0 0 14px;
        font-size: 15px;
        font-weight: 600;
      }
      .form-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
        gap: 14px;
      }
      .form-actions {
        display: flex;
        justify-content: flex-end;
      }
      .sites-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(310px, 1fr));
        gap: 16px;
      }
      .site-card {
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        gap: 18px;
      }
      .site-card-top {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 12px;
      }
      .site-title {
        margin: 0;
        font-size: 16px;
        font-weight: 600;
      }
      .site-slug {
        margin: 3px 0 0;
        font-size: 12px;
        font-family: var(--font-mono);
        color: var(--ink-muted);
      }
      .site-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
    `,
  ],
})
export class AdminDashboardComponent implements OnInit {
  private readonly api = inject(CmsApiService);
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);

  readonly sites = signal<Site[]>([]);
  readonly templates = signal<SiteTemplate[]>([]);
  readonly tenant = signal<TenantInfo | null>(null);
  readonly loading = signal(true);
  readonly creating = signal(false);
  readonly showCreatePanel = signal(false);
  readonly error = signal<string | null>(null);

  readonly createForm = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.maxLength(120)]],
    slug: ['', [Validators.required, Validators.pattern(/^[a-z0-9-]+$/)]],
    templateId: [''],
  });

  ngOnInit(): void {
    this.loadDashboard();
  }

  canCreate(): boolean {
    const role = this.auth.user()?.role;
    return role === 'owner' || role === 'platform_admin';
  }

  canExport(): boolean {
    const role = this.auth.user()?.role;
    return role === 'owner' || role === 'platform_admin';
  }

  formatMb(bytes: number): string {
    return (bytes / (1024 * 1024)).toFixed(1);
  }

  loadDashboard(): void {
    this.loading.set(true);
    this.error.set(null);

    this.api.listSites().subscribe({
      next: (res) => {
        this.sites.set(res.items);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.error.set(this.extractError(err, 'Failed to load sites.'));
      },
    });

    this.api.getMyTenant().subscribe({
      next: (t) => this.tenant.set(t),
      error: () => {},
    });

    this.api.listTemplates().subscribe({
      next: (tpls) => this.templates.set(tpls),
      error: () => {},
    });
  }

  createSite(): void {
    if (this.createForm.invalid) {
      this.error.set('Enter a valid site title and lowercase alphanumeric slug.');
      return;
    }

    const { title, slug, templateId } = this.createForm.getRawValue();
    this.creating.set(true);
    this.error.set(null);

    const request$ = templateId
      ? this.api
          .createSiteFromTemplate({ templateId, title: title.trim(), slug: slug.trim() })
          .pipe(map((r) => r.site))
      : this.api.createSite({ title: title.trim(), slug: slug.trim() });

    request$.subscribe({
      next: () => {
        this.creating.set(false);
        this.showCreatePanel.set(false);
        this.createForm.reset({ title: '', slug: '', templateId: '' });
        this.loadDashboard();
      },
      error: (err: unknown) => {
        this.creating.set(false);
        this.error.set(this.extractError(err, 'Could not create site.'));
      },
    });
  }

  togglePublish(site: Site): void {
    this.api.updateSite(site.id, { isPublished: !site.isPublished }).subscribe({
      next: (updated) => {
        this.sites.update((list) => list.map((s) => (s.id === updated.id ? updated : s)));
      },
      error: (err: unknown) => {
        this.error.set(this.extractError(err, 'Failed to update publish state.'));
      },
    });
  }

  deleteSite(site: Site): void {
    this.api.deleteSite(site.id).subscribe({
      next: () => {
        this.sites.update((list) => list.filter((s) => s.id !== site.id));
      },
      error: (err: unknown) => {
        this.error.set(this.extractError(err, 'Failed to move site to trash.'));
      },
    });
  }

  downloadExport(): void {
    this.api.exportTenantData().subscribe({
      next: (payload) => {
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = 'cms-tenant-export.json';
        anchor.click();
        URL.revokeObjectURL(url);
      },
      error: (err: unknown) => {
        this.error.set(this.extractError(err, 'Failed to export tenant data.'));
      },
    });
  }

  private extractError(err: unknown, fallback: string): string {
    if (err instanceof HttpErrorResponse) {
      const body = err.error as ApiErrorBody | undefined;
      if (body?.error?.message) return body.error.message;
    }
    return fallback;
  }
}

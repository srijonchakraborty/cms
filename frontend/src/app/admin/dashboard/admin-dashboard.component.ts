import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import type { ApiErrorBody, Site, SiteTemplate, TenantInfo } from '../../core/models/cms.models';
import { AuthService } from '../../core/services/auth.service';
import { CmsApiService } from '../../core/services/cms-api.service';
import { WorkspaceContextService } from '../../core/services/workspace-context.service';
import { toUrlSlug } from '../../core/utils/slugify';
import { StatusBannerComponent } from '../../shared/components/status-banner.component';

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [FormsModule, ReactiveFormsModule, RouterLink, StatusBannerComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-head">
      <div>
        <h1 class="page-title">{{ 'dashboard.title' | t }}</h1>
        <p class="page-subtitle">{{ 'dashboard.subtitle' | t }}</p>
      </div>
      <div class="head-actions">
        @if (canExport()) {
          <button class="studio-btn" type="button" (click)="downloadExport()">
            {{ 'dashboard.backup' | t }}
          </button>
        }
        @if (canCreate()) {
          <button
            class="studio-btn studio-btn-primary"
            type="button"
            (click)="showCreatePanel.set(!showCreatePanel())"
          >
            {{ (showCreatePanel() ? 'dashboard.closeBtn' : 'dashboard.createBtn') | t }}
          </button>
        }
      </div>
    </div>

    <section class="studio-card guide-strip" aria-label="How it works">
      <div class="guide-step"><strong>1. Pick a site</strong><span>Click <em>Edit Site</em> on any card below</span></div>
      <div class="guide-step"><strong>2. Change look &amp; text</strong><span>Edit words, photos, or choose a Theme</span></div>
      <div class="guide-step"><strong>3. Go live</strong><span>Click <em>Make Live</em> to share with visitors</span></div>
    </section>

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
              <label class="field-label" for="site-title">Website name</label>
              <input
                id="site-title"
                class="studio-input"
                type="text"
                formControlName="title"
                placeholder="e.g. Maria Cake Shop"
                (input)="onTitleInput()"
              />
            </div>
            <div class="field-group">
              <label class="field-label" for="site-slug">Website address (auto-filled)</label>
              <input
                id="site-slug"
                class="studio-input"
                type="text"
                formControlName="slug"
                placeholder="maria-cake-shop"
                (input)="slugTouched = true"
              />
            </div>
            <div class="field-group">
              <label class="field-label" for="site-template">Starting layout</label>
              <select id="site-template" class="studio-select" formControlName="templateId">
                <option value="">Empty website</option>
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

    @if (feedback()) {
      <div class="alert-banner alert-success" role="status" style="margin-bottom: 14px;">
        {{ feedback() }}
      </div>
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
                @if (site.tenantName) {
                  <span class="badge badge-draft" style="margin-top: 6px; display: inline-block;">
                    Client: {{ site.tenantName }}
                  </span>
                }
              </div>
              <span class="badge" [class.badge-published]="site.isPublished" [class.badge-draft]="!site.isPublished">
                {{ site.isPublished ? 'Published' : 'Draft' }}
              </span>
            </div>

            @if (isSystemAdmin() && clients().length > 0) {
              <div class="assign-box">
                <label class="assign-label" [for]="'assign-client-' + site.id">
                  Assigned client (1 site → 1 group)
                </label>
                <div class="assign-row">
                  <select
                    [id]="'assign-client-' + site.id"
                    class="studio-select"
                    [ngModel]="pendingClientSelection(site)"
                    (ngModelChange)="setPendingClient(site.id, $event)"
                  >
                    @for (c of clients(); track c.id) {
                      <option [value]="c.id">
                        {{ c.name }}{{ c.ownerEmails?.length ? ' (' + c.ownerEmails![0] + ')' : '' }}
                      </option>
                    }
                  </select>
                  <button
                    class="studio-btn"
                    type="button"
                    [disabled]="assigningSiteId() === site.id || pendingClientSelection(site) === site.tenantId"
                    (click)="assignSite(site)"
                  >
                    {{ assigningSiteId() === site.id ? 'Assigning…' : 'Assign' }}
                  </button>
                </div>
              </div>
            }

            <div class="site-actions">
              <a
                class="studio-btn studio-btn-primary"
                [routerLink]="['/admin/sites', site.id, 'pages']"
                (click)="activateSiteWorkspace(site)"
              >
                {{ 'dashboard.editSite' | t }}
              </a>
              <a
                class="studio-btn"
                [routerLink]="['/admin/sites', site.id, 'themes']"
                (click)="activateSiteWorkspace(site)"
              >
                {{ 'nav.themes' | t }}
              </a>
              @if (site.isPublished) {
                <a class="studio-btn" [routerLink]="['/sites', site.slug, 'home']" target="_blank">
                  {{ 'dashboard.viewLive' | t }}
                </a>
              }
              @if (canCreate()) {
                <button class="studio-btn" type="button" (click)="togglePublish(site)">
                  {{ (site.isPublished ? 'dashboard.hideSite' : 'dashboard.makeLive') | t }}
                </button>
                <button class="studio-btn studio-btn-danger" type="button" (click)="deleteSite(site)">
                  {{ 'dashboard.trash' | t }}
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
      .guide-strip {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
        gap: 12px;
        margin-bottom: 16px;
        padding: 14px 18px;
        background: var(--accent-soft);
        border-color: #bfdbfe;
      }
      .guide-step {
        display: flex;
        flex-direction: column;
        gap: 2px;
        font-size: 13px;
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
      .assign-box {
        padding: 10px;
        border-radius: var(--radius-md);
        background: var(--bg-subtle);
        border: 1px solid var(--border-hairline);
      }
      .assign-label {
        display: block;
        font-size: 11px;
        font-weight: 600;
        color: var(--ink-muted);
        margin-bottom: 6px;
      }
      .assign-row {
        display: flex;
        gap: 6px;
        align-items: center;
      }
      .assign-row .studio-select {
        flex: 1;
        min-width: 0;
        font-size: 12px;
        padding: 6px 8px;
      }
    `,
  ],
})
export class AdminDashboardComponent implements OnInit {
  private readonly api = inject(CmsApiService);
  private readonly auth = inject(AuthService);
  private readonly workspaceContext = inject(WorkspaceContextService);
  private readonly fb = inject(FormBuilder);

  readonly sites = signal<Site[]>([]);
  readonly clients = signal<TenantInfo[]>([]);
  readonly templates = signal<SiteTemplate[]>([]);
  readonly tenant = signal<TenantInfo | null>(null);
  readonly loading = signal(true);
  readonly creating = signal(false);
  readonly showCreatePanel = signal(false);
  readonly assigningSiteId = signal<string | null>(null);
  readonly feedback = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly selectedAssignClients = signal<Record<string, string>>({});
  slugTouched = false;

  readonly createForm = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.maxLength(120)]],
    slug: ['', [Validators.required, Validators.pattern(/^[a-z0-9-]+$/)]],
    templateId: [''],
  });

  ngOnInit(): void {
    this.loadDashboard();
  }

  isSystemAdmin(): boolean {
    return this.auth.user()?.role === 'platform_admin';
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

    const isSystemAdmin = this.isSystemAdmin();
    this.api.listSites(1, 50, isSystemAdmin).subscribe({
      next: (res) => {
        this.sites.set(res.items);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.error.set(this.extractError(err, 'Failed to load sites.'));
      },
    });

    if (isSystemAdmin && typeof this.api.listTenants === 'function') {
      this.api.listTenants(1, 50).subscribe({
        next: (res) => {
          this.clients.set(res.items);
          this.workspaceContext.setTenants(res.items);
        },
        error: () => {},
      });
    }

    this.api.getMyTenant().subscribe({
      next: (t) => this.tenant.set(t),
      error: () => {},
    });

    this.api.listTemplates().subscribe({
      next: (tpls) => this.templates.set(tpls),
      error: () => {},
    });
  }

  pendingClientSelection(site: Site): string {
    return this.selectedAssignClients()[site.id] ?? site.tenantId;
  }

  setPendingClient(siteId: string, targetTenantId: string): void {
    this.selectedAssignClients.update((prev) => ({ ...prev, [siteId]: targetTenantId }));
  }

  assignSite(site: Site): void {
    const targetTenantId = this.pendingClientSelection(site);
    if (!targetTenantId || targetTenantId === site.tenantId) return;

    this.assigningSiteId.set(site.id);
    this.error.set(null);
    this.feedback.set(null);

    this.api.assignSiteToTenant(site.id, targetTenantId).subscribe({
      next: (res) => {
        this.assigningSiteId.set(null);
        this.sites.update((list) =>
          list.map((s) => (s.id === res.site.id ? { ...s, ...res.site } : s)),
        );
        const clientName = res.site.tenantName ?? 'selected client';
        this.feedback.set(
          `"${res.site.title}" is now assigned exclusively to ${clientName}. Previous client no longer has access.`,
        );
      },
      error: (err: unknown) => {
        this.assigningSiteId.set(null);
        this.error.set(this.extractError(err, 'Failed to assign site to client.'));
      },
    });
  }

  activateSiteWorkspace(site: Site): void {
    if (this.auth.user()?.role === 'platform_admin') {
      this.workspaceContext.setActiveTenantId(site.tenantId);
    }
  }

  onTitleInput(): void {
    if (this.slugTouched) return;
    const title = this.createForm.controls.title.value;
    this.createForm.controls.slug.setValue(toUrlSlug(title));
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
        this.slugTouched = false;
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
    this.activateSiteWorkspace(site);
    this.api.updateSite(site.id, { isPublished: !site.isPublished }).subscribe({
      next: (updated) => {
        this.sites.update((list) => list.map((s) => (s.id === updated.id ? { ...s, ...updated } : s)));
      },
      error: (err: unknown) => {
        this.error.set(this.extractError(err, 'Failed to update publish state.'));
      },
    });
  }

  deleteSite(site: Site): void {
    this.activateSiteWorkspace(site);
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

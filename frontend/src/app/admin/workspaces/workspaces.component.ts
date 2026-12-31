import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import type { ApiErrorBody, Site, TenantInfo } from '../../core/models/cms.models';
import { CmsApiService } from '../../core/services/cms-api.service';
import { WorkspaceContextService } from '../../core/services/workspace-context.service';
import { toUrlSlug } from '../../core/utils/slugify';
import { StatusBannerComponent } from '../../shared/components/status-banner.component';

@Component({
  selector: 'app-workspaces',
  standalone: true,
  imports: [FormsModule, ReactiveFormsModule, StatusBannerComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ws-head">
      <div>
        <h1 style="margin: 0; font-size: 22px;">{{ 'ws.title' | t }}</h1>
        <p style="margin: 4px 0 0; font-size: 13px; color: var(--ink-secondary);">
          {{ 'ws.subtitle' | t }}
        </p>
      </div>
    </div>

    @if (feedback()) {
      <div class="alert-banner alert-success" role="status" style="margin-bottom: 14px;">
        {{ feedback() }}
      </div>
    }
    @if (inviteLink()) {
      <div class="studio-card" style="margin-bottom: 14px; background: var(--accent-soft); border-color: #bfdbfe;">
        <div style="font-size: 13px; font-weight: 600; margin-bottom: 6px;">Customer Owner Activation Link</div>
        <div style="display: flex; gap: 8px; flex-wrap: wrap;">
          <input class="studio-input" type="text" [value]="inviteLink() ?? ''" readonly style="flex: 1; font-family: var(--font-mono); font-size: 12px;" />
          <button class="studio-btn" type="button" (click)="copyInviteLink()">Copy link</button>
        </div>
      </div>
    }
    @if (error()) {
      <div class="alert-banner alert-error" role="alert" style="margin-bottom: 14px;">
        {{ error() }}
      </div>
    }

    <section class="studio-card" style="margin-bottom: 18px;">
      <h2 style="margin: 0 0 12px; font-size: 16px;">{{ 'ws.createTitle' | t }}</h2>
      <form [formGroup]="createForm" (ngSubmit)="createWorkspace()" novalidate>
        <div class="ws-form-grid">
          <div class="field-group">
            <label class="field-label" for="ws-name">{{ 'ws.nameLabel' | t }}</label>
            <input id="ws-name" class="studio-input" type="text" formControlName="name" placeholder="e.g. Maria Cake Shop" (input)="onNameInput()" />
          </div>
          <div class="field-group">
            <label class="field-label" for="ws-slug">{{ 'ws.slugLabel' | t }}</label>
            <input id="ws-slug" class="studio-input" type="text" formControlName="slug" placeholder="maria-cake-shop" (input)="slugTouched = true" />
          </div>
          <div class="field-group">
            <label class="field-label" for="ws-owner-email">{{ 'ws.ownerEmailLabel' | t }}</label>
            <input id="ws-owner-email" class="studio-input" type="email" formControlName="ownerEmail" placeholder="owner@customer.com" />
          </div>
          <div class="field-group">
            <label class="field-label" for="ws-owner-pw">{{ 'ws.ownerPwLabel' | t }}</label>
            <input id="ws-owner-pw" class="studio-input" type="password" formControlName="ownerPassword" placeholder="Leave empty for invite link" />
          </div>
          <div class="field-group">
            <label class="field-label" for="ws-max-sites">{{ 'ws.maxSites' | t }}</label>
            <input id="ws-max-sites" class="studio-input" type="number" formControlName="maxSites" min="1" max="100" />
          </div>
          <div class="field-group">
            <label class="field-label" for="ws-max-users">{{ 'ws.maxUsers' | t }}</label>
            <input id="ws-max-users" class="studio-input" type="number" formControlName="maxUsers" min="1" max="100" />
          </div>
          <div class="field-group" style="display: flex; align-items: center; gap: 8px; padding-top: 22px;">
            <input id="ws-fc-menu" type="checkbox" formControlName="fcMenuEnabled" />
            <label for="ws-fc-menu" style="font-size: 13px; font-weight: 500;">{{ 'ws.giveFcMenu' | t }}</label>
          </div>
        </div>
        <button class="studio-btn studio-btn-primary" type="submit" [disabled]="submitting()">
          {{ submitting() ? 'Creating…' : ('ws.createBtn' | t) }}
        </button>
      </form>
    </section>

    <section class="studio-card" style="margin-bottom: 18px;">
      <h2 style="margin: 0 0 8px; font-size: 16px;">{{ 'ws.assignTitle' | t }}</h2>
      <p style="margin: 0 0 12px; font-size: 12px; color: var(--ink-secondary);">
        Each website belongs exclusively to one client workspace (group of users). Reassigning transfers full control to the selected client and removes access from the previous client.
      </p>
      <div class="ws-form-grid" style="align-items: end;">
        <div class="field-group" style="margin-bottom: 0;">
          <label class="field-label" for="ws-assign-site">Website</label>
          <select id="ws-assign-site" class="studio-select" [(ngModel)]="assignSiteId">
            @for (s of allSites(); track s.id) {
              <option [value]="s.id">{{ s.title }} (Currently: {{ s.tenantName || s.tenantId }})</option>
            }
          </select>
        </div>
        <div class="field-group" style="margin-bottom: 0;">
          <label class="field-label" for="ws-assign-client">Target Client Workspace</label>
          <select id="ws-assign-client" class="studio-select" [(ngModel)]="assignTenantId">
            @for (t of tenants(); track t.id) {
              <option [value]="t.id">
                {{ t.name }}{{ t.ownerEmails?.length ? ' (' + t.ownerEmails![0] + ')' : '' }}
              </option>
            }
          </select>
        </div>
        <div>
          <button
            class="studio-btn studio-btn-primary"
            type="button"
            [disabled]="assigning() || !assignSiteId || !assignTenantId"
            (click)="assignSiteToClient()"
          >
            {{ assigning() ? 'Assigning…' : ('ws.assignBtn' | t) }}
          </button>
        </div>
      </div>
    </section>

    <section class="studio-card">
      <h2 style="margin: 0 0 12px; font-size: 16px;">{{ 'ws.allTitle' | t }}</h2>
      <app-status-banner [loading]="loading()" loadingText="Loading workspaces…" />

      @for (t of tenants(); track t.id) {
        <div class="ws-row">
          <div>
            <strong>{{ t.name }}</strong>
            <span class="mono" style="margin-left: 8px; font-size: 12px; color: var(--ink-muted);">{{ t.slug }}</span>
            @if (isActiveWorkspace(t.id)) {
              <span class="badge badge-published" style="margin-left: 8px;">Active</span>
            }
            <span
              class="badge"
              [class.badge-published]="t.fcMenuEnabled"
              [class.badge-draft]="!t.fcMenuEnabled"
              style="margin-left: 8px;"
            >
              {{ t.fcMenuEnabled ? ('ws.fcAllowedBadge' | t) : ('ws.fcHiddenBadge' | t) }}
            </span>
            <div style="font-size: 12px; color: var(--ink-secondary); margin-top: 4px;">
              Limits: {{ t.siteCount ?? 0 }} / {{ t.maxSites }} sites · {{ t.memberCount ?? 0 }} / {{ t.maxUsers }} users · {{ t.maxPagesPerSite }} pages/site
              @if (t.ownerEmails && t.ownerEmails.length > 0) {
                <span> · Owners: {{ t.ownerEmails.join(', ') }}</span>
              }
            </div>
            @if (sitesForTenant(t.id).length > 0) {
              <div style="font-size: 12px; color: var(--ink-muted); margin-top: 4px;">
                Assigned Sites: {{ siteLabelsForTenant(t.id) }}
              </div>
            }
          </div>

          <div class="ws-actions">
            <button
              class="studio-btn"
              type="button"
              (click)="toggleFcMenuPermission(t)"
            >
              {{ t.fcMenuEnabled ? ('ws.hideFcMenu' | t) : ('ws.giveFcMenu' | t) }}
            </button>
            <button class="studio-btn studio-btn-primary" type="button" (click)="switchToWorkspace(t)">
              {{ 'ws.openWorkspace' | t }}
            </button>
            <button class="studio-btn" type="button" (click)="manageWorkspaceUsers(t)">
              {{ 'ws.manageUsers' | t }}
            </button>
            <button class="studio-btn" type="button" (click)="startEdit(t)">
              {{ 'ws.editLimits' | t }}
            </button>
          </div>
        </div>

        @if (editingTenantId() === t.id) {
          <div class="edit-box">
            <div class="ws-form-grid">
              <div class="field-group">
                <label class="field-label">Name</label>
                <input class="studio-input" type="text" [(ngModel)]="editName" />
              </div>
              <div class="field-group">
                <label class="field-label">Max Sites</label>
                <input class="studio-input" type="number" [(ngModel)]="editMaxSites" min="1" max="100" />
              </div>
              <div class="field-group">
                <label class="field-label">Max Users</label>
                <input class="studio-input" type="number" [(ngModel)]="editMaxUsers" min="1" max="100" />
              </div>
            </div>
            <div style="display: flex; gap: 8px;">
              <button class="studio-btn studio-btn-primary" type="button" (click)="saveEdit(t.id)">Save</button>
              <button class="studio-btn" type="button" (click)="editingTenantId.set(null)">Cancel</button>
            </div>
          </div>
        }
      }
    </section>
  `,
  styles: [
    `
      .ws-head {
        margin-bottom: 18px;
      }
      .ws-form-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
        gap: 12px;
      }
      .ws-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
        flex-wrap: wrap;
        padding: 12px 0;
        border-top: 1px solid var(--border-hairline);
        font-size: 13px;
      }
      .ws-actions {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
      }
      .edit-box {
        padding: 12px;
        margin-bottom: 8px;
        border-radius: var(--radius-md);
        background: var(--bg-subtle);
      }
      .mono {
        font-family: var(--font-mono);
      }
    `,
  ],
})
export class WorkspacesComponent implements OnInit {
  private readonly api = inject(CmsApiService);
  private readonly workspaceContext = inject(WorkspaceContextService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);

  readonly tenants = signal<TenantInfo[]>([]);
  readonly allSites = signal<Site[]>([]);
  readonly loading = signal(true);
  readonly submitting = signal(false);
  readonly assigning = signal(false);
  readonly feedback = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly inviteLink = signal<string | null>(null);
  readonly editingTenantId = signal<string | null>(null);

  slugTouched = false;
  editName = '';
  editMaxSites = 5;
  editMaxUsers = 10;
  assignSiteId = '';
  assignTenantId = '';

  readonly createForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    slug: ['', [Validators.required, Validators.pattern(/^[a-z0-9-]+$/)]],
    ownerEmail: ['', [Validators.required, Validators.email]],
    ownerPassword: [''],
    maxSites: [5, [Validators.required, Validators.min(1), Validators.max(100)]],
    maxUsers: [10, [Validators.required, Validators.min(1), Validators.max(100)]],
    fcMenuEnabled: [false],
  });

  ngOnInit(): void {
    this.loadTenants();
  }

  loadTenants(): void {
    this.loading.set(true);
    this.refreshTenantSummaries();
    this.api.listSites(1, 50, true).subscribe({
      next: (res) => {
        this.allSites.set(res.items);
        if (!this.assignSiteId && res.items[0]) {
          this.assignSiteId = res.items[0].id;
        }
      },
      error: () => {},
    });
  }

  private refreshTenantSummaries(): void {
    this.api.listTenants(1, 50).subscribe({
      next: (res) => {
        this.tenants.set(res.items);
        this.workspaceContext.setTenants(res.items);
        if (!this.assignTenantId && res.items[0]) {
          this.assignTenantId = res.items[0].id;
        }
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.error.set(this.extractError(err, 'Failed to load workspaces.'));
      },
    });
  }

  sitesForTenant(tenantId: string): Site[] {
    return this.allSites().filter((s) => s.tenantId === tenantId);
  }

  siteLabelsForTenant(tenantId: string): string {
    return this.sitesForTenant(tenantId)
      .map((s) => `${s.title} (/sites/${s.slug})`)
      .join(', ');
  }

  assignSiteToClient(): void {
    if (!this.assignSiteId || !this.assignTenantId) return;
    this.assigning.set(true);
    this.error.set(null);
    this.feedback.set(null);

    this.api.assignSiteToTenant(this.assignSiteId, this.assignTenantId).subscribe({
      next: (res) => {
        this.assigning.set(false);
        this.allSites.update((list) =>
          list.map((s) => (s.id === res.site.id ? { ...s, ...res.site } : s)),
        );
        this.refreshTenantSummaries();
        const clientName = res.site.tenantName ?? 'selected client';
        this.feedback.set(
          res.transferred
            ? `Site "${res.site.title}" assigned exclusively to "${clientName}".`
            : `Site "${res.site.title}" is already assigned to "${clientName}".`,
        );
      },
      error: (err: unknown) => {
        this.assigning.set(false);
        this.error.set(this.extractError(err, 'Could not assign site to client.'));
      },
    });
  }

  onNameInput(): void {
    if (this.slugTouched) return;
    this.createForm.controls.slug.setValue(toUrlSlug(this.createForm.controls.name.value));
  }

  createWorkspace(): void {
    if (this.createForm.invalid) {
      this.error.set('Enter valid workspace name, slug, and customer owner email.');
      return;
    }

    const raw = this.createForm.getRawValue();
    this.submitting.set(true);
    this.error.set(null);
    this.feedback.set(null);
    this.inviteLink.set(null);

    this.api
      .createTenant({
        name: raw.name.trim(),
        slug: raw.slug.trim(),
        ownerEmail: raw.ownerEmail.trim(),
        ...(raw.ownerPassword.trim() ? { ownerPassword: raw.ownerPassword } : {}),
        fcMenuEnabled: Boolean(raw.fcMenuEnabled),
        maxSites: Number(raw.maxSites),
        maxUsers: Number(raw.maxUsers),
      })
      .subscribe({
        next: (res) => {
          this.submitting.set(false);
          this.slugTouched = false;
          this.createForm.reset({
            name: '',
            slug: '',
            ownerEmail: '',
            ownerPassword: '',
            fcMenuEnabled: false,
            maxSites: 5,
            maxUsers: 10,
          });
          this.tenants.update((list) => {
            const next = [res.tenant, ...list];
            this.workspaceContext.setTenants(next);
            return next;
          });
          if (res.owner) {
            this.feedback.set(
              `Workspace "${res.tenant.name}" and owner account (${res.owner.email}) created.`,
            );
          } else if (res.invite?.inviteToken) {
            const origin = typeof window !== 'undefined' ? window.location.origin : '';
            this.inviteLink.set(
              `${origin}/accept-invite?token=${encodeURIComponent(res.invite.inviteToken)}`,
            );
            this.feedback.set(
              `Workspace "${res.tenant.name}" created. Share the activation link below with ${res.invite.email}.`,
            );
          } else {
            this.feedback.set(`Workspace "${res.tenant.name}" created.`);
          }
        },
        error: (err: unknown) => {
          this.submitting.set(false);
          this.error.set(this.extractError(err, 'Could not create workspace.'));
        },
      });
  }

  isActiveWorkspace(tenantId: string): boolean {
    return this.workspaceContext.activeTenantId() === tenantId;
  }

  switchToWorkspace(tenant: TenantInfo): void {
    this.workspaceContext.setActiveTenantId(tenant.id);
    void this.router.navigate(['/admin']);
  }

  manageWorkspaceUsers(tenant: TenantInfo): void {
    this.workspaceContext.setActiveTenantId(tenant.id);
    void this.router.navigate(['/admin/team']);
  }

  startEdit(t: TenantInfo): void {
    this.editingTenantId.set(t.id);
    this.editName = t.name;
    this.editMaxSites = t.maxSites;
    this.editMaxUsers = t.maxUsers;
  }

  saveEdit(tenantId: string): void {
    this.error.set(null);
    this.api
      .updateTenant(tenantId, {
        name: this.editName.trim(),
        maxSites: Number(this.editMaxSites),
        maxUsers: Number(this.editMaxUsers),
      })
      .subscribe({
        next: (updated) => {
          this.tenants.update((list) => {
            const next = list.map((x) => (x.id === updated.id ? updated : x));
            this.workspaceContext.setTenants(next);
            return next;
          });
          this.editingTenantId.set(null);
          this.feedback.set(`Updated limits for "${updated.name}".`);
        },
        error: (err: unknown) => {
          this.error.set(this.extractError(err, 'Failed to update workspace.'));
        },
      });
  }

  toggleFcMenuPermission(tenant: TenantInfo): void {
    const nextValue = !tenant.fcMenuEnabled;
    this.error.set(null);
    this.feedback.set(null);
    this.api.updateTenant(tenant.id, { fcMenuEnabled: nextValue }).subscribe({
      next: (updated) => {
        this.tenants.update((list) => {
          const next = list.map((x) => (x.id === updated.id ? { ...x, ...updated } : x));
          this.workspaceContext.setTenants(next);
          return next;
        });
        this.feedback.set(
          nextValue
            ? `Granted F-Commerce menu permission to "${tenant.name}".`
            : `Hidden F-Commerce menu from "${tenant.name}".`,
        );
      },
      error: (err: unknown) => {
        this.error.set(this.extractError(err, 'Could not update F-Commerce menu permission.'));
      },
    });
  }

  copyInviteLink(): void {
    const url = this.inviteLink();
    if (!url || typeof navigator === 'undefined' || !navigator.clipboard) return;
    void navigator.clipboard.writeText(url);
    this.feedback.set('Activation link copied to clipboard.');
  }

  private extractError(err: unknown, fallback: string): string {
    if (err instanceof HttpErrorResponse) {
      const body = err.error as ApiErrorBody | undefined;
      if (body?.error?.message) return body.error.message;
    }
    return fallback;
  }
}

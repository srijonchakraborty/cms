import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import type { ApiErrorBody, TenantInfo } from '../../core/models/cms.models';
import { CmsApiService } from '../../core/services/cms-api.service';
import { WorkspaceContextService } from '../../core/services/workspace-context.service';
import { toUrlSlug } from '../../core/utils/slugify';
import { StatusBannerComponent } from '../../shared/components/status-banner.component';

@Component({
  selector: 'app-workspaces',
  standalone: true,
  imports: [FormsModule, ReactiveFormsModule, StatusBannerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ws-head">
      <div>
        <h1 style="margin: 0; font-size: 22px;">Customer Workspaces &amp; Owner Accounts</h1>
        <p style="margin: 4px 0 0; font-size: 13px; color: var(--ink-secondary);">
          Create customer workspaces with an owner login, update limits, or switch into any workspace to manage its sites and team.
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
      <h2 style="margin: 0 0 12px; font-size: 16px;">Create Customer Workspace &amp; Owner Account</h2>
      <form [formGroup]="createForm" (ngSubmit)="createWorkspace()" novalidate>
        <div class="ws-form-grid">
          <div class="field-group">
            <label class="field-label" for="ws-name">Workspace / Business Name</label>
            <input id="ws-name" class="studio-input" type="text" formControlName="name" placeholder="e.g. Maria Cake Shop" (input)="onNameInput()" />
          </div>
          <div class="field-group">
            <label class="field-label" for="ws-slug">Workspace Slug</label>
            <input id="ws-slug" class="studio-input" type="text" formControlName="slug" placeholder="maria-cake-shop" (input)="slugTouched = true" />
          </div>
          <div class="field-group">
            <label class="field-label" for="ws-owner-email">Customer Owner Email</label>
            <input id="ws-owner-email" class="studio-input" type="email" formControlName="ownerEmail" placeholder="owner@customer.com" />
          </div>
          <div class="field-group">
            <label class="field-label" for="ws-owner-pw">Owner Password (optional; 12+ chars, Aa1)</label>
            <input id="ws-owner-pw" class="studio-input" type="password" formControlName="ownerPassword" placeholder="Leave empty for invite link" />
          </div>
          <div class="field-group">
            <label class="field-label" for="ws-max-sites">Max Sites</label>
            <input id="ws-max-sites" class="studio-input" type="number" formControlName="maxSites" min="1" max="100" />
          </div>
          <div class="field-group">
            <label class="field-label" for="ws-max-users">Max Users</label>
            <input id="ws-max-users" class="studio-input" type="number" formControlName="maxUsers" min="1" max="100" />
          </div>
        </div>
        <button class="studio-btn studio-btn-primary" type="submit" [disabled]="submitting()">
          {{ submitting() ? 'Creating…' : 'Create Workspace' }}
        </button>
      </form>
    </section>

    <section class="studio-card">
      <h2 style="margin: 0 0 12px; font-size: 16px;">All System Workspaces</h2>
      <app-status-banner [loading]="loading()" loadingText="Loading workspaces…" />

      @for (t of tenants(); track t.id) {
        <div class="ws-row">
          <div>
            <strong>{{ t.name }}</strong>
            <span class="mono" style="margin-left: 8px; font-size: 12px; color: var(--ink-muted);">{{ t.slug }}</span>
            @if (isActiveWorkspace(t.id)) {
              <span class="badge badge-published" style="margin-left: 8px;">Active</span>
            }
            <div style="font-size: 12px; color: var(--ink-secondary); margin-top: 4px;">
              Limits: {{ t.maxSites }} sites · {{ t.maxUsers }} users · {{ t.maxPagesPerSite }} pages/site
            </div>
          </div>

          <div class="ws-actions">
            <button class="studio-btn studio-btn-primary" type="button" (click)="switchToWorkspace(t)">
              Open Workspace
            </button>
            <button class="studio-btn" type="button" (click)="manageWorkspaceUsers(t)">
              Manage Users
            </button>
            <button class="studio-btn" type="button" (click)="startEdit(t)">
              Edit Limits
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
  readonly loading = signal(true);
  readonly submitting = signal(false);
  readonly feedback = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly inviteLink = signal<string | null>(null);
  readonly editingTenantId = signal<string | null>(null);

  slugTouched = false;
  editName = '';
  editMaxSites = 5;
  editMaxUsers = 10;

  readonly createForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    slug: ['', [Validators.required, Validators.pattern(/^[a-z0-9-]+$/)]],
    ownerEmail: ['', [Validators.required, Validators.email]],
    ownerPassword: [''],
    maxSites: [5, [Validators.required, Validators.min(1), Validators.max(100)]],
    maxUsers: [10, [Validators.required, Validators.min(1), Validators.max(100)]],
  });

  ngOnInit(): void {
    this.loadTenants();
  }

  loadTenants(): void {
    this.loading.set(true);
    this.api.listTenants(1, 50).subscribe({
      next: (res) => {
        this.tenants.set(res.items);
        this.workspaceContext.setTenants(res.items);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.error.set(this.extractError(err, 'Failed to load workspaces.'));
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

import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import type { ApiErrorBody, AuditLogItem, AuthUser, UserRole } from '../../core/models/cms.models';
import { AuthService } from '../../core/services/auth.service';
import { CmsApiService, type TenantUserItem } from '../../core/services/cms-api.service';
import { StatusBannerComponent } from '../../shared/components/status-banner.component';

@Component({
  selector: 'app-team-audit',
  standalone: true,
  imports: [FormsModule, ReactiveFormsModule, StatusBannerComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 style="margin: 0 0 18px; font-size: 22px;">{{ 'team.title' | t }}</h1>

    @if (message()) {
      <div class="alert-banner alert-success" role="status" style="margin-bottom: 12px;">
        {{ message() }}
      </div>
    }
    @if (inviteLink()) {
      <div class="studio-card" style="margin-bottom: 14px; background: var(--accent-soft); border-color: #bfdbfe;">
        <div style="font-size: 13px; font-weight: 600; margin-bottom: 6px;">Invite Activation Link</div>
        <div style="display: flex; gap: 8px; flex-wrap: wrap;">
          <input class="studio-input" type="text" [value]="inviteLink() ?? ''" readonly style="flex: 1; font-family: var(--font-mono); font-size: 12px;" />
          <button class="studio-btn" type="button" (click)="copyInviteLink()">Copy link</button>
        </div>
      </div>
    }
    @if (error()) {
      <div class="alert-banner alert-error" role="alert" style="margin-bottom: 12px;">
        {{ error() }}
      </div>
    }

    <div class="forms-grid" style="margin-bottom: 18px;">
      <section class="studio-card">
        <h2 style="margin: 0 0 10px; font-size: 16px;">{{ 'team.createTitle' | t }}</h2>
        <p style="margin: 0 0 12px; font-size: 12px; color: var(--ink-secondary);">
          Create an active customer owner, editor, or viewer login immediately with a password.
        </p>
        <form [formGroup]="createForm" (ngSubmit)="createAccount()" novalidate>
          <div class="field-group">
            <label class="field-label" for="cu-email">{{ 'common.email' | t }}</label>
            <input id="cu-email" class="studio-input" type="email" formControlName="email" placeholder="user@company.com" />
          </div>
          <div class="field-group">
            <label class="field-label" for="cu-password">{{ 'login.passwordLabel' | t }} (12+ chars, A-Z, a-z, 0-9)</label>
            <input id="cu-password" class="studio-input" type="password" formControlName="password" autocomplete="new-password" />
          </div>
          <div class="field-group">
            <label class="field-label" for="cu-role">{{ 'common.role' | t }}</label>
            <select id="cu-role" class="studio-select" formControlName="role">
              <option value="owner">Owner</option>
              <option value="editor">Editor</option>
              <option value="viewer">Viewer</option>
              @if (isPlatformAdmin()) {
                <option value="platform_admin">Platform Admin</option>
              }
            </select>
          </div>
          <button class="studio-btn studio-btn-primary" type="submit" [disabled]="creating()">
            {{ creating() ? 'Creating…' : ('team.createBtn' | t) }}
          </button>
        </form>
      </section>

      <section class="studio-card">
        <h2 style="margin: 0 0 10px; font-size: 16px;">{{ 'team.inviteTitle' | t }}</h2>
        <p style="margin: 0 0 12px; font-size: 12px; color: var(--ink-secondary);">
          Let a teammate set their own password using a 48-hour activation link.
        </p>
        <form [formGroup]="inviteForm" (ngSubmit)="sendInvite()" novalidate>
          <div class="field-group">
            <label class="field-label" for="inv-email">{{ 'common.email' | t }}</label>
            <input id="inv-email" class="studio-input" type="email" formControlName="email" placeholder="colleague@company.com" />
          </div>
          <div class="field-group">
            <label class="field-label" for="inv-role">{{ 'common.role' | t }}</label>
            <select id="inv-role" class="studio-select" formControlName="role">
              <option value="editor">Editor</option>
              <option value="viewer">Viewer</option>
              <option value="owner">Owner</option>
            </select>
          </div>
          <button class="studio-btn" type="submit">{{ 'team.inviteBtn' | t }}</button>
        </form>
      </section>
    </div>

    <section class="studio-card" style="margin-bottom: 18px;">
      <h2 style="margin: 0 0 12px; font-size: 16px;">{{ 'team.membersTitle' | t }}</h2>
      <app-status-banner [loading]="loading()" loadingText="Loading team…" />
      @for (u of users(); track u.id) {
        <div class="member-row">
          <div>
            <strong>{{ u.email }}</strong>
            <span class="badge badge-draft" style="margin-left: 8px;">{{ u.role }}</span>
            @if (u.id === currentUser()?.id) {
              <span class="badge badge-published" style="margin-left: 6px;">You</span>
            }
            @if (isProtectedAdmin(u)) {
              <span class="badge badge-published" style="margin-left: 6px;">Protected Admin</span>
            }
            @if (!u.isActive) {
              <span class="badge badge-draft" style="margin-left: 6px;">Inactive</span>
            }
            @if (isPlatformAdmin() && !isProtectedAdmin(u)) {
              <span
                class="badge"
                [class.badge-published]="u.fcMenuEnabled === true"
                [class.badge-draft]="u.fcMenuEnabled !== true"
                style="margin-left: 6px;"
              >
                {{
                  u.fcMenuEnabled === true
                    ? ('team.fcAllowed' | t)
                    : u.fcMenuEnabled === false
                      ? ('team.fcHidden' | t)
                      : ('team.fcInherit' | t)
                }}
              </span>
            }
          </div>
          <div class="member-actions">
            @if (isPlatformAdmin() && !isProtectedAdmin(u)) {
              <button class="studio-btn" type="button" (click)="toggleFcMenuPermission(u)">
                {{ u.fcMenuEnabled === true ? ('team.fcHideBtn' | t) : ('team.fcGiveBtn' | t) }}
              </button>
            }
            @if (!isProtectedAdmin(u) || isPlatformAdmin()) {
              <button class="studio-btn" type="button" (click)="startEdit(u)">
                {{ 'common.edit' | t }}
              </button>
            }
            @if (!isProtectedAdmin(u) && u.id !== currentUser()?.id) {
              <button class="studio-btn" type="button" (click)="toggleStatus(u)">
                {{ u.isActive ? 'Deactivate' : 'Activate' }}
              </button>
              <button class="studio-btn studio-btn-danger" type="button" (click)="removeUser(u.id)">
                {{ 'common.remove' | t }}
              </button>
            }
          </div>
        </div>

        @if (editingUserId() === u.id) {
          <div class="edit-panel">
            <div class="edit-grid">
              <div class="field-group">
                <label class="field-label">Email</label>
                <input class="studio-input" type="email" [(ngModel)]="editEmail" />
              </div>
              <div class="field-group">
                <label class="field-label">Role</label>
                <select class="studio-select" [(ngModel)]="editRole" [disabled]="isProtectedAdmin(u)">
                  <option value="owner">Owner</option>
                  <option value="editor">Editor</option>
                  <option value="viewer">Viewer</option>
                  @if (isPlatformAdmin()) {
                    <option value="platform_admin">Platform Admin</option>
                  }
                </select>
              </div>
              <div class="field-group">
                <label class="field-label">New Password (optional; 12+ chars, Aa1)</label>
                <input class="studio-input" type="password" [(ngModel)]="editPassword" placeholder="Leave blank to keep current" />
              </div>
              @if (isPlatformAdmin() && !isProtectedAdmin(u)) {
                <div class="field-group">
                  <label class="field-label" for="edit-fc-perm">F-Commerce Menu</label>
                  <select id="edit-fc-perm" class="studio-select" [(ngModel)]="editFcMenuMode">
                    <option value="inherit">Workspace Default</option>
                    <option value="allow">Give F-Commerce Menu</option>
                    <option value="hide">Hide F-Commerce Menu</option>
                  </select>
                </div>
              }
            </div>
            <div style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap;">
              @if (!isProtectedAdmin(u) && u.id !== currentUser()?.id) {
                <label style="display: inline-flex; align-items: center; gap: 6px; font-size: 13px; margin-right: 12px;">
                  <input type="checkbox" [(ngModel)]="editIsActive" />
                  Active account
                </label>
              }
              <button class="studio-btn studio-btn-primary" type="button" (click)="saveUserEdit(u)">Save changes</button>
              <button class="studio-btn" type="button" (click)="editingUserId.set(null)">Cancel</button>
            </div>
          </div>
        }
      }
    </section>

    <section class="studio-card">
      <h2 style="margin: 0 0 12px; font-size: 16px;">Recent audit log</h2>
      @for (log of logs(); track log.id) {
        <div class="audit-row">
          <span class="badge badge-draft">{{ log.action }}</span>
          <span class="audit-entity">{{ log.entity }}</span>
          <span class="audit-time tabular-nums">{{ log.createdAt }}</span>
        </div>
      } @empty {
        <p style="font-size: 13px; color: var(--ink-muted);">No audit entries recorded yet.</p>
      }
    </section>
  `,
  styles: [
    `
      .forms-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(290px, 1fr));
        gap: 16px;
      }
      .member-row,
      .audit-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
        flex-wrap: wrap;
        padding: 10px 0;
        border-top: 1px solid var(--border-hairline);
        font-size: 13px;
      }
      .member-actions {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
      }
      .edit-panel {
        padding: 12px;
        margin-bottom: 10px;
        background: var(--bg-subtle);
        border-radius: var(--radius-md);
      }
      .edit-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
        gap: 10px;
      }
      .audit-entity {
        color: var(--ink-secondary);
      }
      .audit-time {
        color: var(--ink-muted);
        font-size: 12px;
      }
    `,
  ],
})
export class TeamAuditComponent implements OnInit {
  private readonly api = inject(CmsApiService);
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);

  readonly currentUser = this.auth.user;
  readonly users = signal<TenantUserItem[]>([]);
  readonly logs = signal<AuditLogItem[]>([]);
  readonly loading = signal(true);
  readonly creating = signal(false);
  readonly error = signal<string | null>(null);
  readonly message = signal<string | null>(null);
  readonly inviteLink = signal<string | null>(null);
  readonly editingUserId = signal<string | null>(null);

  editEmail = '';
  editRole: UserRole = 'editor';
  editIsActive = true;
  editPassword = '';
  editFcMenuMode: 'inherit' | 'allow' | 'hide' = 'inherit';

  readonly createForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(12)]],
    role: ['owner' as UserRole],
  });

  readonly inviteForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    role: ['editor' as 'owner' | 'editor' | 'viewer'],
  });

  ngOnInit(): void {
    this.load();
  }

  isPlatformAdmin(): boolean {
    return this.currentUser()?.role === 'platform_admin';
  }

  isProtectedAdmin(u: { role: UserRole; email: string }): boolean {
    const email = u.email.trim().toLowerCase();
    return u.role === 'platform_admin' || email === 'admin@platform.local' || email === 'admin';
  }

  load(): void {
    this.loading.set(true);
    this.api.listUsers().subscribe({
      next: (res) => {
        this.users.set(res.items);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
      },
    });
    this.api.listAuditLogs().subscribe({
      next: (res) => this.logs.set(res.items),
      error: () => {},
    });
  }

  createAccount(): void {
    if (this.createForm.invalid) {
      this.error.set('Enter a valid email address and a strong password (12+ chars, Aa1).');
      return;
    }
    this.error.set(null);
    this.message.set(null);
    this.creating.set(true);

    const val = this.createForm.getRawValue();
    this.api
      .createUser({
        email: val.email.trim(),
        password: val.password,
        role: val.role,
        isActive: true,
      })
      .subscribe({
        next: (user) => {
          this.creating.set(false);
          this.users.update((list) => [user, ...list]);
          this.createForm.reset({ email: '', password: '', role: 'owner' });
          this.message.set(`Account ${user.email} (${user.role}) created and active.`);
        },
        error: (err: unknown) => {
          this.creating.set(false);
          this.error.set(this.extractError(err, 'Could not create account.'));
        },
      });
  }

  sendInvite(): void {
    if (this.inviteForm.invalid) return;
    this.error.set(null);
    this.message.set(null);
    this.inviteLink.set(null);
    this.api.inviteUser(this.inviteForm.getRawValue()).subscribe({
      next: (res) => {
        const token = res?.invite?.inviteToken;
        if (token) {
          const origin = typeof window !== 'undefined' ? window.location.origin : '';
          this.inviteLink.set(`${origin}/accept-invite?token=${encodeURIComponent(token)}`);
          this.message.set(`Invite created for ${res.invite.email}. Copy and share the link above.`);
        } else {
          this.message.set('Invite created.');
        }
        this.inviteForm.reset({ email: '', role: 'editor' });
      },
      error: (err: unknown) => {
        this.error.set(this.extractError(err, 'Could not send invite.'));
      },
    });
  }

  startEdit(u: TenantUserItem): void {
    this.editingUserId.set(u.id);
    this.editEmail = u.email;
    this.editRole = u.role;
    this.editIsActive = u.isActive;
    this.editPassword = '';
    this.editFcMenuMode =
      u.fcMenuEnabled === true ? 'allow' : u.fcMenuEnabled === false ? 'hide' : 'inherit';
  }

  saveUserEdit(u: TenantUserItem): void {
    this.error.set(null);
    this.message.set(null);

    const patch: {
      email?: string;
      role?: UserRole;
      isActive?: boolean;
      fcMenuEnabled?: boolean | null;
      password?: string;
    } = {};
    const trimmedEmail = this.editEmail.trim().toLowerCase();
    if (trimmedEmail && trimmedEmail !== u.email.toLowerCase()) {
      patch.email = trimmedEmail;
    }
    if (!this.isProtectedAdmin(u) && this.editRole !== u.role) {
      patch.role = this.editRole;
    }
    if (!this.isProtectedAdmin(u) && u.id !== this.currentUser()?.id && this.editIsActive !== u.isActive) {
      patch.isActive = this.editIsActive;
    }
    if (this.isPlatformAdmin() && !this.isProtectedAdmin(u)) {
      const nextFc =
        this.editFcMenuMode === 'allow' ? true : this.editFcMenuMode === 'hide' ? false : null;
      if (nextFc !== (u.fcMenuEnabled ?? null)) {
        patch.fcMenuEnabled = nextFc;
      }
    }
    if (this.editPassword.trim().length > 0) {
      patch.password = this.editPassword;
    }

    if (Object.keys(patch).length === 0) {
      this.editingUserId.set(null);
      return;
    }

    this.api.updateUser(u.id, patch).subscribe({
      next: (updated) => {
        this.users.update((list) => list.map((x) => (x.id === updated.id ? updated : x)));
        this.editingUserId.set(null);
        this.editPassword = '';
        if (updated.id === this.currentUser()?.id) {
          const selfUser: AuthUser = {
            id: updated.id,
            tenantId: updated.tenantId,
            email: updated.email,
            role: updated.role,
            isActive: updated.isActive,
            totpEnabled: updated.totpEnabled,
            lastLoginAt: updated.lastLoginAt,
          };
          this.auth.applyUpdatedSelfUser(selfUser);
        }
        this.message.set(`Updated account ${updated.email}.`);
      },
      error: (err: unknown) => {
        this.error.set(this.extractError(err, 'Failed to update account.'));
      },
    });
  }

  toggleFcMenuPermission(u: TenantUserItem): void {
    const nextValue = u.fcMenuEnabled === true ? false : true;
    this.error.set(null);
    this.message.set(null);
    this.api.updateUser(u.id, { fcMenuEnabled: nextValue }).subscribe({
      next: (updated) => {
        this.users.update((list) => list.map((x) => (x.id === updated.id ? updated : x)));
        this.message.set(
          nextValue
            ? `Granted F-Commerce menu permission to ${updated.email}.`
            : `Hidden F-Commerce menu from ${updated.email}.`,
        );
      },
      error: (err: unknown) => {
        this.error.set(this.extractError(err, 'Failed to update F-Commerce menu permission.'));
      },
    });
  }

  toggleStatus(u: TenantUserItem): void {
    this.error.set(null);
    this.api.updateUserStatus(u.id, !u.isActive).subscribe({
      next: (updated) => {
        this.users.update((list) => list.map((x) => (x.id === updated.id ? updated : x)));
      },
      error: (err: unknown) => {
        this.error.set(this.extractError(err, 'Failed to update member status.'));
      },
    });
  }

  removeUser(id: string): void {
    this.error.set(null);
    this.api.deleteUser(id).subscribe({
      next: () => {
        this.users.update((list) => list.filter((u) => u.id !== id));
        this.message.set('User removed.');
      },
      error: (err: unknown) => {
        this.error.set(this.extractError(err, 'Failed to remove member.'));
      },
    });
  }

  copyInviteLink(): void {
    const url = this.inviteLink();
    if (!url || typeof navigator === 'undefined' || !navigator.clipboard) return;
    void navigator.clipboard.writeText(url);
    this.message.set('Invite link copied to clipboard.');
  }

  private extractError(err: unknown, fallback: string): string {
    if (err instanceof HttpErrorResponse) {
      const body = err.error as ApiErrorBody | undefined;
      if (body?.error?.message) return body.error.message;
    }
    return fallback;
  }
}

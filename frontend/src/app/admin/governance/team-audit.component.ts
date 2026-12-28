import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import type { ApiErrorBody, AuditLogItem } from '../../core/models/cms.models';
import { CmsApiService, type TenantUserItem } from '../../core/services/cms-api.service';
import { StatusBannerComponent } from '../../shared/components/status-banner.component';

@Component({
  selector: 'app-team-audit',
  standalone: true,
  imports: [ReactiveFormsModule, StatusBannerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 style="margin: 0 0 18px; font-size: 22px;">Team &amp; Audit Log</h1>

    <section class="studio-card" style="margin-bottom: 18px;">
      <h2 style="margin: 0 0 12px; font-size: 16px;">Invite team member</h2>
      @if (message()) {
        <div class="alert-banner alert-success" role="status" style="margin-bottom: 12px;">
          {{ message() }}
        </div>
      }
      @if (error()) {
        <div class="alert-banner alert-error" role="alert" style="margin-bottom: 12px;">
          {{ error() }}
        </div>
      }

      <form class="invite-row" [formGroup]="inviteForm" (ngSubmit)="sendInvite()" novalidate>
        <input class="studio-input" type="email" formControlName="email" placeholder="colleague@company.com" />
        <select class="studio-select" formControlName="role">
          <option value="editor">Editor</option>
          <option value="viewer">Viewer</option>
          <option value="owner">Owner</option>
        </select>
        <button class="studio-btn studio-btn-primary" type="submit">Send invite</button>
      </form>
    </section>

    <section class="studio-card" style="margin-bottom: 18px;">
      <h2 style="margin: 0 0 12px; font-size: 16px;">Workspace members</h2>
      <app-status-banner [loading]="loading()" loadingText="Loading team…" />
      @for (u of users(); track u.id) {
        <div class="member-row">
          <div>
            <strong>{{ u.email }}</strong>
            <span class="badge badge-draft" style="margin-left: 8px;">{{ u.role }}</span>
            @if (!u.isActive) {
              <span class="badge badge-draft" style="margin-left: 6px;">Inactive</span>
            }
          </div>
          <div class="member-actions">
            <button class="studio-btn" type="button" (click)="toggleStatus(u)">
              {{ u.isActive ? 'Deactivate' : 'Activate' }}
            </button>
            <button class="studio-btn studio-btn-danger" type="button" (click)="removeUser(u.id)">
              Remove
            </button>
          </div>
        </div>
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
      .invite-row {
        display: grid;
        grid-template-columns: 1.5fr 1fr auto;
        gap: 10px;
      }
      .member-row,
      .audit-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
        padding: 10px 0;
        border-top: 1px solid var(--border-hairline);
        font-size: 13px;
      }
      .member-actions {
        display: flex;
        gap: 8px;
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
  private readonly fb = inject(FormBuilder);

  readonly users = signal<TenantUserItem[]>([]);
  readonly logs = signal<AuditLogItem[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly message = signal<string | null>(null);

  readonly inviteForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    role: ['editor' as 'owner' | 'editor' | 'viewer'],
  });

  ngOnInit(): void {
    this.load();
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

  sendInvite(): void {
    if (this.inviteForm.invalid) return;
    this.error.set(null);
    this.message.set(null);
    this.api.inviteUser(this.inviteForm.getRawValue()).subscribe({
      next: () => {
        this.message.set('Invite created and queued.');
        this.inviteForm.reset({ email: '', role: 'editor' });
      },
      error: (err: unknown) => {
        const body = err instanceof HttpErrorResponse ? (err.error as ApiErrorBody) : undefined;
        this.error.set(body?.error?.message ?? 'Could not send invite.');
      },
    });
  }

  toggleStatus(u: TenantUserItem): void {
    this.api.updateUserStatus(u.id, !u.isActive).subscribe({
      next: (updated) => {
        this.users.update((list) => list.map((x) => (x.id === updated.id ? updated : x)));
      },
      error: (err: unknown) => {
        const body = err instanceof HttpErrorResponse ? (err.error as ApiErrorBody) : undefined;
        this.error.set(body?.error?.message ?? 'Failed to update member status.');
      },
    });
  }

  removeUser(id: string): void {
    this.api.deleteUser(id).subscribe({
      next: () => {
        this.users.update((list) => list.filter((u) => u.id !== id));
      },
      error: (err: unknown) => {
        const body = err instanceof HttpErrorResponse ? (err.error as ApiErrorBody) : undefined;
        this.error.set(body?.error?.message ?? 'Failed to remove member.');
      },
    });
  }
}

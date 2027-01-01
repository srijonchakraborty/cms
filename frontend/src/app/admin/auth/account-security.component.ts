import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import type { ApiErrorBody } from '../../core/models/cms.models';
import { AuthService } from '../../core/services/auth.service';
import { CmsApiService } from '../../core/services/cms-api.service';

@Component({
  selector: 'app-account-security',
  standalone: true,
  imports: [FormsModule, ReactiveFormsModule, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 style="margin: 0 0 18px; font-size: 22px;">{{ 'sec.title' | t }}</h1>

    @if (feedback()) {
      <div class="alert-banner alert-success" role="status" style="margin-bottom: 14px;">
        {{ feedback() }}
      </div>
    }
    @if (error()) {
      <div class="alert-banner alert-error" role="alert" style="margin-bottom: 14px;">
        {{ error() }}
      </div>
    }

    <div class="sec-grid">
      <section class="studio-card">
        <h2 style="margin: 0 0 12px; font-size: 16px;">{{ 'sec.accountDetails' | t }}</h2>
        @if (user(); as currentUser) {
          <p style="font-size: 12px; color: var(--ink-secondary); margin: 0 0 12px;">
            {{ 'common.role' | t }}: <span class="badge badge-draft">{{ currentUser.role }}</span>
          </p>
        }
        <form [formGroup]="profileForm" (ngSubmit)="updateAccount()" novalidate>
          <div class="field-group">
            <label class="field-label" for="sec-email">{{ 'sec.accountEmail' | t }}</label>
            <input id="sec-email" class="studio-input" type="email" formControlName="email" />
          </div>
          <button class="studio-btn studio-btn-primary" type="submit">{{ 'sec.saveAccount' | t }}</button>
        </form>
      </section>

      <section class="studio-card">
        <h2 style="margin: 0 0 12px; font-size: 16px;">{{ 'sec.changePassword' | t }}</h2>
        <form [formGroup]="pwForm" (ngSubmit)="changePassword()" novalidate>
          <div class="field-group">
            <label class="field-label" for="sec-cur">{{ 'sec.currentPassword' | t }}</label>
            <input id="sec-cur" class="studio-input" type="password" formControlName="currentPassword" />
          </div>
          <div class="field-group">
            <label class="field-label" for="sec-new">{{ 'sec.newPassword' | t }}</label>
            <input id="sec-new" class="studio-input" type="password" formControlName="newPassword" />
          </div>
          <button class="studio-btn studio-btn-primary" type="submit">{{ 'sec.updatePassword' | t }}</button>
        </form>
      </section>

      <section class="studio-card">
        <h2 style="margin: 0 0 12px; font-size: 16px;">{{ 'sec.twoFactorTitle' | t }}</h2>
        @if (user()?.totpEnabled) {
          <p style="font-size: 13px; color: var(--status-success);">{{ 'sec.twoFactorEnabled' | t }}</p>
          <div class="field-group">
            <label class="field-label" for="dis-pw">Confirm password</label>
            <input id="dis-pw" class="studio-input" type="password" [(ngModel)]="disablePassword" />
          </div>
          <div class="field-group">
            <label class="field-label" for="dis-code">6-digit code</label>
            <input id="dis-code" class="studio-input" type="text" [(ngModel)]="totpCode" />
          </div>
          <button class="studio-btn studio-btn-danger" type="button" (click)="disableTotp()">
            {{ 'sec.disable2fa' | t }}
          </button>
        } @else {
          @if (!setupSecret()) {
            <p style="font-size: 13px; color: var(--ink-secondary);">
              Protect your account with an authenticator app.
            </p>
            <button class="studio-btn studio-btn-primary" type="button" (click)="startSetup()">
              {{ 'sec.setup2fa' | t }}
            </button>
          } @else {
            <p style="font-size: 12px; color: var(--ink-secondary);">
              Secret key: <code class="mono">{{ setupSecret() }}</code>
            </p>
            <div class="field-group">
              <label class="field-label" for="en-code">Enter 6-digit verification code</label>
              <input id="en-code" class="studio-input" type="text" [(ngModel)]="totpCode" />
            </div>
            <button class="studio-btn studio-btn-primary" type="button" (click)="enableTotp()">
              {{ 'sec.verifyEnable' | t }}
            </button>
          }
        }
      </section>
    </div>
  `,
  styles: [
    `
      .sec-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
        gap: 16px;
      }
      .mono {
        font-family: var(--font-mono);
        word-break: break-all;
      }
    `,
  ],
})
export class AccountSecurityComponent {
  private readonly api = inject(CmsApiService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);

  readonly user = this.auth.user;
  readonly setupSecret = signal<string | null>(null);
  readonly feedback = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  totpCode = '';
  disablePassword = '';

  readonly pwForm = this.fb.nonNullable.group({
    currentPassword: ['', [Validators.required]],
    newPassword: ['', [Validators.required, Validators.minLength(12)]],
  });

  readonly profileForm = this.fb.nonNullable.group({
    email: [this.user()?.email ?? '', [Validators.required, Validators.email]],
  });

  updateAccount(): void {
    if (this.profileForm.invalid) {
      this.error.set('Please enter a valid email address.');
      return;
    }
    this.error.set(null);
    this.feedback.set(null);
    this.auth.updateMe({ email: this.profileForm.controls.email.value.trim() }).subscribe({
      next: (res) => {
        this.profileForm.controls.email.setValue(res.user.email);
        this.feedback.set('Account email updated.');
      },
      error: (err: unknown) => {
        const body = err instanceof HttpErrorResponse ? (err.error as ApiErrorBody) : undefined;
        this.error.set(body?.error?.message ?? 'Failed to update account.');
      },
    });
  }

  changePassword(): void {
    if (this.pwForm.invalid) return;
    this.error.set(null);
    this.api.changePassword(this.pwForm.getRawValue()).subscribe({
      next: () => {
        this.auth.clearSession();
        void this.router.navigate(['/login']);
      },
      error: (err: unknown) => {
        const body = err instanceof HttpErrorResponse ? (err.error as ApiErrorBody) : undefined;
        this.error.set(body?.error?.message ?? 'Failed to update password.');
      },
    });
  }

  startSetup(): void {
    this.api.setupTotp().subscribe({
      next: (res) => this.setupSecret.set(res.secret),
      error: () => this.error.set('Could not start 2FA setup.'),
    });
  }

  enableTotp(): void {
    this.api.enableTotp(this.totpCode.trim()).subscribe({
      next: () => {
        this.setupSecret.set(null);
        this.totpCode = '';
        this.feedback.set('Two-factor authentication enabled.');
      },
      error: (err: unknown) => {
        const body = err instanceof HttpErrorResponse ? (err.error as ApiErrorBody) : undefined;
        this.error.set(body?.error?.message ?? 'Invalid 2FA code.');
      },
    });
  }

  disableTotp(): void {
    this.api.disableTotp({ password: this.disablePassword, code: this.totpCode.trim() }).subscribe({
      next: () => {
        this.disablePassword = '';
        this.totpCode = '';
        this.feedback.set('Two-factor authentication disabled.');
      },
      error: (err: unknown) => {
        const body = err instanceof HttpErrorResponse ? (err.error as ApiErrorBody) : undefined;
        this.error.set(body?.error?.message ?? 'Could not disable 2FA.');
      },
    });
  }
}

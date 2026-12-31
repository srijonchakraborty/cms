import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

function emailOrAdminValidator(control: AbstractControl<string>): ValidationErrors | null {
  const val = control.value.trim().toLowerCase();
  if (!val) return { required: true };
  if (val === 'admin') return null;
  return Validators.email(control);
}
import { sanitizeReturnUrl } from '../../core/guards/auth.guard';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import type { ApiErrorBody } from '../../core/models/cms.models';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="auth-page">
      <section class="auth-panel studio-card" aria-labelledby="login-heading">
        <header class="auth-header">
          <div class="brand-mark" aria-hidden="true">A</div>
          <div>
            <p class="brand-kicker">{{ 'brand.name' | t }}</p>
            <h1 id="login-heading" class="auth-title">{{ 'login.heading' | t }}</h1>
          </div>
        </header>

        @if (errorMessage()) {
          <div class="alert-banner alert-error" role="alert" style="margin-bottom: 16px;">
            {{ errorMessage() }}
          </div>
        }

        <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <div class="field-group">
            <label class="field-label" for="login-email">{{ 'login.emailLabel' | t }}</label>
            <input
              id="login-email"
              class="studio-input"
              type="text"
              formControlName="email"
              autocomplete="username"
              placeholder="name@company.com or admin"
            />
          </div>

          <div class="field-group">
            <div class="label-row">
              <label class="field-label" for="login-password">{{ 'login.passwordLabel' | t }}</label>
              <a class="aux-link" routerLink="/forgot-password">{{ 'login.forgotLink' | t }}</a>
            </div>
            <input
              id="login-password"
              class="studio-input"
              type="password"
              formControlName="password"
              autocomplete="current-password"
            />
          </div>

          @if (totpRequired()) {
            <div class="field-group">
              <label class="field-label" for="login-totp">{{ 'login.totpLabel' | t }}</label>
              <input
                id="login-totp"
                class="studio-input tabular-nums"
                type="text"
                inputmode="numeric"
                maxlength="6"
                formControlName="totpCode"
                autocomplete="one-time-code"
                placeholder="000000"
              />
            </div>
          }

          <button
            class="studio-btn studio-btn-primary submit-btn"
            type="submit"
            [disabled]="submitting()"
          >
            {{ submitting() ? ('login.signingIn' | t) : ('login.submit' | t) }}
          </button>
        </form>

        <footer class="auth-footer">
          <p class="footer-note">
            Invite-only workspace. Have an invite token?
            <a routerLink="/accept-invite">Activate your account</a>
          </p>
        </footer>
      </section>
    </main>
  `,
  styles: [
    `
      .auth-page {
        min-height: 100vh;
        display: grid;
        place-items: center;
        padding: 24px 16px;
        background: var(--bg-canvas);
      }
      .auth-panel {
        width: 100%;
        max-width: 410px;
        padding: 28px;
      }
      .auth-header {
        display: flex;
        align-items: center;
        gap: 12px;
        margin-bottom: 22px;
      }
      .brand-mark {
        width: 34px;
        height: 34px;
        border-radius: var(--radius-md);
        background: var(--ink-primary);
        color: #ffffff;
        display: grid;
        place-items: center;
        font-weight: 700;
        font-size: 16px;
        flex-shrink: 0;
      }
      .brand-kicker {
        margin: 0;
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: var(--ink-muted);
      }
      .auth-title {
        margin: 2px 0 0;
        font-size: 18px;
        font-weight: 600;
        letter-spacing: -0.01em;
      }
      .label-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
      }
      .aux-link {
        font-size: 12px;
        font-weight: 500;
      }
      .submit-btn {
        width: 100%;
        margin-top: 6px;
        padding: 10px 14px;
      }
      .auth-footer {
        margin-top: 18px;
        padding-top: 14px;
        border-top: 1px solid var(--border-hairline);
      }
      .footer-note {
        margin: 0;
        font-size: 12px;
        color: var(--ink-secondary);
      }
    `,
  ],
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly submitting = signal(false);
  readonly totpRequired = signal(false);
  readonly errorMessage = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    email: ['', [emailOrAdminValidator]],
    password: ['', [Validators.required]],
    totpCode: [''],
  });

  submit(): void {
    if (this.form.invalid) {
      this.errorMessage.set('Please enter a valid email address (or admin) and password.');
      this.form.markAllAsTouched();
      return;
    }

    const { email, password, totpCode } = this.form.getRawValue();
    this.submitting.set(true);
    this.errorMessage.set(null);

    this.authService
      .login({
        email: email.trim(),
        password,
        ...(totpCode.trim() ? { totpCode: totpCode.trim() } : {}),
      })
      .subscribe({
        next: () => {
          this.submitting.set(false);
          const returnUrl = sanitizeReturnUrl(
            this.route.snapshot.queryParamMap.get('returnUrl') ?? undefined,
          );
          void this.router.navigateByUrl(returnUrl);
        },
        error: (err: unknown) => {
          this.submitting.set(false);
          if (err instanceof HttpErrorResponse) {
            const body = err.error as ApiErrorBody | undefined;
            if (body?.error?.code === 'TOTP_REQUIRED') {
              this.totpRequired.set(true);
              this.errorMessage.set('Enter the 6-digit code from your authenticator app.');
              return;
            }
            this.errorMessage.set(body?.error?.message ?? 'Sign-in failed. Please try again.');
            return;
          }
          this.errorMessage.set('Unable to reach the server. Please try again.');
        },
      });
  }
}

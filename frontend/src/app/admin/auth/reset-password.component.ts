import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import type { ApiErrorBody } from '../../core/models/cms.models';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-reset-password',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="auth-page">
      <section class="auth-panel studio-card" aria-labelledby="reset-heading">
        <p class="kicker">{{ 'brand.name' | t }}</p>
        <h1 id="reset-heading" class="title">{{ 'auth.resetHeading' | t }}</h1>

        @if (errorMessage()) {
          <div class="alert-banner alert-error" role="alert" style="margin: 12px 0;">
            {{ errorMessage() }}
          </div>
        }

        <form [formGroup]="form" (ngSubmit)="submit()" novalidate style="margin-top: 14px;">
          <div class="field-group">
            <label class="field-label" for="reset-token">{{ 'auth.resetTokenLabel' | t }}</label>
            <input id="reset-token" class="studio-input" type="text" formControlName="token" />
          </div>

          <div class="field-group">
            <label class="field-label" for="reset-password">{{ 'auth.newPasswordLabel' | t }}</label>
            <input
              id="reset-password"
              class="studio-input"
              type="password"
              formControlName="newPassword"
              autocomplete="new-password"
            />
          </div>

          <button
            class="studio-btn studio-btn-primary"
            style="width: 100%; padding: 10px 14px;"
            type="submit"
            [disabled]="submitting()"
          >
            {{ (submitting() ? 'auth.updatingBtn' : 'auth.updatePasswordBtn') | t }}
          </button>
        </form>

        <p style="margin: 16px 0 0; font-size: 12px; color: var(--ink-secondary);">
          <a routerLink="/login">{{ 'auth.backToSignIn' | t }}</a>
        </p>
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
      }
      .auth-panel {
        width: 100%;
        max-width: 410px;
        padding: 28px;
      }
      .kicker {
        margin: 0;
        font-size: 11px;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        color: var(--ink-muted);
      }
      .title {
        margin: 4px 0 6px;
        font-size: 18px;
        font-weight: 600;
      }
    `,
  ],
})
export class ResetPasswordComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  readonly submitting = signal(false);
  readonly errorMessage = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    token: ['', [Validators.required, Validators.minLength(16)]],
    newPassword: ['', [Validators.required, Validators.minLength(12)]],
  });

  ngOnInit(): void {
    const token = this.route.snapshot.queryParamMap.get('token');
    if (token) {
      this.form.patchValue({ token });
    }
  }

  submit(): void {
    if (this.form.invalid) {
      this.errorMessage.set('Enter a valid reset token and a strong password (12+ chars).');
      return;
    }

    this.submitting.set(true);
    this.errorMessage.set(null);

    this.authService.resetPassword(this.form.getRawValue()).subscribe({
      next: () => {
        this.submitting.set(false);
        void this.router.navigate(['/login']);
      },
      error: (err: unknown) => {
        this.submitting.set(false);
        const body = err instanceof HttpErrorResponse ? (err.error as ApiErrorBody) : undefined;
        this.errorMessage.set(body?.error?.message ?? 'Reset token is invalid or expired.');
      },
    });
  }
}

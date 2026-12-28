import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-forgot-password',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="auth-page">
      <section class="auth-panel studio-card" aria-labelledby="forgot-heading">
        <p class="kicker">Atelier CMS</p>
        <h1 id="forgot-heading" class="title">Reset your password</h1>
        <p class="subtitle">Enter your account email to request a one-time reset token.</p>

        @if (statusMessage()) {
          <div class="alert-banner alert-success" role="status" style="margin: 14px 0;">
            {{ statusMessage() }}
          </div>
        }

        <form [formGroup]="form" (ngSubmit)="submit()" novalidate style="margin-top: 16px;">
          <div class="field-group">
            <label class="field-label" for="forgot-email">Work email</label>
            <input id="forgot-email" class="studio-input" type="email" formControlName="email" />
          </div>

          <button
            class="studio-btn studio-btn-primary"
            style="width: 100%; padding: 10px 14px;"
            type="submit"
            [disabled]="submitting()"
          >
            {{ submitting() ? 'Requesting…' : 'Send reset link' }}
          </button>
        </form>

        <p style="margin: 16px 0 0; font-size: 12px; color: var(--ink-secondary);">
          Have a reset token? <a routerLink="/reset-password">Enter reset token</a> ·
          <a routerLink="/login">Back to sign in</a>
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
      .subtitle {
        margin: 0;
        font-size: 13px;
        color: var(--ink-secondary);
      }
    `,
  ],
})
export class ForgotPasswordComponent {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);

  readonly submitting = signal(false);
  readonly statusMessage = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
  });

  submit(): void {
    if (this.form.invalid) {
      return;
    }
    this.submitting.set(true);
    this.authService.forgotPassword(this.form.getRawValue().email.trim()).subscribe({
      next: (res) => {
        this.submitting.set(false);
        this.statusMessage.set(res.message);
      },
      error: () => {
        this.submitting.set(false);
        this.statusMessage.set(
          'If an account exists for that email, a password reset link has been sent.',
        );
      },
    });
  }
}

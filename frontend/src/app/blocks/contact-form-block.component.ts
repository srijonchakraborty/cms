import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { environment } from '../../environments/environment';
import { asString } from './safe-url';

interface FormFieldConfig {
  name: string;
  label: string;
  type: 'text' | 'email' | 'textarea';
  required: boolean;
}

@Component({
  selector: 'app-contact-form-block',
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="form-block studio-card">
      @if (heading()) {
        <h2 class="form-heading">{{ heading() }}</h2>
      }

      @if (submitted()) {
        <div class="alert-banner alert-success" role="status">
          Thank you. Your message has been received.
        </div>
      } @else {
        @if (errorMessage()) {
          <div class="alert-banner alert-error" role="alert" style="margin-bottom: 12px;">
            {{ errorMessage() }}
          </div>
        }

        <form (ngSubmit)="submitForm()" novalidate>
          <!-- Honeypot field hidden from human visitors -->
          <div class="sr-only" aria-hidden="true">
            <label for="hp-{{ formKey() }}">Leave empty</label>
            <input
              id="hp-{{ formKey() }}"
              name="_hp"
              type="text"
              tabindex="-1"
              autocomplete="off"
              [(ngModel)]="honeypot"
            />
          </div>

          @for (field of fields(); track field.name) {
            <div class="field-group">
              <label class="field-label" [for]="'f-' + formKey() + '-' + field.name">
                {{ field.label }}
                @if (field.required) {
                  <span aria-hidden="true">*</span>
                }
              </label>

              @if (field.type === 'textarea') {
                <textarea
                  class="studio-textarea"
                  rows="4"
                  [id]="'f-' + formKey() + '-' + field.name"
                  [name]="field.name"
                  [required]="field.required"
                  [ngModel]="getValue(field.name)"
                  (ngModelChange)="setValue(field.name, $event)"
                ></textarea>
              } @else {
                <input
                  class="studio-input"
                  [type]="field.type"
                  [id]="'f-' + formKey() + '-' + field.name"
                  [name]="field.name"
                  [required]="field.required"
                  [ngModel]="getValue(field.name)"
                  (ngModelChange)="setValue(field.name, $event)"
                />
              }
            </div>
          }

          <button
            class="studio-btn studio-btn-primary"
            type="submit"
            [disabled]="submitting() || previewMode()"
          >
            {{ submitting() ? 'Sending…' : submitLabel() }}
          </button>
        </form>
      }
    </section>
  `,
  styles: [
    `
      .form-block {
        max-width: 620px;
        border-radius: 14px;
        padding: 26px 28px;
        background: var(--site-surface, #ffffff);
        border-color: var(--site-border, var(--border-hairline));
        color: var(--site-ink, var(--ink-primary));
        box-shadow: 0 6px 20px rgba(24, 24, 27, 0.05);
      }
      .form-block .field-label {
        color: var(--site-ink-muted, var(--ink-secondary));
      }
      .form-heading {
        margin: 0 0 14px;
        font-size: 22px;
        font-weight: 700;
      }
      .form-block .studio-btn-primary {
        background: var(--site-primary, var(--accent-primary));
        border-color: var(--site-primary, var(--accent-primary));
        border-radius: 999px;
        padding: 10px 22px;
      }
    `,
  ],
})
export class ContactFormBlockComponent {
  private readonly http = inject(HttpClient, { optional: true });

  readonly props = input<Record<string, unknown>>({});
  readonly siteSlug = input<string | null>(null);
  readonly previewMode = input<boolean>(false);

  readonly submitting = signal(false);
  readonly submitted = signal(false);
  readonly errorMessage = signal<string | null>(null);

  private readonly values = new Map<string, string>();
  honeypot = '';

  readonly formKey = computed(() => asString(this.props()['formKey'], 'contact'));
  readonly heading = computed(() => asString(this.props()['heading'], 'Contact us'));
  readonly submitLabel = computed(() => asString(this.props()['submitLabel'], 'Send message'));
  readonly fields = computed<FormFieldConfig[]>(() => {
    const raw = this.props()['fields'];
    if (!Array.isArray(raw) || raw.length === 0) {
      return [
        { name: 'name', label: 'Name', type: 'text', required: true },
        { name: 'email', label: 'Email', type: 'email', required: true },
        { name: 'message', label: 'Message', type: 'textarea', required: true },
      ];
    }
    return raw
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item) => ({
        name: asString(item['name'], 'field'),
        label: asString(item['label'], 'Field'),
        type:
          item['type'] === 'email' || item['type'] === 'textarea'
            ? item['type']
            : ('text' as const),
        required: item['required'] !== false,
      }));
  });

  getValue(name: string): string {
    return this.values.get(name) ?? '';
  }

  setValue(name: string, val: string): void {
    this.values.set(name, val);
  }

  submitForm(): void {
    if (this.previewMode()) {
      return;
    }

    const payloadFields: Record<string, string> = {};
    for (const field of this.fields()) {
      const value = (this.values.get(field.name) ?? '').trim();
      if (field.required && !value) {
        this.errorMessage.set(`${field.label} is required.`);
        return;
      }
      payloadFields[field.name] = value;
    }

    const slug = this.siteSlug();
    if (!slug || !this.http) {
      this.errorMessage.set('Form endpoint is available only on published sites.');
      return;
    }

    this.submitting.set(true);
    this.errorMessage.set(null);

    this.http
      .post(`${environment.apiBaseUrl}/public/sites/${slug}/forms/${this.formKey()}/submit`, {
        fields: payloadFields,
        ...(this.honeypot ? { _hp: this.honeypot } : {}),
      })
      .subscribe({
        next: () => {
          this.submitting.set(false);
          this.submitted.set(true);
        },
        error: () => {
          this.submitting.set(false);
          this.errorMessage.set('Unable to submit form right now. Please try again.');
        },
      });
  }
}

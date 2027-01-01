import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { environment } from '../../environments/environment';
import { asString, safeHref } from './safe-url';

interface FormFieldConfig {
  name: string;
  label: string;
  type: 'text' | 'email' | 'textarea' | 'url';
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

      @if (referenceHref(); as refHref) {
        <a
          class="ref-link-banner"
          [href]="refHref"
          [attr.target]="referenceOpenInNewTab() ? '_blank' : null"
          [attr.rel]="referenceOpenInNewTab() ? 'noopener noreferrer' : null"
        >
          <div class="ref-link-body">
            <span class="ref-link-kicker">Reference Link</span>
            <span class="ref-link-title">{{ referenceLabel() }}</span>
            @if (referenceDescription()) {
              <span class="ref-link-desc">{{ referenceDescription() }}</span>
            }
          </div>
          <span class="ref-link-arrow" aria-hidden="true">Open Link ↗</span>
        </a>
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

        <form class="form-layout" (ngSubmit)="submitForm()" novalidate>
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

          <div class="form-fields-grid">
            @for (field of fields(); track field.name) {
              <div
                class="field-group"
                [class.field-full]="field.type === 'textarea' || field.type === 'url'"
              >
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
                } @else if (field.type === 'url') {
                  <input
                    class="studio-input large-url-input"
                    type="url"
                    placeholder="https://... Paste design, Facebook post, or product reference link"
                    [id]="'f-' + formKey() + '-' + field.name"
                    [name]="field.name"
                    [required]="field.required"
                    [ngModel]="getValue(field.name)"
                    (ngModelChange)="setValue(field.name, $event)"
                  />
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
          </div>

          <div class="form-actions">
            <button
              class="studio-btn studio-btn-primary"
              type="submit"
              [disabled]="submitting() || previewMode()"
            >
              {{ submitting() ? 'Sending…' : submitLabel() }}
            </button>
          </div>
        </form>
      }
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
        width: 100%;
      }
      .form-block {
        width: 100%;
        max-width: 100%;
        box-sizing: border-box;
        border-radius: 14px;
        padding: 28px 32px;
        background: var(--site-surface, #ffffff);
        border-color: var(--site-border, var(--border-hairline));
        color: var(--site-ink, var(--ink-primary));
        box-shadow: 0 6px 20px rgba(24, 24, 27, 0.05);
      }
      .form-layout {
        display: grid;
        gap: 18px;
      }
      .form-fields-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 16px 20px;
      }
      .field-group {
        display: flex;
        flex-direction: column;
        gap: 6px;
        margin: 0;
      }
      .field-full {
        grid-column: 1 / -1;
      }
      .form-actions {
        display: flex;
        justify-content: flex-start;
        padding-top: 4px;
      }
      @media (max-width: 680px) {
        .form-block {
          padding: 20px 18px;
        }
        .form-fields-grid {
          grid-template-columns: 1fr;
        }
      }
      .ref-link-banner {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 16px;
        flex-wrap: wrap;
        width: 100%;
        padding: 18px 20px;
        margin-bottom: 18px;
        border-radius: 12px;
        border: 2px solid var(--site-primary, var(--accent-primary));
        background: rgba(29, 78, 216, 0.06);
        color: var(--site-ink, var(--ink-primary));
        text-decoration: none;
        box-sizing: border-box;
        transition: transform 0.14s ease, box-shadow 0.14s ease;
      }
      .ref-link-banner:hover {
        transform: translateY(-1px);
        box-shadow: 0 6px 18px rgba(0, 0, 0, 0.08);
        text-decoration: none;
      }
      .ref-link-body {
        display: flex;
        flex-direction: column;
        gap: 4px;
        min-width: 0;
      }
      .ref-link-kicker {
        font-size: 11px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        color: var(--site-primary, var(--accent-primary));
      }
      .ref-link-title {
        font-size: 18px;
        font-weight: 800;
        line-height: 1.3;
      }
      .ref-link-desc {
        font-size: 13px;
        color: var(--site-ink-muted, var(--ink-secondary));
      }
      .ref-link-arrow {
        padding: 10px 16px;
        border-radius: 999px;
        background: var(--site-primary, var(--accent-primary));
        color: #ffffff;
        font-size: 14px;
        font-weight: 700;
        flex-shrink: 0;
      }
      .large-url-input {
        padding: 13px 15px;
        font-size: 15px;
        font-family: var(--font-mono);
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
  readonly referenceLabel = computed(() =>
    asString(this.props()['referenceLabel'], 'Open Feature Reference Link'),
  );
  readonly referenceDescription = computed(() =>
    asString(this.props()['referenceDescription']),
  );
  readonly referenceOpenInNewTab = computed(
    () => this.props()['referenceOpenInNewTab'] !== false,
  );
  readonly referenceHref = computed(() => {
    const raw = asString(this.props()['referenceUrl']).trim();
    if (!raw) return null;
    const safe = safeHref(raw);
    return safe === '#' ? null : safe;
  });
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
          item['type'] === 'email' || item['type'] === 'textarea' || item['type'] === 'url'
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

import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import type { ApiErrorBody, Site, SiteLocaleDefinition } from '../../core/models/cms.models';
import { CmsApiService } from '../../core/services/cms-api.service';
import { StatusBannerComponent } from '../../shared/components/status-banner.component';

@Component({
  selector: 'app-site-settings',
  standalone: true,
  imports: [ReactiveFormsModule, StatusBannerComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-status-banner [loading]="loading()" [error]="error()" loadingText="Loading settings…" />

    @if (saved()) {
      <div class="alert-banner alert-success" role="status" style="margin-bottom: 14px;">
        Site theme &amp; settings updated.
      </div>
    }

    @if (!loading()) {
      <form class="studio-card" [formGroup]="form" (ngSubmit)="save()" novalidate>
        <h2 class="section-heading">{{ 'settings.heading' | t }}</h2>
        <div class="grid-2">
          <div class="field-group">
            <label class="field-label" for="set-title">{{ 'settings.siteTitle' | t }}</label>
            <input id="set-title" class="studio-input" type="text" formControlName="title" />
          </div>
          <div class="field-group">
            <label class="field-label" for="set-primary">{{ 'settings.primaryColor' | t }}</label>
            <input id="set-primary" class="studio-input" type="text" formControlName="primaryColor" placeholder="#1d4ed8" />
          </div>
          <div class="field-group">
            <label class="field-label" for="set-secondary">{{ 'settings.secondaryColor' | t }}</label>
            <input id="set-secondary" class="studio-input" type="text" formControlName="secondaryColor" placeholder="#0f172a" />
          </div>
          <div class="field-group">
            <label class="field-label" for="set-bg">{{ 'settings.bgColor' | t }}</label>
            <input id="set-bg" class="studio-input" type="text" formControlName="backgroundColor" placeholder="#ffffff" />
          </div>
          <div class="field-group">
            <label class="field-label" for="set-text">{{ 'settings.textColor' | t }}</label>
            <input id="set-text" class="studio-input" type="text" formControlName="textColor" placeholder="#18181b" />
          </div>
          <div class="field-group">
            <label class="field-label" for="set-font">{{ 'settings.fontFamily' | t }}</label>
            <input id="set-font" class="studio-input" type="text" formControlName="fontFamily" placeholder="Inter, sans-serif" />
          </div>
          <div class="field-group">
            <label class="field-label" for="set-logo">{{ 'settings.logoUrl' | t }}</label>
            <input id="set-logo" class="studio-input" type="url" formControlName="logoUrl" />
          </div>
          <div class="field-group">
            <label class="field-label" for="set-email">{{ 'settings.contactEmail' | t }}</label>
            <input id="set-email" class="studio-input" type="email" formControlName="contactEmail" />
          </div>
          <div class="field-group">
            <label class="field-label" for="set-phone">{{ 'settings.contactPhone' | t }}</label>
            <input id="set-phone" class="studio-input" type="text" formControlName="contactPhone" />
          </div>
        </div>

        <div class="field-group">
          <label class="field-label" for="set-footer">{{ 'settings.footerText' | t }}</label>
          <input id="set-footer" class="studio-input" type="text" formControlName="footerText" />
        </div>

        <div class="grid-2" style="margin-bottom: 12px;">
          <div class="field-group">
            <label class="field-label" for="set-def-locale">{{ 'settings.defLocale' | t }}</label>
            <select id="set-def-locale" class="studio-select" formControlName="defaultLocale">
              @for (loc of siteLocales(); track loc.code) {
                <option [value]="loc.code">{{ loc.nativeName }} ({{ loc.code }})</option>
              }
            </select>
          </div>
          <div class="field-group" style="display: flex; flex-direction: column; justify-content: flex-end; gap: 10px;">
            <label class="checkbox-row">
              <input type="checkbox" formControlName="showLanguageSwitcher" />
              <span>{{ 'settings.showSwitcher' | t }}</span>
            </label>
            <label class="checkbox-row">
              <input type="checkbox" formControlName="isPublished" />
              <span>Site published publicly</span>
            </label>
          </div>
        </div>

        <div style="margin-top: 16px;">
          <button class="studio-btn studio-btn-primary" type="submit" [disabled]="saving()">
            {{ saving() ? 'Saving…' : 'Save theme & settings' }}
          </button>
        </div>
      </form>
    }
  `,
  styles: [
    `
      .section-heading {
        margin: 0 0 14px;
        font-size: 16px;
      }
      .grid-2 {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
        gap: 12px;
      }
      .checkbox-row {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        font-size: 13px;
        font-weight: 500;
      }
    `,
  ],
})
export class SiteSettingsComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(CmsApiService);
  private readonly fb = inject(FormBuilder);

  private siteId = '';

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly saved = signal(false);
  readonly error = signal<string | null>(null);
  readonly currentSite = signal<Site | null>(null);
  readonly siteLocales = signal<SiteLocaleDefinition[]>([
    { code: 'en', name: 'English', nativeName: 'English', dir: 'ltr' },
    { code: 'bn', name: 'Bangla', nativeName: 'বাংলা', dir: 'ltr' },
  ]);

  readonly form = this.fb.nonNullable.group({
    title: ['', [Validators.required]],
    primaryColor: ['#1d4ed8'],
    secondaryColor: ['#0f172a'],
    backgroundColor: ['#ffffff'],
    textColor: ['#18181b'],
    fontFamily: ['Inter, sans-serif'],
    logoUrl: [''],
    contactEmail: [''],
    contactPhone: [''],
    footerText: [''],
    defaultLocale: ['en'],
    showLanguageSwitcher: [true],
    isPublished: [false],
  });

  ngOnInit(): void {
    this.siteId = this.route.parent?.snapshot.paramMap.get('siteId') ?? '';
    if (!this.siteId) return;

    this.api.getSite(this.siteId).subscribe({
      next: (site) => {
        this.currentSite.set(site);
        const configured = site.settings.supportedLocales;
        if (configured && configured.length > 0) {
          this.siteLocales.set(configured);
        }
        this.form.patchValue({
          title: site.title,
          primaryColor: site.theme.primaryColor ?? '#1d4ed8',
          secondaryColor: site.theme.secondaryColor ?? '#0f172a',
          backgroundColor: site.theme.backgroundColor ?? '#ffffff',
          textColor: site.theme.textColor ?? '#18181b',
          fontFamily: site.theme.fontFamily ?? 'Inter, sans-serif',
          logoUrl: site.theme.logoUrl ?? '',
          contactEmail: site.settings.contactEmail ?? '',
          contactPhone: site.settings.contactPhone ?? '',
          footerText: site.settings.footerText ?? '',
          defaultLocale: site.settings.defaultLocale ?? 'en',
          showLanguageSwitcher: site.settings.showLanguageSwitcher !== false,
          isPublished: site.isPublished,
        });
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.error.set(this.extractError(err, 'Failed to load site settings.'));
      },
    });
  }

  save(): void {
    if (this.form.invalid || !this.siteId) return;
    const v = this.form.getRawValue();
    this.saving.set(true);
    this.saved.set(false);
    this.error.set(null);

    this.api
      .updateSite(this.siteId, {
        title: v.title.trim(),
        isPublished: v.isPublished,
        theme: {
          ...(v.primaryColor.trim() ? { primaryColor: v.primaryColor.trim() } : {}),
          ...(v.secondaryColor.trim() ? { secondaryColor: v.secondaryColor.trim() } : {}),
          ...(v.backgroundColor.trim() ? { backgroundColor: v.backgroundColor.trim() } : {}),
          ...(v.textColor.trim() ? { textColor: v.textColor.trim() } : {}),
          ...(v.fontFamily.trim() ? { fontFamily: v.fontFamily.trim() } : {}),
          ...(v.logoUrl.trim() ? { logoUrl: v.logoUrl.trim() } : {}),
        },
        settings: {
          ...(this.currentSite()?.settings ?? {}),
          defaultLocale: v.defaultLocale,
          showLanguageSwitcher: v.showLanguageSwitcher,
          ...(v.contactEmail.trim() ? { contactEmail: v.contactEmail.trim() } : { contactEmail: undefined }),
          ...(v.contactPhone.trim() ? { contactPhone: v.contactPhone.trim() } : { contactPhone: undefined }),
          ...(v.footerText.trim() ? { footerText: v.footerText.trim() } : { footerText: undefined }),
        },
      })
      .subscribe({
        next: (updated) => {
          this.currentSite.set(updated);
          this.saving.set(false);
          this.saved.set(true);
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.error.set(this.extractError(err, 'Failed to save site settings.'));
        },
      });
  }

  private extractError(err: unknown, fallback: string): string {
    if (err instanceof HttpErrorResponse) {
      const body = err.error as ApiErrorBody | undefined;
      if (body?.error?.message) return body.error.message;
    }
    return fallback;
  }
}

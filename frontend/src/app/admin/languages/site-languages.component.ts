import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { concatMap, forkJoin, from, toArray } from 'rxjs';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import type {
  ApiErrorBody,
  MenuItem,
  Page,
  Site,
  SiteCategory,
  SiteLocaleDefinition,
  SiteMenu,
} from '../../core/models/cms.models';
import { AuthService } from '../../core/services/auth.service';
import { CmsApiService } from '../../core/services/cms-api.service';
import { StatusBannerComponent } from '../../shared/components/status-banner.component';

const DEFAULT_SUPPORTED_LOCALES: SiteLocaleDefinition[] = [
  { code: 'en', name: 'English', nativeName: 'English', dir: 'ltr' },
  { code: 'bn', name: 'Bangla', nativeName: 'বাংলা', dir: 'ltr' },
];

const QUICK_ADD_LOCALES: readonly SiteLocaleDefinition[] = [
  { code: 'en', name: 'English', nativeName: 'English', dir: 'ltr' },
  { code: 'bn', name: 'Bangla', nativeName: 'বাংলা', dir: 'ltr' },
  { code: 'ar', name: 'Arabic', nativeName: 'العربية', dir: 'rtl' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', dir: 'ltr' },
  { code: 'es', name: 'Spanish', nativeName: 'Español', dir: 'ltr' },
  { code: 'fr', name: 'French', nativeName: 'Français', dir: 'ltr' },
];

@Component({
  selector: 'app-site-languages',
  standalone: true,
  imports: [ReactiveFormsModule, FormsModule, RouterLink, StatusBannerComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
      <div class="section-bar">
        <div>
          <h2 class="section-heading">{{ 'languages.title' | t }}</h2>
          <p class="helper-note">{{ 'languages.subtitle' | t }}</p>
        </div>
        @if (site(); as s) {
          <div class="export-import-bar">
            <button
              class="studio-btn"
              type="button"
              [disabled]="saving()"
              (click)="exportPack()"
            >
              Export All Languages
            </button>
            <button
              class="studio-btn"
              type="button"
              [disabled]="saving()"
              (click)="exportPack(activeEditLocale())"
            >
              Export {{ activeEditLocale().toUpperCase() }}
            </button>
            @if (canEdit()) {
              <label class="studio-btn import-label">
                Import JSON
                <input
                  type="file"
                  accept=".json,application/json"
                  class="sr-file"
                  (change)="onImportFile($event)"
                />
              </label>
            }
          </div>
        }
      </div>

    @if (feedback()) {
      <div class="alert-banner alert-success" role="status" style="margin-bottom: 14px;">
        {{ feedback() }}
      </div>
    }

    <app-status-banner [loading]="loading()" [error]="error()" loadingText="Loading languages…" />

    @if (!loading() && site(); as s) {
      <section class="studio-card block-card" aria-labelledby="enabled-langs-heading">
        <div class="card-head-row">
          <div>
            <h3 id="enabled-langs-heading" class="card-subhead">Site Languages &amp; Default Locale</h3>
            <p class="helper-note">
              Visitors see a language switcher on the live site when 2 or more languages are enabled.
            </p>
          </div>
          @if (canEdit()) {
            <button
              class="studio-btn studio-btn-primary"
              type="button"
              [disabled]="saving()"
              (click)="saveLanguageConfig()"
            >
              {{ saving() ? 'Saving…' : 'Save Language Settings' }}
            </button>
          }
        </div>

        <div class="locale-list">
          @for (loc of supportedLocales(); track loc.code) {
            <div class="locale-chip-card" [class.is-default]="defaultLocale() === loc.code">
              <div>
                <strong>{{ loc.nativeName }}</strong>
                <span class="locale-meta">{{ loc.name }} ({{ loc.code }}, {{ loc.dir || 'ltr' }})</span>
              </div>
              <div class="locale-actions">
                <a
                  class="studio-btn"
                  [href]="'/sites/' + s.slug + '/home?lang=' + loc.code"
                  target="_blank"
                  rel="noopener"
                >
                  Live ↗
                </a>
                @if (defaultLocale() === loc.code) {
                  <span class="badge badge-published">Default</span>
                } @else if (canEdit()) {
                  <button class="studio-btn" type="button" (click)="setDefaultLocale(loc.code)">
                    Set Default
                  </button>
                }
                @if (canEdit() && supportedLocales().length > 1 && defaultLocale() !== loc.code) {
                  <button
                    class="studio-btn studio-btn-danger"
                    type="button"
                    (click)="removeLocale(loc.code)"
                  >
                    Remove
                  </button>
                }
              </div>
            </div>
          }
        </div>

        <label class="switcher-toggle">
          <input
            type="checkbox"
            [disabled]="!canEdit()"
            [ngModel]="showLanguageSwitcher()"
            (ngModelChange)="showLanguageSwitcher.set($event)"
          />
          <span>
            Show language switcher to website visitors (uncheck to lock the live site to the Default language only)
          </span>
        </label>

        @if (canEdit()) {
          <div class="quick-locales">
            <span class="field-label" style="margin: 0;">Quick enable:</span>
            @for (preset of quickPresets(); track preset.code) {
              <button
                type="button"
                class="preset-chip"
                [disabled]="hasLocale(preset.code)"
                (click)="addLocalePreset(preset)"
              >
                {{ hasLocale(preset.code) ? '✓ ' : '+ ' }}{{ preset.nativeName }} ({{ preset.code }})
              </button>
            }
          </div>

          <form class="add-locale-form" [formGroup]="addLocaleForm" (ngSubmit)="addCustomLocale()" novalidate>
            <div class="field-group">
              <label class="field-label" for="loc-code">Code (ISO)</label>
              <input id="loc-code" class="studio-input" type="text" formControlName="code" placeholder="e.g. ar" />
            </div>
            <div class="field-group">
              <label class="field-label" for="loc-name">English name</label>
              <input id="loc-name" class="studio-input" type="text" formControlName="name" placeholder="e.g. Arabic" />
            </div>
            <div class="field-group">
              <label class="field-label" for="loc-native">Native label</label>
              <input id="loc-native" class="studio-input" type="text" formControlName="nativeName" placeholder="e.g. العربية" />
            </div>
            <div class="field-group">
              <label class="field-label" for="loc-dir">Direction</label>
              <select id="loc-dir" class="studio-select" formControlName="dir">
                <option value="ltr">LTR (Left-to-Right)</option>
                <option value="rtl">RTL (Right-to-Left)</option>
              </select>
            </div>
            <div class="submit-wrap">
              <button class="studio-btn" type="submit">+ Add Future Language</button>
            </div>
          </form>
        }
      </section>

      <section class="studio-card block-card" aria-labelledby="tr-target-heading">
        <div class="card-head-row">
          <div>
            <h3 id="tr-target-heading" class="card-subhead">Translate Site, Menus &amp; Categories</h3>
            <p class="helper-note">Pick a language below to manage localized text for visitors.</p>
          </div>
          <div class="lang-tabs" role="tablist" aria-label="Target translation language">
            @for (loc of supportedLocales(); track loc.code) {
              <button
                type="button"
                class="lang-tab"
                [class.active]="activeEditLocale() === loc.code"
                (click)="selectEditLocale(loc.code)"
              >
                {{ loc.nativeName }} ({{ loc.code }})
              </button>
            }
          </div>
        </div>

        <div class="tr-grid">
          <div class="field-group">
            <label class="field-label" for="tr-site-title">
              Site title ({{ activeEditLocale() }})
            </label>
            <input
              id="tr-site-title"
              class="studio-input"
              type="text"
              [(ngModel)]="locSiteTitle"
              [placeholder]="s.title"
            />
          </div>
          <div class="field-group">
            <label class="field-label" for="tr-site-seo-title">
              Default home SEO title ({{ activeEditLocale() }})
            </label>
            <input
              id="tr-site-seo-title"
              class="studio-input"
              type="text"
              [(ngModel)]="locDefaultSeoTitle"
              [placeholder]="s.settings.defaultSeoTitle ?? ''"
            />
          </div>
        </div>
        <div class="tr-grid">
          <div class="field-group">
            <label class="field-label" for="tr-site-footer">
              Footer text ({{ activeEditLocale() }})
            </label>
            <input
              id="tr-site-footer"
              class="studio-input"
              type="text"
              [(ngModel)]="locFooterText"
              [placeholder]="s.settings.footerText ?? ''"
            />
          </div>
          <div class="field-group">
            <label class="field-label" for="tr-site-seo-desc">
              Default meta description ({{ activeEditLocale() }})
            </label>
            <input
              id="tr-site-seo-desc"
              class="studio-input"
              type="text"
              [(ngModel)]="locDefaultSeoDesc"
              [placeholder]="s.settings.defaultSeoDescription ?? ''"
            />
          </div>
        </div>

        @if (menuItemsDraft().length > 0) {
          <h4 class="sub-label">Navigation Menu Labels ({{ activeEditLocale() }})</h4>
          <div class="mini-table">
            @for (item of menuItemsDraft(); track item.id) {
              <div class="mini-row">
                <span class="orig-val">{{ item.label }}</span>
                <input
                  class="studio-input"
                  type="text"
                  [attr.aria-label]="'Menu translation for ' + item.label"
                  [(ngModel)]="menuLabelMap[item.id]"
                  [placeholder]="'Translated label for ' + item.label"
                />
              </div>
            }
          </div>
        }

        @if (categories().length > 0) {
          <h4 class="sub-label">Categories: Names &amp; Descriptions ({{ activeEditLocale() }})</h4>
          <div class="mini-table">
            @for (cat of categories(); track cat.id) {
              <div class="cat-tr-row">
                <span class="orig-val">{{ cat.name }}</span>
                <input
                  class="studio-input"
                  type="text"
                  [attr.aria-label]="'Category name translation for ' + cat.name"
                  [ngModel]="getCatField(cat.id, 'name')"
                  (ngModelChange)="setCatField(cat.id, 'name', $event)"
                  [placeholder]="'Translated name for ' + cat.name"
                />
                <input
                  class="studio-input"
                  type="text"
                  [attr.aria-label]="'Category description translation for ' + cat.name"
                  [ngModel]="getCatField(cat.id, 'description')"
                  (ngModelChange)="setCatField(cat.id, 'description', $event)"
                  [placeholder]="cat.description || 'Translated description (optional)'"
                />
              </div>
            }
          </div>
        }

        @if (canEdit()) {
          <div style="margin-top: 14px; display: flex; justify-content: flex-end;">
            <button
              class="studio-btn studio-btn-primary"
              type="button"
              [disabled]="saving()"
              (click)="saveAllLocalizedMetadata()"
            >
              {{ saving() ? 'Saving…' : 'Save ' + activeEditLocale().toUpperCase() + ' Translations' }}
            </button>
          </div>
        }
      </section>

      <section class="studio-card block-card" aria-labelledby="tr-pages-heading">
        <h3 id="tr-pages-heading" class="card-subhead">
          Translate Pages into {{ activeEditLocale().toUpperCase() }}
        </h3>
        <p class="helper-note" style="margin-bottom: 12px;">
          Open any page in the visual Page Editor with a specific language active to translate headings,
          cake titles, descriptions, and SEO tags.
        </p>

        @for (p of pages(); track p.id) {
          <div class="page-tr-row">
            <div>
              <strong>{{ p.title }}</strong>
              <span class="locale-meta">/{{ p.slug }}</span>
            </div>
            <a
              class="studio-btn studio-btn-primary"
              [routerLink]="['/admin/pages', p.id, 'edit']"
              [queryParams]="{ lang: activeEditLocale() }"
            >
              Edit in {{ activeEditLocale().toUpperCase() }} →
            </a>
          </div>
        }
      </section>
    }
  `,
  styles: [
    `
      .section-bar {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 12px;
        flex-wrap: wrap;
        margin-bottom: 14px;
      }
      .export-import-bar {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
        align-items: center;
      }
      .import-label {
        position: relative;
        overflow: hidden;
        cursor: pointer;
      }
      .sr-file {
        position: absolute;
        inset: 0;
        opacity: 0;
        cursor: pointer;
      }
      .section-heading {
        margin: 0;
        font-size: 16px;
      }
      .block-card {
        margin-bottom: 16px;
      }
      .card-head-row {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 12px;
        flex-wrap: wrap;
        margin-bottom: 14px;
      }
      .card-subhead {
        margin: 0 0 4px;
        font-size: 14px;
        font-weight: 600;
      }
      .locale-list {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        margin-bottom: 14px;
      }
      .locale-chip-card {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 10px 12px;
        border: 1px solid var(--border-hairline);
        border-radius: var(--radius-md);
        background: var(--bg-canvas);
      }
      .locale-chip-card.is-default {
        border-color: var(--accent-primary);
        background: var(--accent-soft);
      }
      .locale-meta {
        margin-left: 6px;
        font-size: 12px;
        color: var(--ink-muted);
      }
      .locale-actions {
        display: flex;
        gap: 6px;
      }
      .switcher-toggle {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 13px;
        font-weight: 500;
        color: var(--ink-secondary);
        margin-bottom: 14px;
        cursor: pointer;
      }
      .quick-locales {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px;
        margin-bottom: 12px;
      }
      .preset-chip {
        border: 1px solid var(--border-strong);
        background: var(--bg-surface);
        color: var(--ink-primary);
        border-radius: 999px;
        padding: 4px 10px;
        font-family: inherit;
        font-size: 12px;
        cursor: pointer;
      }
      .preset-chip:disabled {
        opacity: 0.55;
        cursor: default;
      }
      .add-locale-form {
        display: grid;
        grid-template-columns: 110px 1fr 1fr 160px auto;
        gap: 10px;
        align-items: end;
      }
      .submit-wrap {
        padding-bottom: 14px;
      }
      .lang-tabs {
        display: flex;
        gap: 6px;
        flex-wrap: wrap;
      }
      .lang-tab {
        border: 1px solid var(--border-strong);
        background: var(--bg-surface);
        color: var(--ink-secondary);
        border-radius: 999px;
        padding: 5px 12px;
        font-family: inherit;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
      }
      .lang-tab.active {
        background: var(--accent-primary);
        border-color: var(--accent-primary);
        color: #ffffff;
      }
      .tr-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 12px;
      }
      .sub-label {
        margin: 14px 0 8px;
        font-size: 12px;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: var(--ink-muted);
      }
      .mini-table {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .mini-row {
        display: grid;
        grid-template-columns: 200px 1fr;
        gap: 10px;
        align-items: center;
      }
      .cat-tr-row {
        display: grid;
        grid-template-columns: 180px 1fr 1.4fr;
        gap: 10px;
        align-items: center;
      }
      .orig-val {
        font-size: 13px;
        font-weight: 600;
        color: var(--ink-secondary);
      }
      .page-tr-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
        padding: 10px 0;
        border-top: 1px solid var(--border-hairline);
      }
      @media (max-width: 900px) {
        .add-locale-form,
        .tr-grid,
        .mini-row,
        .cat-tr-row {
          grid-template-columns: 1fr;
        }
        .submit-wrap {
          padding-bottom: 0;
        }
      }
    `,
  ],
})
export class SiteLanguagesComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(CmsApiService);
  private readonly auth = inject(AuthService);
  private readonly i18n = inject(I18nService);

  private siteId = '';

  readonly site = signal<Site | null>(null);
  readonly pages = signal<Page[]>([]);
  readonly menus = signal<SiteMenu[]>([]);
  readonly categories = signal<SiteCategory[]>([]);

  readonly supportedLocales = signal<SiteLocaleDefinition[]>([...DEFAULT_SUPPORTED_LOCALES]);
  readonly defaultLocale = signal('en');
  readonly showLanguageSwitcher = signal(true);
  readonly activeEditLocale = signal('bn');

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly feedback = signal<string | null>(null);

  locSiteTitle = '';
  locFooterText = '';
  locDefaultSeoTitle = '';
  locDefaultSeoDesc = '';
  menuLabelMap: Record<string, string> = {};
  private catTranslationDraft = new Map<string, { name: string; description: string }>();

  readonly quickPresets = computed(() => QUICK_ADD_LOCALES);
  readonly menuItemsDraft = computed<MenuItem[]>(() => this.menus()[0]?.items ?? []);

  readonly canEdit = computed(() => {
    const role = this.auth.user()?.role;
    return role === 'owner' || role === 'editor' || role === 'platform_admin';
  });

  readonly addLocaleForm = this.fb.nonNullable.group({
    code: ['', [Validators.required, Validators.pattern(/^[a-zA-Z]{2,3}$|^[a-zA-Z]{2,3}-[a-zA-Z0-9]{2,4}$/)]],
    name: ['', [Validators.required, Validators.maxLength(60)]],
    nativeName: ['', [Validators.required, Validators.maxLength(60)]],
    dir: ['ltr' as 'ltr' | 'rtl'],
  });

  ngOnInit(): void {
    this.siteId = this.route.parent?.snapshot.paramMap.get('siteId') ?? '';
    if (!this.siteId) {
      this.loading.set(false);
      this.error.set('Missing site identifier.');
      return;
    }

    forkJoin({
      site: this.api.getSite(this.siteId),
      pagesRes: this.api.listPages(this.siteId),
      menus: this.api.listMenus(this.siteId),
      categories: this.api.listCategories(this.siteId),
    }).subscribe({
      next: ({ site, pagesRes, menus, categories }) => {
        this.site.set(site);
        this.pages.set(pagesRes.items);
        this.menus.set(menus);
        this.categories.set(categories);

        const configured = site.settings.supportedLocales;
        const locs =
          configured && configured.length > 0 ? configured : [...DEFAULT_SUPPORTED_LOCALES];
        this.supportedLocales.set(locs);
        this.defaultLocale.set(site.settings.defaultLocale ?? 'en');
        this.showLanguageSwitcher.set(site.settings.showLanguageSwitcher !== false);

        for (const loc of locs) {
          this.i18n.registerLocale(
            { code: loc.code, name: loc.name, nativeName: loc.nativeName, dir: loc.dir ?? 'ltr' },
            {},
          );
        }

        const firstNonDefault = locs.find((l) => l.code !== this.defaultLocale())?.code ?? locs[0].code;
        this.selectEditLocale(firstNonDefault);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.error.set(this.extractError(err, 'Failed to load site languages.'));
      },
    });
  }

  hasLocale(code: string): boolean {
    const clean = code.trim().toLowerCase();
    return this.supportedLocales().some((l) => l.code.toLowerCase() === clean);
  }

  setDefaultLocale(code: string): void {
    this.defaultLocale.set(code);
  }

  removeLocale(code: string): void {
    if (code === this.defaultLocale()) return;
    this.supportedLocales.update((list) => list.filter((l) => l.code !== code));
    if (this.activeEditLocale() === code) {
      this.selectEditLocale(this.defaultLocale());
    }
  }

  addLocalePreset(preset: SiteLocaleDefinition): void {
    if (this.hasLocale(preset.code)) return;
    this.supportedLocales.update((list) => [...list, { ...preset }]);
    this.i18n.registerLocale(
      { code: preset.code, name: preset.name, nativeName: preset.nativeName, dir: preset.dir ?? 'ltr' },
      {},
    );
  }

  addCustomLocale(): void {
    if (this.addLocaleForm.invalid) {
      this.addLocaleForm.markAllAsTouched();
      return;
    }
    const raw = this.addLocaleForm.getRawValue();
    const code = raw.code.trim().toLowerCase();
    if (this.hasLocale(code)) {
      this.error.set(`Language "${code}" is already enabled.`);
      return;
    }
    const nextLoc: SiteLocaleDefinition = {
      code,
      name: raw.name.trim(),
      nativeName: raw.nativeName.trim(),
      dir: raw.dir,
    };
    this.supportedLocales.update((list) => [...list, nextLoc]);
    this.i18n.registerLocale({ ...nextLoc, dir: nextLoc.dir ?? 'ltr' }, {});
    this.addLocaleForm.reset({ code: '', name: '', nativeName: '', dir: 'ltr' });
    this.selectEditLocale(code);
  }

  selectEditLocale(code: string): void {
    this.activeEditLocale.set(code);
    const s = this.site();
    const localizedMap = s?.settings.localizedSettings
      ? new Map(Object.entries(s.settings.localizedSettings))
      : null;
    const locCfg = localizedMap?.get(code);
    this.locSiteTitle = locCfg?.title ?? '';
    this.locFooterText = locCfg?.footerText ?? '';
    this.locDefaultSeoTitle = locCfg?.defaultSeoTitle ?? '';
    this.locDefaultSeoDesc = locCfg?.defaultSeoDescription ?? '';

    const menuEntries: Array<[string, string]> = [];
    const collectMenu = (items: MenuItem[]): void => {
      for (const item of items) {
        const trMap = item.labelTranslations ? new Map(Object.entries(item.labelTranslations)) : null;
        menuEntries.push([item.id, trMap?.get(code) ?? '']);
        if (item.children) collectMenu(item.children);
      }
    };
    collectMenu(this.menuItemsDraft());
    this.menuLabelMap = Object.fromEntries(menuEntries);

    const nextCatDraft = new Map<string, { name: string; description: string }>();
    for (const cat of this.categories()) {
      const trMap = cat.translations ? new Map(Object.entries(cat.translations)) : null;
      const tr = trMap?.get(code);
      nextCatDraft.set(cat.id, {
        name: tr?.name ?? '',
        description: tr?.description ?? '',
      });
    }
    this.catTranslationDraft = nextCatDraft;
  }

  getCatField(catId: string, field: 'name' | 'description'): string {
    const cur = this.catTranslationDraft.get(catId);
    return cur ? (field === 'name' ? cur.name : cur.description) : '';
  }

  setCatField(catId: string, field: 'name' | 'description', value: string): void {
    const cur = this.catTranslationDraft.get(catId) ?? { name: '', description: '' };
    this.catTranslationDraft.set(catId, { ...cur, [field]: value });
  }

  exportPack(locale?: string): void {
    const s = this.site();
    if (!s || typeof this.api.exportSiteLanguages !== 'function') return;

    this.saving.set(true);
    this.error.set(null);
    this.api.exportSiteLanguages(s.id, locale).subscribe({
      next: (pack) => {
        this.saving.set(false);
        const json = JSON.stringify(pack, null, 2);
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = locale
          ? `${s.slug}-language-${locale}.json`
          : `${s.slug}-languages.json`;
        a.click();
        URL.revokeObjectURL(url);
        this.feedback.set(
          locale
            ? `Exported ${locale.toUpperCase()} language pack.`
            : 'Exported all languages pack.',
        );
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.error.set(this.extractError(err, 'Failed to export languages.'));
      },
    });
  }

  onImportFile(event: Event): void {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (!file) return;
    input.value = '';

    void file.text().then((rawText) => {
      try {
        const parsed = JSON.parse(rawText) as Record<string, unknown>;
        this.importLanguagePackData(parsed);
      } catch {
        this.error.set('Invalid JSON language file.');
      }
    });
  }

  importLanguagePackData(parsed: Record<string, unknown>): void {
    const s = this.site();
    if (!s || typeof this.api.importSiteLanguages !== 'function') return;

    this.saving.set(true);
    this.error.set(null);
    this.feedback.set(null);

    this.api.importSiteLanguages(s.id, { ...parsed, publish: true }).subscribe({
      next: (res) => {
        this.saving.set(false);
        this.feedback.set(
          `Imported ${res.localesCount} language(s), ${res.updatedPagesCount} page(s), ${res.updatedCategoriesCount} categories, ${res.importedKeysCount} localization keys.`,
        );
        this.reloadSiteData();
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.error.set(this.extractError(err, 'Failed to import language pack.'));
      },
    });
  }

  private reloadSiteData(): void {
    if (!this.siteId) return;
    forkJoin({
      site: this.api.getSite(this.siteId),
      pages: this.api.listPages(this.siteId),
      menus: this.api.listMenus(this.siteId),
      categories: this.api.listCategories(this.siteId),
    }).subscribe({
      next: ({ site, pages, menus, categories }) => {
        this.site.set(site);
        this.pages.set(pages.items);
        this.menus.set(menus);
        this.categories.set(categories);
        const locs =
          site.settings.supportedLocales && site.settings.supportedLocales.length > 0
            ? site.settings.supportedLocales
            : [...DEFAULT_SUPPORTED_LOCALES];
        this.supportedLocales.set(locs);
        this.defaultLocale.set(site.settings.defaultLocale ?? 'en');
        this.showLanguageSwitcher.set(site.settings.showLanguageSwitcher !== false);
        this.selectEditLocale(this.activeEditLocale());
      },
      error: () => {},
    });
  }

  saveLanguageConfig(): void {
    const s = this.site();
    if (!s) return;
    this.saving.set(true);
    this.error.set(null);
    this.feedback.set(null);

    this.api
      .updateSite(s.id, {
        settings: {
          ...s.settings,
          defaultLocale: this.defaultLocale(),
          showLanguageSwitcher: this.showLanguageSwitcher(),
          supportedLocales: this.supportedLocales(),
        },
      })
      .subscribe({
        next: (updated) => {
          this.site.set(updated);
          this.saving.set(false);
          this.feedback.set('Supported languages & default locale saved.');
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.error.set(this.extractError(err, 'Failed to save language settings.'));
        },
      });
  }

  saveAllLocalizedMetadata(): void {
    const s = this.site();
    if (!s) return;

    const code = this.activeEditLocale();
    this.saving.set(true);
    this.error.set(null);
    this.feedback.set(null);

    const nextLocalized = {
      ...(s.settings.localizedSettings ?? {}),
      [code]: {
        ...(this.locSiteTitle.trim() ? { title: this.locSiteTitle.trim() } : {}),
        ...(this.locFooterText.trim() ? { footerText: this.locFooterText.trim() } : {}),
        ...(this.locDefaultSeoTitle.trim()
          ? { defaultSeoTitle: this.locDefaultSeoTitle.trim() }
          : {}),
        ...(this.locDefaultSeoDesc.trim()
          ? { defaultSeoDescription: this.locDefaultSeoDesc.trim() }
          : {}),
      },
    };

    const requests = [
      this.api.updateSite(s.id, {
        settings: {
          ...s.settings,
          defaultLocale: this.defaultLocale(),
          showLanguageSwitcher: this.showLanguageSwitcher(),
          supportedLocales: this.supportedLocales(),
          localizedSettings: nextLocalized,
        },
      }),
    ];

    const primaryMenu = this.menus()[0];
    if (primaryMenu) {
      const menuInputMap = new Map(Object.entries(this.menuLabelMap));
      const updateMenuRecursive = (items: MenuItem[]): MenuItem[] =>
        items.map((item) => {
          const val = (menuInputMap.get(item.id) ?? '').trim();
          const nextTrMap = new Map(Object.entries(item.labelTranslations ?? {}));
          if (val) nextTrMap.set(code, val);
          else nextTrMap.delete(code);
          const nextTr = Object.fromEntries(nextTrMap);
          return {
            ...item,
            ...(nextTrMap.size > 0
              ? { labelTranslations: nextTr }
              : { labelTranslations: undefined }),
            ...(item.children ? { children: updateMenuRecursive(item.children) } : {}),
          };
        });
      this.api
        .upsertMenu(s.id, { name: primaryMenu.name, items: updateMenuRecursive(primaryMenu.items) })
        .subscribe();
    }

    const catUpdates = this.categories().map((cat) => {
      const draft = this.catTranslationDraft.get(cat.id) ?? { name: '', description: '' };
      const nameVal = draft.name.trim();
      const descVal = draft.description.trim();
      const nextTrMap = new Map(Object.entries(cat.translations ?? {}));
      if (nameVal || descVal) {
        nextTrMap.set(code, {
          ...(nameVal ? { name: nameVal } : {}),
          ...(descVal ? { description: descVal } : {}),
        });
      } else {
        nextTrMap.delete(code);
      }
      return this.api.updateCategory(cat.id, { translations: Object.fromEntries(nextTrMap) });
    });

    forkJoin(requests).subscribe({
      next: ([updatedSite]) => {
        this.site.set(updatedSite);
        if (catUpdates.length > 0) {
          from(catUpdates)
            .pipe(concatMap((obs) => obs), toArray())
            .subscribe({
              next: (updatedCats) => {
                this.categories.set(updatedCats);
                this.saving.set(false);
                this.feedback.set(`Saved all ${code.toUpperCase()} translations.`);
              },
              error: () => {
                this.saving.set(false);
                this.feedback.set(`Saved site ${code.toUpperCase()} settings.`);
              },
            });
        } else {
          this.saving.set(false);
          this.feedback.set(`Saved ${code.toUpperCase()} translations.`);
        }
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.error.set(this.extractError(err, 'Failed to save translations.'));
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

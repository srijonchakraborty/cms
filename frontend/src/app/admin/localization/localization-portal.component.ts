import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { I18nService } from '../../core/i18n/i18n.service';
import type {
  ApiErrorBody,
  LocalizationEntry,
  LocalizationScope,
  Site,
  SiteLocaleDefinition,
} from '../../core/models/cms.models';
import { AuthService } from '../../core/services/auth.service';
import { CmsApiService } from '../../core/services/cms-api.service';
import { StatusBannerComponent } from '../../shared/components/status-banner.component';

const DEFAULT_LOCALES: SiteLocaleDefinition[] = [
  { code: 'en', name: 'English', nativeName: 'English', dir: 'ltr' },
  { code: 'bn', name: 'Bangla', nativeName: 'বাংলা', dir: 'ltr' },
];

type PortalFilter = 'all' | 'pending' | 'published' | 'missing';

@Component({
  selector: 'app-localization-portal',
  standalone: true,
  imports: [FormsModule, StatusBannerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="section-bar">
      <div>
        <h1 class="page-title">Localization Portal</h1>
        <p class="helper-note">
          Manage one key with multiple language values side-by-side, save drafts, and publish
          updates live to both the CMS Control Panel and your Websites.
        </p>
      </div>
      @if (canEdit()) {
        <div class="top-actions">
          <button
            class="studio-btn"
            type="button"
            [disabled]="saving() || entries().length === 0"
            (click)="exportKeysJson()"
          >
            Export JSON
          </button>
          <label class="studio-btn import-label">
            Import JSON
            <input
              type="file"
              accept=".json,application/json"
              class="sr-file"
              (change)="onImportKeysFile($event)"
            />
          </label>
          <button
            class="studio-btn"
            type="button"
            [disabled]="saving()"
            (click)="syncBuiltInKeys()"
          >
            + Sync Built-in {{ activeScope() === 'cms' ? 'CMS' : 'Site' }} Keys
          </button>
          <button
            class="studio-btn studio-btn-primary"
            type="button"
            [disabled]="saving() || pendingCount() === 0"
            (click)="publishAll()"
          >
            Publish All ({{ pendingCount() }})
          </button>
        </div>
      }
    </div>

    @if (feedback()) {
      <div class="alert-banner alert-success" role="status" style="margin-bottom: 14px;">
        {{ feedback() }}
      </div>
    }

    <section class="studio-card toolbar-card" aria-label="Portal scope and filters">
      <div class="toolbar-row">
        @if (!fixedSiteId()) {
          <div class="scope-switch" role="group" aria-label="Localization target scope">
            <button
              type="button"
              class="scope-btn"
              [class.active]="activeScope() === 'cms'"
              (click)="switchScope('cms')"
            >
              CMS Control Panel
            </button>
            <button
              type="button"
              class="scope-btn"
              [class.active]="activeScope() === 'site'"
              (click)="switchScope('site')"
            >
              Websites
            </button>
          </div>
        }

        @if (activeScope() === 'site' && !fixedSiteId()) {
          <div class="site-select-wrap">
            <label class="field-label" for="loc-site-select">Website</label>
            <select
              id="loc-site-select"
              class="studio-select"
              [ngModel]="selectedSiteId()"
              (ngModelChange)="onSiteChange($event)"
            >
              @for (s of sites(); track s.id) {
                <option [value]="s.id">{{ s.title }} (/sites/{{ s.slug }})</option>
              }
            </select>
          </div>
        }

        <div class="search-wrap">
          <label class="field-label" for="loc-search">Search keys or values</label>
          <input
            id="loc-search"
            class="studio-input"
            type="search"
            placeholder="e.g. nav.sites, public.promo, birthday..."
            [ngModel]="searchQuery()"
            (ngModelChange)="searchQuery.set($event)"
          />
        </div>

        <div class="filter-wrap">
          <label class="field-label" for="loc-filter">Status filter</label>
          <select
            id="loc-filter"
            class="studio-select"
            [ngModel]="statusFilter()"
            (ngModelChange)="statusFilter.set($event)"
          >
            <option value="all">All keys ({{ entries().length }})</option>
            <option value="pending">Unpublished changes ({{ pendingCount() }})</option>
            <option value="published">Published</option>
            <option value="missing">Missing translations</option>
          </select>
        </div>
      </div>

      <div class="lang-columns-bar">
        <span class="field-label" style="margin: 0;">Active Languages:</span>
        @for (loc of locales(); track loc.code) {
          <span class="loc-badge">{{ loc.nativeName }} ({{ loc.code }})</span>
        }
        @if (canEdit()) {
          <div class="add-lang-inline">
            <input
              class="studio-input mini-input"
              type="text"
              aria-label="New language code"
              placeholder="Code (e.g. hi)"
              [(ngModel)]="newLangCode"
            />
            <input
              class="studio-input mini-input"
              type="text"
              aria-label="New language label"
              placeholder="Label (e.g. हिन्दी)"
              [(ngModel)]="newLangNative"
            />
            <button class="studio-btn" type="button" (click)="addLanguageColumn()">
              + Language
            </button>
          </div>
        }
      </div>

      @if (activeScope() === 'site' && currentSite(); as cs) {
        <div class="site-lang-control-bar">
          <div class="site-ctrl-item">
            <label class="field-label" for="portal-def-lang">Default live language for {{ cs.title }}</label>
            <select
              id="portal-def-lang"
              class="studio-select"
              [disabled]="!canEdit() || saving()"
              [ngModel]="cs.settings.defaultLocale ?? 'en'"
              (ngModelChange)="updateSiteLanguageControl($event, cs.settings.showLanguageSwitcher !== false)"
            >
              @for (loc of locales(); track loc.code) {
                <option [value]="loc.code">{{ loc.nativeName }} ({{ loc.code }})</option>
              }
            </select>
          </div>
          <label class="site-ctrl-check">
            <input
              type="checkbox"
              [disabled]="!canEdit() || saving()"
              [ngModel]="cs.settings.showLanguageSwitcher !== false"
              (ngModelChange)="updateSiteLanguageControl(cs.settings.defaultLocale ?? 'en', $event)"
            />
            <span>Show language switcher to visitors</span>
          </label>
        </div>
      }
    </section>

    @if (canEdit() && (activeScope() === 'cms' || selectedSiteId())) {
      <section class="studio-card add-key-card" aria-labelledby="new-key-heading">
        <h2 id="new-key-heading" class="card-subhead">Add or Update Key</h2>
        <div class="new-key-meta">
          <div class="field-group">
            <label class="field-label" for="nk-key">Translation key</label>
            <input
              id="nk-key"
              class="studio-input"
              type="text"
              placeholder="e.g. cake.holiday_banner"
              [(ngModel)]="newKey"
            />
          </div>
          <div class="field-group">
            <label class="field-label" for="nk-desc">Context note (optional)</label>
            <input
              id="nk-desc"
              class="studio-input"
              type="text"
              placeholder="Where this label appears"
              [(ngModel)]="newDescription"
            />
          </div>
        </div>

        <div class="lang-inputs-grid">
          @for (loc of locales(); track loc.code) {
            <div class="field-group">
              <label class="field-label" [for]="'nk-val-' + loc.code">
                {{ loc.nativeName }} ({{ loc.code }})
              </label>
              <input
                [id]="'nk-val-' + loc.code"
                class="studio-input"
                type="text"
                [ngModel]="getNewValue(loc.code)"
                (ngModelChange)="setNewValue(loc.code, $event)"
                [placeholder]="'Value in ' + loc.name"
              />
            </div>
          }
        </div>

        <div class="key-actions-end">
          <button
            class="studio-btn"
            type="button"
            [disabled]="saving() || !newKey.trim()"
            (click)="createOrUpdateNewKey(false)"
          >
            Save Draft
          </button>
          <button
            class="studio-btn studio-btn-primary"
            type="button"
            [disabled]="saving() || !newKey.trim()"
            (click)="createOrUpdateNewKey(true)"
          >
            Save &amp; Publish
          </button>
        </div>
      </section>
    }

    <app-status-banner
      [loading]="loading()"
      [error]="error()"
      [empty]="!loading() && !error() && filteredEntries().length === 0"
      loadingText="Loading localization keys…"
      emptyTitle="No localization keys match"
      emptyDescription="Add a key above or click '+ Sync Built-in Keys' to import all UI labels."
    />

    @if (!loading() && filteredEntries().length > 0) {
      <div class="entries-list">
        @for (entry of filteredEntries(); track entry.id) {
          <article class="studio-card entry-card">
            <div class="entry-head">
              <div>
                <div class="entry-key-line">
                  <code class="entry-key">{{ entry.key }}</code>
                  <span
                    class="badge"
                    [class.badge-published]="!hasUnpublishedChanges(entry)"
                    [class.badge-draft]="hasUnpublishedChanges(entry)"
                  >
                    {{ hasUnpublishedChanges(entry) ? 'Draft / Pending' : 'Published' }}
                  </span>
                </div>
                @if (entry.description) {
                  <p class="entry-desc">{{ entry.description }}</p>
                }
              </div>

              @if (canEdit()) {
                <div class="entry-btns">
                  <button
                    class="studio-btn"
                    type="button"
                    [disabled]="saving()"
                    (click)="saveEntry(entry, false)"
                  >
                    Save Draft
                  </button>
                  <button
                    class="studio-btn studio-btn-primary"
                    type="button"
                    [disabled]="saving()"
                    (click)="saveEntry(entry, true)"
                  >
                    Publish
                  </button>
                  <button
                    class="studio-btn studio-btn-danger"
                    type="button"
                    [disabled]="saving()"
                    (click)="deleteEntry(entry)"
                  >
                    Delete
                  </button>
                </div>
              }
            </div>

            <div class="lang-inputs-grid">
              @for (loc of locales(); track loc.code) {
                <div class="field-group" style="margin-bottom: 0;">
                  <label class="field-label" [for]="'val-' + entry.id + '-' + loc.code">
                    {{ loc.nativeName }} ({{ loc.code }})
                  </label>
                  <input
                    [id]="'val-' + entry.id + '-' + loc.code"
                    class="studio-input"
                    type="text"
                    [readonly]="!canEdit()"
                    [ngModel]="getDraftValue(entry.id, loc.code)"
                    (ngModelChange)="setDraftValue(entry.id, loc.code, $event)"
                    [placeholder]="'Enter ' + loc.name + ' value'"
                  />
                  @if (getPublishedValue(entry, loc.code); as pubVal) {
                    <div class="pub-hint">Live: {{ pubVal }}</div>
                  }
                </div>
              }
            </div>
          </article>
        }
      </div>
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
        margin-bottom: 16px;
      }
      .page-title {
        margin: 0;
        font-size: 20px;
        font-weight: 600;
      }
      .top-actions {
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
      .toolbar-card,
      .add-key-card {
        margin-bottom: 16px;
      }
      .toolbar-row {
        display: flex;
        gap: 12px;
        align-items: end;
        flex-wrap: wrap;
      }
      .scope-switch {
        display: inline-flex;
        padding: 3px;
        border-radius: var(--radius-md);
        background: var(--bg-subtle);
        border: 1px solid var(--border-hairline);
      }
      .scope-btn {
        border: 0;
        background: transparent;
        color: var(--ink-secondary);
        font-family: inherit;
        font-size: 13px;
        font-weight: 600;
        padding: 6px 12px;
        border-radius: var(--radius-sm);
        cursor: pointer;
      }
      .scope-btn.active {
        background: var(--bg-surface);
        color: var(--accent-primary);
        box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
      }
      .site-select-wrap,
      .search-wrap,
      .filter-wrap {
        flex: 1;
        min-width: 180px;
      }
      .lang-columns-bar {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px;
        margin-top: 14px;
        padding-top: 12px;
        border-top: 1px solid var(--border-hairline);
      }
      .loc-badge {
        padding: 3px 10px;
        border-radius: 999px;
        background: var(--accent-soft);
        color: var(--accent-primary);
        font-size: 12px;
        font-weight: 600;
      }
      .add-lang-inline {
        display: inline-flex;
        gap: 6px;
        align-items: center;
        margin-left: auto;
        flex-wrap: wrap;
      }
      .site-lang-control-bar {
        display: flex;
        align-items: end;
        gap: 16px;
        flex-wrap: wrap;
        margin-top: 12px;
        padding-top: 12px;
        border-top: 1px solid var(--border-hairline);
      }
      .site-ctrl-item {
        min-width: 240px;
      }
      .site-ctrl-check {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        font-size: 13px;
        font-weight: 500;
        padding-bottom: 8px;
        cursor: pointer;
      }
      .mini-input {
        width: 120px;
        padding: 5px 8px;
        font-size: 12px;
      }
      .card-subhead {
        margin: 0 0 12px;
        font-size: 14px;
        font-weight: 600;
      }
      .new-key-meta {
        display: grid;
        grid-template-columns: 1fr 1.2fr;
        gap: 12px;
      }
      .lang-inputs-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
        gap: 12px;
      }
      .key-actions-end {
        display: flex;
        justify-content: flex-end;
        gap: 8px;
        margin-top: 12px;
      }
      .entries-list {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .entry-head {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 12px;
        flex-wrap: wrap;
        margin-bottom: 12px;
      }
      .entry-key-line {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }
      .entry-key {
        font-family: var(--font-mono);
        font-size: 13px;
        font-weight: 700;
        color: var(--ink-primary);
      }
      .entry-desc {
        margin: 4px 0 0;
        font-size: 12px;
        color: var(--ink-secondary);
      }
      .entry-btns {
        display: flex;
        gap: 6px;
        flex-wrap: wrap;
      }
      .pub-hint {
        margin-top: 4px;
        font-size: 11px;
        color: var(--ink-muted);
      }
      @media (max-width: 768px) {
        .new-key-meta {
          grid-template-columns: 1fr;
        }
        .add-lang-inline {
          margin-left: 0;
        }
      }
    `,
  ],
})
export class LocalizationPortalComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(CmsApiService);
  private readonly auth = inject(AuthService);
  private readonly i18n = inject(I18nService);

  readonly fixedSiteId = signal<string | null>(null);
  readonly activeScope = signal<LocalizationScope>('cms');
  readonly selectedSiteId = signal<string>('');
  readonly sites = signal<Site[]>([]);
  readonly entries = signal<LocalizationEntry[]>([]);
  readonly customLocales = signal<SiteLocaleDefinition[]>([]);

  readonly searchQuery = signal('');
  readonly statusFilter = signal<PortalFilter>('all');

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly feedback = signal<string | null>(null);

  newKey = '';
  newDescription = '';
  newLangCode = '';
  newLangNative = '';

  private readonly newValuesMap = signal<Map<string, string>>(new Map());
  private readonly draftValuesMap = signal<Map<string, Map<string, string>>>(new Map());

  readonly canEdit = computed(() => {
    const role = this.auth.user()?.role;
    return role === 'owner' || role === 'editor' || role === 'platform_admin';
  });

  readonly currentSite = computed<Site | null>(
    () => this.sites().find((s) => s.id === this.selectedSiteId()) ?? null,
  );

  readonly locales = computed<SiteLocaleDefinition[]>(() => {
    const map = new Map<string, SiteLocaleDefinition>();
    for (const d of DEFAULT_LOCALES) map.set(d.code, d);

    if (this.activeScope() === 'site') {
      const site = this.sites().find((s) => s.id === this.selectedSiteId());
      for (const l of site?.settings.supportedLocales ?? []) {
        map.set(l.code, l);
      }
    } else {
      for (const l of this.i18n.availableLocales()) {
        map.set(l.code, l);
      }
    }
    for (const entry of this.entries()) {
      for (const code of Object.keys(entry.values)) {
        if (!map.has(code)) {
          map.set(code, { code, name: code.toUpperCase(), nativeName: code.toUpperCase(), dir: 'ltr' });
        }
      }
    }
    for (const c of this.customLocales()) {
      map.set(c.code, c);
    }
    return [...map.values()];
  });

  readonly pendingCount = computed(
    () => this.entries().filter((e) => this.hasUnpublishedChanges(e)).length,
  );

  readonly filteredEntries = computed<LocalizationEntry[]>(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const filter = this.statusFilter();
    const activeLocs = this.locales().map((l) => l.code);

    return this.entries().filter((entry) => {
      if (filter === 'pending' && !this.hasUnpublishedChanges(entry)) return false;
      if (filter === 'published' && this.hasUnpublishedChanges(entry)) return false;
      if (filter === 'missing') {
        const draftMap = this.draftValuesMap().get(entry.id);
        const missing = activeLocs.some((c) => !(draftMap?.get(c) ?? '').trim());
        if (!missing) return false;
      }
      if (!q) return true;
      const draftVals = [...(this.draftValuesMap().get(entry.id)?.values() ?? [])];
      return (
        entry.key.toLowerCase().includes(q) ||
        entry.description.toLowerCase().includes(q) ||
        draftVals.some((v) => v.toLowerCase().includes(q))
      );
    });
  });

  ngOnInit(): void {
    const parentSiteId = this.route.parent?.snapshot.paramMap.get('siteId');
    if (parentSiteId) {
      this.fixedSiteId.set(parentSiteId);
      this.activeScope.set('site');
      this.selectedSiteId.set(parentSiteId);
    }

    this.api.listSites(1, 50).subscribe({
      next: (res) => {
        this.sites.set(res.items);
        if (!this.selectedSiteId() && res.items[0]) {
          this.selectedSiteId.set(res.items[0].id);
        }
        this.loadEntries();
      },
      error: () => {
        this.loadEntries();
      },
    });
  }

  switchScope(scope: LocalizationScope): void {
    if (this.activeScope() === scope) return;
    this.activeScope.set(scope);
    this.loadEntries();
  }

  onSiteChange(siteId: string): void {
    this.selectedSiteId.set(siteId);
    this.loadEntries();
  }

  addLanguageColumn(): void {
    const code = this.newLangCode.trim().toLowerCase();
    const nativeName = this.newLangNative.trim() || code.toUpperCase();
    if (!/^[a-z]{2,3}$|^[a-z]{2,3}-[a-z0-9]{2,4}$/.test(code)) {
      this.error.set('Enter a valid ISO language code (e.g. ar, hi, es, fr).');
      return;
    }
    this.error.set(null);
    const meta: SiteLocaleDefinition = { code, name: nativeName, nativeName, dir: 'ltr' };
    this.customLocales.update((list) => [...list.filter((l) => l.code !== code), meta]);
    this.i18n.registerLocale({ ...meta, dir: 'ltr' }, {});
    this.newLangCode = '';
    this.newLangNative = '';
  }

  updateSiteLanguageControl(defaultLocale: string, showLanguageSwitcher: boolean): void {
    const cs = this.currentSite();
    if (!cs || typeof this.api.updateSite !== 'function') return;

    this.saving.set(true);
    this.error.set(null);
    this.feedback.set(null);

    this.api
      .updateSite(cs.id, {
        settings: {
          ...cs.settings,
          defaultLocale,
          showLanguageSwitcher,
          supportedLocales: this.locales(),
        },
      })
      .subscribe({
        next: (updated) => {
          this.sites.update((list) => list.map((s) => (s.id === updated.id ? updated : s)));
          this.saving.set(false);
          this.feedback.set(
            `Updated ${updated.title} default language to ${defaultLocale.toUpperCase()}.`,
          );
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.error.set(this.extractError(err, 'Failed to update site language control.'));
        },
      });
  }

  getNewValue(code: string): string {
    return this.newValuesMap().get(code) ?? '';
  }

  setNewValue(code: string, val: string): void {
    this.newValuesMap.update((prev) => {
      const next = new Map(prev);
      next.set(code, val);
      return next;
    });
  }

  getDraftValue(entryId: string, code: string): string {
    return this.draftValuesMap().get(entryId)?.get(code) ?? '';
  }

  setDraftValue(entryId: string, code: string, val: string): void {
    this.draftValuesMap.update((prev) => {
      const next = new Map(prev);
      const inner = new Map(next.get(entryId) ?? []);
      inner.set(code, val);
      next.set(entryId, inner);
      return next;
    });
  }

  getPublishedValue(entry: LocalizationEntry, code: string): string {
    return new Map(Object.entries(entry.publishedValues)).get(code) ?? '';
  }

  hasUnpublishedChanges(entry: LocalizationEntry): boolean {
    if (entry.status !== 'published') return true;
    const draftMap = this.draftValuesMap().get(entry.id) ?? new Map<string, string>();
    const pubMap = new Map(Object.entries(entry.publishedValues));
    const allCodes = new Set([...draftMap.keys(), ...pubMap.keys()]);
    for (const c of allCodes) {
      if ((draftMap.get(c) ?? '').trim() !== (pubMap.get(c) ?? '').trim()) {
        return true;
      }
    }
    return false;
  }

  createOrUpdateNewKey(publish: boolean): void {
    const key = this.newKey.trim();
    if (!key) return;
    const values: Record<string, string> = Object.fromEntries(
      [...this.newValuesMap().entries()]
        .map(([k, v]) => [k, v.trim()] as const)
        .filter(([, v]) => v.length > 0),
    );

    const scope = this.activeScope();
    const siteId = scope === 'site' ? this.selectedSiteId() : null;

    this.saving.set(true);
    this.error.set(null);
    this.feedback.set(null);

    this.api
      .upsertLocalizationEntry({
        scope,
        siteId,
        key,
        description: this.newDescription.trim(),
        values,
        publish,
      })
      .subscribe({
        next: (saved) => {
          this.mergeSavedEntry(saved);
          this.newKey = '';
          this.newDescription = '';
          this.newValuesMap.set(new Map());
          this.saving.set(false);
          this.feedback.set(publish ? `Published key "${saved.key}".` : `Saved draft "${saved.key}".`);
          if (publish && scope === 'cms') this.refreshCmsBundle();
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.error.set(this.extractError(err, 'Failed to save localization key.'));
        },
      });
  }

  saveEntry(entry: LocalizationEntry, publish: boolean): void {
    const draftMap = this.draftValuesMap().get(entry.id) ?? new Map<string, string>();
    const values = Object.fromEntries(
      [...draftMap.entries()].map(([k, v]) => [k, v.trim()]),
    );

    this.saving.set(true);
    this.error.set(null);
    this.feedback.set(null);

    this.api
      .upsertLocalizationEntry({
        scope: entry.scope,
        siteId: entry.siteId,
        key: entry.key,
        description: entry.description,
        values,
        publish,
      })
      .subscribe({
        next: (saved) => {
          this.mergeSavedEntry(saved);
          this.saving.set(false);
          this.feedback.set(publish ? `Published "${saved.key}".` : `Saved draft "${saved.key}".`);
          if (publish && entry.scope === 'cms') this.refreshCmsBundle();
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.error.set(this.extractError(err, 'Failed to update localization key.'));
        },
      });
  }

  publishAll(): void {
    const scope = this.activeScope();
    const siteId = scope === 'site' ? this.selectedSiteId() : undefined;
    this.saving.set(true);
    this.error.set(null);
    this.feedback.set(null);

    this.api.publishLocalizationEntries({ scope, siteId }).subscribe({
      next: (res) => {
        this.saving.set(false);
        this.feedback.set(`Published ${res.publishedCount} localization key(s).`);
        this.loadEntries();
        if (scope === 'cms') this.refreshCmsBundle();
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.error.set(this.extractError(err, 'Failed to publish localization keys.'));
      },
    });
  }

  syncBuiltInKeys(): void {
    const scope = this.activeScope();
    const siteId = scope === 'site' ? this.selectedSiteId() : null;
    if (scope === 'site' && !siteId) return;

    this.saving.set(true);
    this.error.set(null);
    this.feedback.set(null);

    const seedEntries = this.i18n.getBuiltInSeedEntries(scope);
    this.api
      .importLocalizationEntries({
        scope,
        siteId,
        entries: seedEntries,
        publish: true,
        overwriteExisting: false,
      })
      .subscribe({
        next: (res) => {
          this.saving.set(false);
          this.feedback.set(
            `Synced built-in keys (${res.createdCount} added, ${res.updatedCount} checked).`,
          );
          this.loadEntries();
          if (scope === 'cms') this.refreshCmsBundle();
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.error.set(this.extractError(err, 'Failed to import built-in keys.'));
        },
      });
  }

  exportKeysJson(): void {
    const payload = {
      format: 'cms-localization-keys-v1',
      exportedAt: new Date().toISOString(),
      scope: this.activeScope(),
      entries: this.entries().map((e) => ({
        key: e.key,
        description: e.description,
        values: e.values,
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `localization-${this.activeScope()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    this.feedback.set(`Exported ${payload.entries.length} localization key(s).`);
  }

  onImportKeysFile(event: Event): void {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (!file) return;
    input.value = '';

    void file.text().then((raw) => {
      try {
        const parsed = JSON.parse(raw) as {
          entries?: Array<{ key: string; description?: string; values: Record<string, string> }>;
        };
        if (!Array.isArray(parsed.entries) || parsed.entries.length === 0) {
          this.error.set('JSON file must contain a non-empty "entries" array.');
          return;
        }
        this.importKeyEntries(parsed.entries);
      } catch {
        this.error.set('Invalid JSON localization file.');
      }
    });
  }

  importKeyEntries(
    entries: Array<{ key: string; description?: string; values: Record<string, string> }>,
  ): void {
    const scope = this.activeScope();
    const siteId = scope === 'site' ? this.selectedSiteId() : null;
    if (scope === 'site' && !siteId) return;

    this.saving.set(true);
    this.error.set(null);
    this.api
      .importLocalizationEntries({
        scope,
        siteId,
        entries,
        publish: true,
        overwriteExisting: true,
      })
      .subscribe({
        next: (res) => {
          this.saving.set(false);
          this.feedback.set(
            `Imported keys (${res.createdCount} added, ${res.updatedCount} updated & published).`,
          );
          this.loadEntries();
          if (scope === 'cms') this.refreshCmsBundle();
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.error.set(this.extractError(err, 'Failed to import localization keys.'));
        },
      });
  }

  deleteEntry(entry: LocalizationEntry): void {
    this.saving.set(true);
    this.error.set(null);
    this.feedback.set(null);

    this.api.deleteLocalizationEntry(entry.id).subscribe({
      next: () => {
        this.entries.update((list) => list.filter((e) => e.id !== entry.id));
        this.draftValuesMap.update((prev) => {
          const next = new Map(prev);
          next.delete(entry.id);
          return next;
        });
        this.saving.set(false);
        this.feedback.set(`Deleted "${entry.key}".`);
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.error.set(this.extractError(err, 'Failed to delete key.'));
      },
    });
  }

  private loadEntries(): void {
    const scope = this.activeScope();
    const siteId = scope === 'site' ? this.selectedSiteId() : undefined;
    if (scope === 'site' && !siteId) {
      this.entries.set([]);
      this.loading.set(false);
      return;
    }

    this.loading.set(true);
    this.error.set(null);
    this.api.listLocalizationEntries({ scope, siteId }).subscribe({
      next: (list) => {
        this.entries.set(list);
        const drafts = new Map<string, Map<string, string>>();
        for (const item of list) {
          drafts.set(item.id, new Map(Object.entries(item.values)));
        }
        this.draftValuesMap.set(drafts);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.error.set(this.extractError(err, 'Failed to load localization entries.'));
      },
    });
  }

  private mergeSavedEntry(saved: LocalizationEntry): void {
    this.entries.update((list) => {
      const idx = list.findIndex((e) => e.id === saved.id);
      if (idx === -1) return [...list, saved].sort((a, b) => a.key.localeCompare(b.key));
      return list.map((e) => (e.id === saved.id ? saved : e));
    });
    this.draftValuesMap.update((prev) => {
      const next = new Map(prev);
      next.set(saved.id, new Map(Object.entries(saved.values)));
      return next;
    });
  }

  private refreshCmsBundle(): void {
    if (typeof this.api.getPublishedCmsLocalizationBundle !== 'function') return;
    this.api.getPublishedCmsLocalizationBundle().subscribe({
      next: (bundles) => this.i18n.applyRemoteCmsBundles(bundles),
      error: () => {},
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

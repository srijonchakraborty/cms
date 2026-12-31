import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import type { ApiErrorBody, Site } from '../../core/models/cms.models';
import { CmsApiService } from '../../core/services/cms-api.service';
import {
  DEFAULT_THEMES,
  type ThemePreset,
  detectActiveThemeId,
  isHexColorDark,
} from '../../core/themes/theme-presets';
import { StatusBannerComponent } from '../../shared/components/status-banner.component';

@Component({
  selector: 'app-site-themes',
  standalone: true,
  imports: [FormsModule, RouterLink, StatusBannerComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="themes-head">
      <div>
        <h1 class="themes-title">{{ 'themes.title' | t }}</h1>
        <p class="themes-sub">
          {{ 'themes.subtitle' | t }}
        </p>
      </div>

      <div class="themes-controls">
        @if (allSites().length > 1 && !scopedToSite()) {
          <div class="site-select-wrap">
            <label class="sr-only" for="theme-site-select">Select site</label>
            <select
              id="theme-site-select"
              class="studio-select"
              [ngModel]="selectedSiteId()"
              (ngModelChange)="selectSite($event)"
            >
              @for (s of allSites(); track s.id) {
                <option [value]="s.id">{{ s.title }} (/sites/{{ s.slug }})</option>
              }
            </select>
          </div>
        }

        @if (activeSite(); as s) {
          @if (s.isPublished) {
            <a class="studio-btn" [routerLink]="['/sites', s.slug, 'home']" target="_blank">
              {{ 'themes.viewLive' | t }}
            </a>
          }
          <a class="studio-btn" [routerLink]="['/admin/sites', s.id, 'settings']">
            {{ 'themes.customize' | t }}
          </a>
        }
      </div>
    </div>

    @if (feedback()) {
      <div class="alert-banner alert-success" role="status" style="margin-bottom: 16px;">
        {{ feedback() }}
      </div>
    }

    <app-status-banner
      [loading]="loading()"
      [error]="error()"
      [empty]="!loading() && !error() && !activeSite()"
      loadingText="Loading themes…"
      emptyTitle="No site found"
      emptyDescription="Create a site first to choose and activate a theme."
    />

    @if (!loading() && activeSite(); as site) {
      <div class="theme-filter-bar" role="group" aria-label="Filter themes by industry">
        @for (cat of categories; track cat) {
          <button
            type="button"
            class="cat-pill"
            [class.active]="selectedCategory() === cat"
            (click)="selectedCategory.set(cat)"
          >
            {{ cat }}
          </button>
        }
      </div>

      <div class="themes-grid">
        @for (preset of filteredThemes(); track preset.id) {
          <article
            class="studio-card theme-card"
            [class.active-theme]="activeThemeId() === preset.id"
          >
            <!-- Mini storefront preview -->
            <div
              class="theme-preview"
              [style.background-color]="preset.theme.backgroundColor"
              [style.color]="preset.theme.textColor"
              [style.font-family]="preset.theme.fontFamily"
            >
              <div
                class="pv-nav"
                [style.border-color]="isDark(preset) ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)'"
              >
                <span class="pv-brand">
                  <span
                    class="pv-dot"
                    [style.background-color]="preset.theme.primaryColor"
                  ></span>
                  <span>{{ site.title }}</span>
                </span>
                <span class="pv-links">Home • Pages • Contact</span>
              </div>

              <div
                class="pv-hero"
                [style.background-color]="isDark(preset) ? '#131c31' : '#ffffff'"
                [style.border-color]="isDark(preset) ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)'"
              >
                <div class="pv-hero-title">{{ preset.name }}</div>
                <div class="pv-hero-sub">{{ preset.tagline }}</div>
                <span
                  class="pv-cta"
                  [style.background-color]="preset.theme.primaryColor"
                >
                  Explore
                </span>
              </div>

              <div class="pv-cards">
                <div
                  class="pv-card"
                  [style.background-color]="isDark(preset) ? '#131c31' : '#ffffff'"
                  [style.border-color]="isDark(preset) ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)'"
                >
                  <span class="pv-bar" [style.background-color]="preset.theme.primaryColor"></span>
                  <span class="pv-line"></span>
                </div>
                <div
                  class="pv-card"
                  [style.background-color]="isDark(preset) ? '#131c31' : '#ffffff'"
                  [style.border-color]="isDark(preset) ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)'"
                >
                  <span class="pv-bar" [style.background-color]="preset.theme.secondaryColor"></span>
                  <span class="pv-line"></span>
                </div>
                <div
                  class="pv-card"
                  [style.background-color]="isDark(preset) ? '#131c31' : '#ffffff'"
                  [style.border-color]="isDark(preset) ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)'"
                >
                  <span class="pv-bar" [style.background-color]="preset.theme.primaryColor"></span>
                  <span class="pv-line"></span>
                </div>
              </div>
            </div>

            <div class="theme-body">
              <div class="theme-title-row">
                <div>
                  <h2 class="theme-name">{{ preset.name }}</h2>
                  <p class="theme-for">{{ preset.category }} · Best for: {{ preset.bestFor }}</p>
                </div>
                @if (activeThemeId() === preset.id) {
                  <span class="badge badge-published">Active</span>
                }
              </div>

              <p class="theme-desc">{{ preset.description }}</p>

              <div class="theme-footer">
                <div class="swatches" aria-label="Theme color palette">
                  <span class="swatch" [style.background-color]="preset.theme.primaryColor" [title]="preset.theme.primaryColor"></span>
                  <span class="swatch" [style.background-color]="preset.theme.secondaryColor" [title]="preset.theme.secondaryColor"></span>
                  <span class="swatch" [style.background-color]="preset.theme.backgroundColor" [title]="preset.theme.backgroundColor"></span>
                  <span class="swatch" [style.background-color]="preset.theme.textColor" [title]="preset.theme.textColor"></span>
                </div>

                <button
                  class="studio-btn"
                  [class.studio-btn-primary]="activeThemeId() !== preset.id"
                  type="button"
                  [disabled]="savingId() !== null || activeThemeId() === preset.id"
                  (click)="activateTheme(preset)"
                >
                  @if (savingId() === preset.id) {
                    Applying…
                  } @else if (activeThemeId() === preset.id) {
                    Active theme
                  } @else {
                    Activate
                  }
                </button>
              </div>
            </div>
          </article>
        }
      </div>
    }
  `,
  styles: [
    `
      .themes-head {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 16px;
        flex-wrap: wrap;
        margin-bottom: 18px;
      }
      .themes-title {
        margin: 0;
        font-size: 20px;
        font-weight: 600;
      }
      .themes-sub {
        margin: 4px 0 0;
        font-size: 13px;
        color: var(--ink-secondary);
      }
      .themes-controls {
        display: flex;
        gap: 8px;
        align-items: center;
        flex-wrap: wrap;
      }
      .site-select-wrap {
        min-width: 220px;
      }
      .themes-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
        gap: 18px;
      }
      .theme-filter-bar {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-bottom: 16px;
      }
      .cat-pill {
        border: 1px solid var(--border-hairline);
        background: var(--bg-surface);
        color: var(--ink-secondary);
        border-radius: 999px;
        padding: 6px 14px;
        font-family: inherit;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
      }
      .cat-pill.active {
        background: var(--accent-primary);
        border-color: var(--accent-primary);
        color: #ffffff;
      }
      .theme-card {
        padding: 0;
        overflow: hidden;
        display: flex;
        flex-direction: column;
      }
      .theme-card.active-theme {
        border-color: var(--accent-primary);
        box-shadow: 0 0 0 2px rgba(29, 78, 216, 0.14);
      }
      .theme-preview {
        padding: 12px;
        border-bottom: 1px solid var(--border-hairline);
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .pv-nav {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding-bottom: 6px;
        border-bottom: 1px solid transparent;
        font-size: 10px;
        font-weight: 600;
      }
      .pv-brand {
        display: inline-flex;
        align-items: center;
        gap: 5px;
      }
      .pv-dot {
        width: 10px;
        height: 10px;
        border-radius: 999px;
      }
      .pv-links {
        opacity: 0.7;
        font-weight: 500;
      }
      .pv-hero {
        padding: 12px;
        border-radius: 8px;
        border: 1px solid transparent;
      }
      .pv-hero-title {
        font-size: 14px;
        font-weight: 700;
      }
      .pv-hero-sub {
        font-size: 11px;
        opacity: 0.78;
        margin: 2px 0 8px;
      }
      .pv-cta {
        display: inline-block;
        padding: 3px 10px;
        border-radius: 999px;
        color: #ffffff;
        font-size: 10px;
        font-weight: 600;
      }
      .pv-cards {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 6px;
      }
      .pv-card {
        padding: 8px;
        border-radius: 6px;
        border: 1px solid transparent;
        display: flex;
        flex-direction: column;
        gap: 5px;
      }
      .pv-bar {
        display: block;
        height: 16px;
        border-radius: 4px;
        opacity: 0.88;
      }
      .pv-line {
        display: block;
        height: 6px;
        border-radius: 3px;
        background: currentColor;
        opacity: 0.18;
      }
      .theme-body {
        padding: 16px;
        display: flex;
        flex-direction: column;
        gap: 10px;
        flex: 1;
      }
      .theme-title-row {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 10px;
      }
      .theme-name {
        margin: 0;
        font-size: 16px;
        font-weight: 600;
      }
      .theme-for {
        margin: 2px 0 0;
        font-size: 11px;
        font-weight: 600;
        color: var(--accent-primary);
      }
      .theme-desc {
        margin: 0;
        font-size: 13px;
        color: var(--ink-secondary);
        flex: 1;
      }
      .theme-footer {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 10px;
        padding-top: 8px;
        border-top: 1px solid var(--border-hairline);
      }
      .swatches {
        display: flex;
        gap: 6px;
      }
      .swatch {
        width: 18px;
        height: 18px;
        border-radius: 999px;
        border: 1px solid var(--border-strong);
      }
    `,
  ],
})
export class SiteThemesComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(CmsApiService);

  readonly themes = DEFAULT_THEMES;
  readonly categories = [
    'All',
    'Real Estate',
    'Retail & Bakery',
    'Corporate & Editorial',
    'Studio & Tech',
  ] as const;

  readonly selectedCategory = signal<string>('All');
  readonly filteredThemes = computed(() => {
    const cat = this.selectedCategory();
    return cat === 'All' ? this.themes : this.themes.filter((t) => t.category === cat);
  });

  readonly allSites = signal<Site[]>([]);
  readonly selectedSiteId = signal('');
  readonly activeSite = signal<Site | null>(null);
  readonly scopedToSite = signal(false);

  readonly loading = signal(true);
  readonly savingId = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly feedback = signal<string | null>(null);

  readonly activeThemeId = computed(() => detectActiveThemeId(this.activeSite()?.theme));

  ngOnInit(): void {
    const parentSiteId = this.route.parent?.snapshot.paramMap.get('siteId');
    if (parentSiteId) {
      this.scopedToSite.set(true);
      this.selectedSiteId.set(parentSiteId);
      this.loadSite(parentSiteId);
      return;
    }

    this.api.listSites().subscribe({
      next: (res) => {
        this.allSites.set(res.items);
        const first = res.items[0] ?? null;
        this.activeSite.set(first);
        this.selectedSiteId.set(first?.id ?? '');
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.error.set(this.extractError(err, 'Unable to load sites.'));
      },
    });
  }

  selectSite(siteId: string): void {
    this.selectedSiteId.set(siteId);
    const match = this.allSites().find((s) => s.id === siteId) ?? null;
    this.activeSite.set(match);
    this.feedback.set(null);
  }

  isDark(preset: ThemePreset): boolean {
    return isHexColorDark(preset.theme.backgroundColor);
  }

  activateTheme(preset: ThemePreset): void {
    const site = this.activeSite();
    if (!site) return;

    this.savingId.set(preset.id);
    this.error.set(null);
    this.feedback.set(null);

    const nextTheme = {
      ...preset.theme,
      ...(site.theme.logoUrl ? { logoUrl: site.theme.logoUrl } : {}),
    };

    this.api.updateSite(site.id, { theme: nextTheme }).subscribe({
      next: (updated) => {
        this.activeSite.set(updated);
        this.allSites.update((list) => list.map((s) => (s.id === updated.id ? updated : s)));
        this.savingId.set(null);
        this.feedback.set(`Activated "${preset.name}" theme on ${updated.title}.`);
      },
      error: (err: unknown) => {
        this.savingId.set(null);
        this.error.set(this.extractError(err, 'Failed to activate theme.'));
      },
    });
  }

  private loadSite(siteId: string): void {
    this.api.getSite(siteId).subscribe({
      next: (site) => {
        this.activeSite.set(site);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.error.set(this.extractError(err, 'Failed to load site.'));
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

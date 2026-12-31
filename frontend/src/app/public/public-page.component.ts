import { DOCUMENT } from '@angular/common';
import { NgComponentOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { combineLatest, of } from 'rxjs';
import { getBlockComponent } from '../blocks/block-registry';
import { safeHref, safeImageUrl } from '../blocks/safe-url';
import { I18nService } from '../core/i18n/i18n.service';
import type {
  MenuItem,
  PageBlock,
  PublicPagePayload,
  SiteLocaleDefinition,
} from '../core/models/cms.models';
import { CmsApiService } from '../core/services/cms-api.service';
import { resolveSiteThemeTokens } from '../core/themes/theme-presets';
import { StatusBannerComponent } from '../shared/components/status-banner.component';

@Component({
  selector: 'app-public-page',
  standalone: true,
  imports: [NgComponentOutlet, RouterLink, StatusBannerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="public-site"
      [attr.dir]="activeDir()"
      [style.--site-primary]="primaryColor()"
      [style.--site-secondary]="secondaryColor()"
      [style.--site-surface]="surfaceColor()"
      [style.--site-border]="borderColor()"
      [style.--site-ink]="textColor()"
      [style.--site-ink-muted]="mutedColor()"
      [style.--site-header-bg]="headerBgColor()"
      [style.background-color]="bgColor()"
      [style.color]="textColor()"
      [style.font-family]="fontFamily()"
    >
      @if (payload()?.isPreview) {
        <div class="preview-banner" role="status">
          {{ resolvePublicText('public.draftPreview') }}
        </div>
      }

      <app-status-banner
        [loading]="loading()"
        [error]="error()"
        loadingText="Loading page…"
      />

      @if (!loading() && payload(); as data) {
        @if (data.site.settings.contactPhone || data.site.settings.contactEmail) {
          <div class="promo-strip">
            <div class="promo-inner">
              <span>{{ resolvePublicText('public.promo') }}</span>
              <span class="promo-contacts">
                @if (data.site.settings.contactPhone) {
                  <span>{{ resolvePublicText('public.call') }}: {{ data.site.settings.contactPhone }}</span>
                }
                @if (data.site.settings.contactEmail) {
                  <span>{{ resolvePublicText('public.email') }}: {{ data.site.settings.contactEmail }}</span>
                }
              </span>
            </div>
          </div>
        }

        <header class="site-header">
          <div class="site-header-inner">
            <a
              class="site-brand"
              [routerLink]="['/sites', data.site.slug, 'home']"
              [queryParams]="langQueryParams()"
            >
              @if (logoUrl(); as logo) {
                <img class="site-logo" [src]="logo" [alt]="data.site.title" />
              } @else {
                <span class="brand-badge" aria-hidden="true">{{ data.site.title.slice(0, 1) }}</span>
              }
              <span>{{ data.site.title }}</span>
            </a>

            <div class="header-right">
              @if (navItems().length > 0) {
                <nav class="site-nav" aria-label="Site navigation">
                  @for (item of navItems(); track item.id) {
                    @if (item.pageSlug) {
                      <a
                        class="nav-link"
                        [routerLink]="['/sites', data.site.slug, item.pageSlug]"
                        [queryParams]="langQueryParams()"
                      >
                        {{ item.label }}
                      </a>
                    } @else if (item.url) {
                      <a
                        class="nav-link"
                        [href]="safeLink(item.url)"
                        [attr.target]="item.openInNewTab ? '_blank' : null"
                        [attr.rel]="item.openInNewTab ? 'noopener noreferrer' : null"
                      >
                        {{ item.label }}
                      </a>
                    }
                  }
                </nav>
              }

              @if (showLanguageSwitcher()) {
                <div class="public-lang-switch" role="group" aria-label="Site language">
                  @for (loc of supportedLocales(); track loc.code) {
                    <button
                      type="button"
                      class="pub-lang-btn"
                      [class.active]="activeLocale() === loc.code"
                      [attr.aria-pressed]="activeLocale() === loc.code"
                      (click)="switchLanguage(loc.code)"
                    >
                      {{ loc.nativeName }}
                    </button>
                  }
                </div>
              }
            </div>
          </div>
        </header>

        <main class="site-main">
          @for (block of data.page.blocks; track block.id) {
            @if (resolveBlock(block.type); as comp) {
              <ng-container
                *ngComponentOutlet="comp; inputs: blockInputs(block, data.site.slug, !!data.isPreview)"
              />
            }
          }
        </main>

        @if (hasFooterInfo()) {
          <footer class="site-footer">
            <div class="site-footer-inner">
              <div class="footer-brand-col">
                <strong class="footer-title">{{ data.site.title }}</strong>
                @if (data.site.settings.footerText) {
                  <p class="footer-copy">{{ data.site.settings.footerText }}</p>
                }
              </div>

              @if (data.site.settings.contactEmail || data.site.settings.contactPhone) {
                <div class="footer-col">
                  <div class="footer-heading">{{ resolvePublicText('public.contactOrders') }}</div>
                  @if (data.site.settings.contactPhone) {
                    <div>{{ data.site.settings.contactPhone }}</div>
                  }
                  @if (data.site.settings.contactEmail) {
                    <div>{{ data.site.settings.contactEmail }}</div>
                  }
                </div>
              }

              @if (socialEntries().length > 0) {
                <div class="footer-col">
                  <div class="footer-heading">{{ resolvePublicText('public.followUs') }}</div>
                  <div class="footer-socials">
                    @for (soc of socialEntries(); track soc.label) {
                      <a [href]="soc.href" target="_blank" rel="noopener noreferrer">{{ soc.label }}</a>
                    }
                  </div>
                </div>
              }
            </div>
          </footer>
        }
      }
    </div>
  `,
  styles: [
    `
      .public-site {
        min-height: 100vh;
        display: flex;
        flex-direction: column;
      }
      .preview-banner {
        background: #18181b;
        color: #ffffff;
        text-align: center;
        padding: 8px 16px;
        font-size: 12px;
        font-weight: 500;
      }
      .promo-strip {
        background: var(--site-primary, var(--accent-primary));
        color: #ffffff;
        font-size: 12px;
        font-weight: 500;
      }
      .promo-inner {
        max-width: 1120px;
        margin: 0 auto;
        padding: 7px 20px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
        flex-wrap: wrap;
      }
      .promo-contacts {
        display: flex;
        gap: 14px;
        flex-wrap: wrap;
      }
      .site-header {
        position: sticky;
        top: 0;
        z-index: 20;
        border-bottom: 1px solid var(--site-border, rgba(0, 0, 0, 0.08));
        background: var(--site-header-bg, rgba(255, 255, 255, 0.94));
        backdrop-filter: blur(10px);
      }
      .site-header-inner {
        max-width: 1120px;
        margin: 0 auto;
        padding: 14px 20px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        flex-wrap: wrap;
      }
      .site-brand {
        display: inline-flex;
        align-items: center;
        gap: 10px;
        font-size: 18px;
        font-weight: 800;
        letter-spacing: -0.02em;
        color: inherit;
        text-decoration: none;
      }
      .brand-badge {
        width: 32px;
        height: 32px;
        border-radius: 999px;
        background: var(--site-primary, var(--accent-primary));
        color: #ffffff;
        display: grid;
        place-items: center;
        font-size: 15px;
        font-weight: 700;
      }
      .site-logo {
        height: 32px;
        width: auto;
        object-fit: contain;
      }
      .site-nav {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
      }
      .header-right {
        display: flex;
        align-items: center;
        gap: 12px;
        flex-wrap: wrap;
      }
      .public-lang-switch {
        display: inline-flex;
        gap: 4px;
        padding: 3px;
        border-radius: 999px;
        border: 1px solid var(--site-border, rgba(0, 0, 0, 0.12));
        background: var(--site-surface, #ffffff);
      }
      .pub-lang-btn {
        border: 0;
        background: transparent;
        color: var(--site-ink, var(--ink-primary));
        font-family: inherit;
        font-size: 12px;
        font-weight: 600;
        padding: 4px 10px;
        border-radius: 999px;
        cursor: pointer;
      }
      .pub-lang-btn.active {
        background: var(--site-primary, var(--accent-primary));
        color: #ffffff;
      }
      .nav-link {
        color: var(--site-ink, var(--ink-primary));
        font-size: 14px;
        font-weight: 600;
        padding: 7px 14px;
        border-radius: 999px;
        text-decoration: none;
        transition: background-color 0.14s ease, color 0.14s ease;
      }
      .nav-link:hover {
        background: rgba(0, 0, 0, 0.05);
        color: var(--site-primary, var(--accent-primary));
        text-decoration: none;
      }
      .site-main {
        flex: 1;
        max-width: 1120px;
        width: 100%;
        margin: 0 auto;
        padding: 28px 20px 56px;
        display: flex;
        flex-direction: column;
        gap: 32px;
      }
      .site-footer {
        border-top: 1px solid var(--site-border, rgba(0, 0, 0, 0.08));
        background: var(--site-surface, rgba(255, 255, 255, 0.86));
        padding: 32px 20px;
        font-size: 13px;
        color: var(--site-ink-muted, var(--ink-secondary));
      }
      .site-footer-inner {
        max-width: 1120px;
        margin: 0 auto;
        display: grid;
        grid-template-columns: 1.6fr 1fr 1fr;
        gap: 24px;
      }
      .footer-title {
        font-size: 16px;
        color: var(--site-ink, var(--ink-primary));
      }
      .footer-copy {
        margin: 6px 0 0;
        line-height: 1.6;
      }
      .footer-heading {
        font-size: 12px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: var(--site-ink, var(--ink-primary));
        margin-bottom: 8px;
      }
      .footer-socials {
        display: flex;
        gap: 12px;
        flex-wrap: wrap;
      }
      @media (max-width: 768px) {
        .site-footer-inner {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
})
export class PublicPageComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(CmsApiService);
  private readonly i18n = inject(I18nService);
  private readonly titleService = inject(Title);
  private readonly metaService = inject(Meta);
  private readonly document = inject(DOCUMENT);

  readonly payload = signal<PublicPagePayload | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly selectedQueryCategory = signal<string | null>(null);
  readonly requestedLang = signal<string | undefined>(undefined);

  readonly supportedLocales = computed<SiteLocaleDefinition[]>(
    () => this.payload()?.supportedLocales ?? this.payload()?.site.settings.supportedLocales ?? [],
  );
  readonly showLanguageSwitcher = computed<boolean>(
    () =>
      this.supportedLocales().length > 1 &&
      this.payload()?.site.settings.showLanguageSwitcher !== false,
  );
  readonly activeLocale = computed<string>(
    () =>
      this.payload()?.locale ??
      this.requestedLang() ??
      this.payload()?.defaultLocale ??
      this.payload()?.site.settings.defaultLocale ??
      'en',
  );
  readonly activeDir = computed<'ltr' | 'rtl'>(() => {
    const loc = this.activeLocale();
    return this.supportedLocales().find((l) => l.code === loc)?.dir ?? 'ltr';
  });
  readonly langQueryParams = computed<Record<string, string>>(() => {
    const lang = this.requestedLang();
    const empty: Record<string, string> = {};
    return lang ? { lang } : empty;
  });

  readonly themeTokens = computed(() => resolveSiteThemeTokens(this.payload()?.site.theme));
  readonly primaryColor = computed(() => this.themeTokens().primaryColor);
  readonly secondaryColor = computed(() => this.themeTokens().secondaryColor);
  readonly bgColor = computed(() => this.themeTokens().backgroundColor);
  readonly textColor = computed(() => this.themeTokens().textColor);
  readonly surfaceColor = computed(() => this.themeTokens().surfaceColor);
  readonly borderColor = computed(() => this.themeTokens().borderColor);
  readonly mutedColor = computed(() => this.themeTokens().mutedColor);
  readonly headerBgColor = computed(() => this.themeTokens().headerBgColor);
  readonly fontFamily = computed(() => this.themeTokens().fontFamily);
  readonly logoUrl = computed(() => safeImageUrl(this.payload()?.site.theme.logoUrl));
  readonly navItems = computed<MenuItem[]>(() => this.payload()?.menus[0]?.items ?? []);
  readonly socialEntries = computed(() => {
    const links = this.payload()?.site.settings.socialLinks;
    if (!links) return [];
    const entries: Array<{ label: string; href: string }> = [];
    if (links.instagram) entries.push({ label: 'Instagram', href: safeHref(links.instagram) });
    if (links.facebook) entries.push({ label: 'Facebook', href: safeHref(links.facebook) });
    if (links.twitter) entries.push({ label: 'Twitter', href: safeHref(links.twitter) });
    if (links.linkedin) entries.push({ label: 'LinkedIn', href: safeHref(links.linkedin) });
    return entries;
  });
  readonly hasFooterInfo = computed(() => {
    const s = this.payload()?.site.settings;
    return Boolean(
      s?.footerText || s?.contactEmail || s?.contactPhone || this.socialEntries().length > 0,
    );
  });

  ngOnInit(): void {
    const queryParamMap$ =
      this.route.queryParamMap ?? of(this.route.snapshot.queryParamMap);
    combineLatest([this.route.paramMap, queryParamMap$]).subscribe(
      ([params, queryParams]) => {
        const token = queryParams.get('token');
        const lang = queryParams.get('lang')?.trim().toLowerCase() || undefined;
        this.requestedLang.set(lang);
        this.selectedQueryCategory.set(queryParams.get('category'));
        const isPreviewRoute = this.route.snapshot.routeConfig?.path === 'preview';

        if (isPreviewRoute) {
          if (!token) {
            this.loading.set(false);
            this.error.set('Preview token is missing.');
            return;
          }
          this.loadPreview(token, lang);
          return;
        }

        const siteSlug = params.get('slug') ?? '';
        const pageSlug = params.get('pageSlug') ?? 'home';
        this.loadPublishedPage(siteSlug, pageSlug, lang);
      },
    );
  }

  switchLanguage(code: string): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { lang: code },
      queryParamsHandling: 'merge',
    });
  }

  resolveBlock(type: string) {
    return getBlockComponent(type);
  }

  blockInputs(block: PageBlock, siteSlug: string, isPreview: boolean): Record<string, unknown> {
    if (block.type === 'contact_form') {
      return { props: block.props, siteSlug, previewMode: isPreview };
    }
    if (block.type === 'gallery') {
      return {
        props: block.props,
        initialCategory: this.selectedQueryCategory(),
        allLabel: this.resolvePublicText('public.allCategories'),
      };
    }
    return { props: block.props };
  }

  resolvePublicText(key: string): string {
    const locObj = this.payload()?.localization;
    if (locObj) {
      const override = new Map(Object.entries(locObj)).get(key);
      if (typeof override === 'string' && override.trim().length > 0) {
        return override;
      }
    }
    return this.i18n.t(key, this.activeLocale());
  }

  safeLink(url: string): string {
    return safeHref(url);
  }

  private loadPublishedPage(siteSlug: string, pageSlug: string, lang?: string): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.getPublicPage(siteSlug, pageSlug, lang).subscribe({
      next: (data) => {
        this.payload.set(data);
        this.applySeoTags(data);
        this.loading.set(false);
      },
      error: () => {
        this.payload.set(null);
        this.loading.set(false);
        this.error.set('Page not found or not yet published.');
      },
    });
  }

  private loadPreview(token: string, lang?: string): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.getPreviewByToken(token, lang).subscribe({
      next: (data) => {
        const previewData = { ...data, isPreview: true };
        this.payload.set(previewData);
        this.applySeoTags(previewData);
        this.loading.set(false);
      },
      error: () => {
        this.payload.set(null);
        this.loading.set(false);
        this.error.set('Preview link is invalid or expired.');
      },
    });
  }

  private applySeoTags(data: PublicPagePayload): void {
    if (this.document?.documentElement) {
      this.document.documentElement.lang = this.activeLocale();
      this.document.documentElement.dir = this.activeDir();
    }
    const homeDefaultTitle =
      data.page.slug === 'home' ? data.site.settings.defaultSeoTitle?.trim() : '';
    const seoTitle =
      data.page.seoTitle?.trim() || homeDefaultTitle || `${data.page.title} — ${data.site.title}`;
    this.titleService.setTitle(seoTitle);

    const seoDescription =
      data.page.seoDescription?.trim() || data.site.settings.defaultSeoDescription?.trim() || '';
    if (seoDescription) {
      this.metaService.updateTag({ name: 'description', content: seoDescription });
      this.metaService.updateTag({ property: 'og:description', content: seoDescription });
      this.metaService.updateTag({ name: 'twitter:description', content: seoDescription });
    }

    this.metaService.updateTag({ property: 'og:type', content: 'website' });
    this.metaService.updateTag({ property: 'og:title', content: seoTitle });
    this.metaService.updateTag({ name: 'twitter:title', content: seoTitle });

    const seoImage =
      safeImageUrl(data.page.seoImageUrl) ?? safeImageUrl(data.site.settings.defaultSeoImageUrl);
    if (seoImage) {
      this.metaService.updateTag({ property: 'og:image', content: seoImage });
      this.metaService.updateTag({ name: 'twitter:image', content: seoImage });
      this.metaService.updateTag({ name: 'twitter:card', content: 'summary_large_image' });
    } else {
      this.metaService.updateTag({ name: 'twitter:card', content: 'summary' });
    }

    if (data.isPreview || data.site.settings.robotsAllowIndexing === false) {
      this.metaService.updateTag({ name: 'robots', content: 'noindex, nofollow' });
    } else {
      this.metaService.removeTag("name='robots'");
    }

    const safeCanonical = safeImageUrl(data.page.canonicalUrl);
    if (safeCanonical) {
      let link = this.document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
      if (!link) {
        link = this.document.createElement('link');
        link.setAttribute('rel', 'canonical');
        this.document.head.appendChild(link);
      }
      link.setAttribute('href', safeCanonical);
    }

    const safeFavicon = safeImageUrl(data.site.settings.faviconUrl);
    if (safeFavicon) {
      let iconLink = this.document.querySelector('link[rel="icon"]') as HTMLLinkElement | null;
      if (!iconLink) {
        iconLink = this.document.createElement('link');
        iconLink.setAttribute('rel', 'icon');
        this.document.head.appendChild(iconLink);
      }
      iconLink.setAttribute('href', safeFavicon);
    }
  }
}

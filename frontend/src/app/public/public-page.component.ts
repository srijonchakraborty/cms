import { DOCUMENT, NgComponentOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { getBlockComponent } from '../blocks/block-registry';
import { safeHref, safeImageUrl } from '../blocks/safe-url';
import type { MenuItem, PageBlock, PublicPagePayload } from '../core/models/cms.models';
import { CmsApiService } from '../core/services/cms-api.service';
import { isHexColorDark } from '../core/themes/theme-presets';
import { StatusBannerComponent } from '../shared/components/status-banner.component';

@Component({
  selector: 'app-public-page',
  standalone: true,
  imports: [NgComponentOutlet, RouterLink, StatusBannerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="public-site"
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
          Draft Preview — Unpublished changes shown here are not visible to the public.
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
              <span>Freshly baked daily • Click &amp; Collect or Local Delivery</span>
              <span class="promo-contacts">
                @if (data.site.settings.contactPhone) {
                  <span>Call: {{ data.site.settings.contactPhone }}</span>
                }
                @if (data.site.settings.contactEmail) {
                  <span>Email: {{ data.site.settings.contactEmail }}</span>
                }
              </span>
            </div>
          </div>
        }

        <header class="site-header">
          <div class="site-header-inner">
            <a class="site-brand" [routerLink]="['/sites', data.site.slug, 'home']">
              @if (logoUrl(); as logo) {
                <img class="site-logo" [src]="logo" [alt]="data.site.title" />
              } @else {
                <span class="brand-badge" aria-hidden="true">{{ data.site.title.slice(0, 1) }}</span>
              }
              <span>{{ data.site.title }}</span>
            </a>

            @if (navItems().length > 0) {
              <nav class="site-nav" aria-label="Site navigation">
                @for (item of navItems(); track item.id) {
                  @if (item.pageSlug) {
                    <a
                      class="nav-link"
                      [routerLink]="['/sites', data.site.slug, item.pageSlug]"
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
                  <div class="footer-heading">Contact &amp; Orders</div>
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
                  <div class="footer-heading">Follow Us</div>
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
  private readonly api = inject(CmsApiService);
  private readonly titleService = inject(Title);
  private readonly metaService = inject(Meta);
  private readonly document = inject(DOCUMENT);

  readonly payload = signal<PublicPagePayload | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly primaryColor = computed(
    () => this.payload()?.site.theme.primaryColor ?? '#1d4ed8',
  );
  readonly secondaryColor = computed(
    () => this.payload()?.site.theme.secondaryColor ?? '#0f172a',
  );
  readonly bgColor = computed(
    () => this.payload()?.site.theme.backgroundColor ?? '#ffffff',
  );
  readonly textColor = computed(
    () => this.payload()?.site.theme.textColor ?? '#18181b',
  );
  readonly isDark = computed(() => isHexColorDark(this.bgColor()));
  readonly surfaceColor = computed(() => (this.isDark() ? '#131c31' : '#ffffff'));
  readonly borderColor = computed(() =>
    this.isDark() ? 'rgba(255, 255, 255, 0.14)' : 'rgba(0, 0, 0, 0.08)',
  );
  readonly mutedColor = computed(() => (this.isDark() ? '#cbd5e1' : '#52525b'));
  readonly headerBgColor = computed(() =>
    this.isDark() ? 'rgba(11, 17, 32, 0.9)' : 'rgba(255, 255, 255, 0.94)',
  );
  readonly fontFamily = computed(
    () => this.payload()?.site.theme.fontFamily ?? 'Inter, system-ui, sans-serif',
  );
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
    this.route.paramMap.subscribe((params) => {
      const token = this.route.snapshot.queryParamMap.get('token');
      const isPreviewRoute = this.route.snapshot.routeConfig?.path === 'preview';

      if (isPreviewRoute) {
        if (!token) {
          this.loading.set(false);
          this.error.set('Preview token is missing.');
          return;
        }
        this.loadPreview(token);
        return;
      }

      const siteSlug = params.get('slug') ?? '';
      const pageSlug = params.get('pageSlug') ?? 'home';
      this.loadPublishedPage(siteSlug, pageSlug);
    });
  }

  resolveBlock(type: string) {
    return getBlockComponent(type);
  }

  blockInputs(block: PageBlock, siteSlug: string, isPreview: boolean): Record<string, unknown> {
    if (block.type === 'contact_form') {
      return { props: block.props, siteSlug, previewMode: isPreview };
    }
    return { props: block.props };
  }

  safeLink(url: string): string {
    return safeHref(url);
  }

  private loadPublishedPage(siteSlug: string, pageSlug: string): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.getPublicPage(siteSlug, pageSlug).subscribe({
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

  private loadPreview(token: string): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.getPreviewByToken(token).subscribe({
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
    const seoTitle = data.page.seoTitle?.trim() || `${data.page.title} — ${data.site.title}`;
    this.titleService.setTitle(seoTitle);

    if (data.page.seoDescription) {
      this.metaService.updateTag({ name: 'description', content: data.page.seoDescription });
      this.metaService.updateTag({ property: 'og:description', content: data.page.seoDescription });
    }
    this.metaService.updateTag({ property: 'og:title', content: seoTitle });
    if (data.page.seoImageUrl) {
      this.metaService.updateTag({ property: 'og:image', content: data.page.seoImageUrl });
    }
    if (data.isPreview) {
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
  }
}

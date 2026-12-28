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
        <header class="site-header">
          <div class="site-header-inner">
            <a class="site-brand" [routerLink]="['/sites', data.site.slug, 'home']">
              @if (logoUrl(); as logo) {
                <img class="site-logo" [src]="logo" [alt]="data.site.title" />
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

        @if (data.site.settings.footerText) {
          <footer class="site-footer">
            <div class="site-footer-inner">
              <span>{{ data.site.settings.footerText }}</span>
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
      .site-header {
        border-bottom: 1px solid var(--border-hairline);
        background: rgba(255, 255, 255, 0.92);
      }
      .site-header-inner {
        max-width: 1040px;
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
        font-size: 16px;
        font-weight: 700;
        color: inherit;
        text-decoration: none;
      }
      .site-logo {
        height: 28px;
        width: auto;
        object-fit: contain;
      }
      .site-nav {
        display: flex;
        gap: 18px;
        flex-wrap: wrap;
      }
      .nav-link {
        color: var(--ink-secondary);
        font-size: 14px;
        font-weight: 500;
        text-decoration: none;
      }
      .nav-link:hover {
        color: var(--site-primary, var(--accent-primary));
      }
      .site-main {
        flex: 1;
        max-width: 1040px;
        width: 100%;
        margin: 0 auto;
        padding: 28px 20px 48px;
        display: flex;
        flex-direction: column;
        gap: 24px;
      }
      .site-footer {
        border-top: 1px solid var(--border-hairline);
        padding: 18px 20px;
        font-size: 13px;
        color: var(--ink-muted);
      }
      .site-footer-inner {
        max-width: 1040px;
        margin: 0 auto;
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
  readonly bgColor = computed(
    () => this.payload()?.site.theme.backgroundColor ?? '#ffffff',
  );
  readonly textColor = computed(
    () => this.payload()?.site.theme.textColor ?? '#18181b',
  );
  readonly fontFamily = computed(
    () => this.payload()?.site.theme.fontFamily ?? 'Inter, system-ui, sans-serif',
  );
  readonly logoUrl = computed(() => safeImageUrl(this.payload()?.site.theme.logoUrl));
  readonly navItems = computed<MenuItem[]>(() => this.payload()?.menus[0]?.items ?? []);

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

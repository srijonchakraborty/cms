import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { forkJoin } from 'rxjs';
import { environment } from '../../../environments/environment';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import type { ApiErrorBody, MediaItem, Page, Site } from '../../core/models/cms.models';
import { AuthService } from '../../core/services/auth.service';
import { CmsApiService } from '../../core/services/cms-api.service';
import {
  auditPageSeo,
  suggestSeoFromPage,
  type SeoAuditResult,
} from '../../core/utils/seo-audit';
import { SeoPreviewPanelComponent } from '../../shared/components/seo-preview-panel.component';
import { StatusBannerComponent } from '../../shared/components/status-banner.component';
import { MediaPickerModalComponent } from '../pages/media-picker-modal.component';

interface AuditedPageRow {
  page: Page;
  audit: SeoAuditResult;
}

type SeoMediaTarget = { kind: 'site_default' } | { kind: 'page_og' };

@Component({
  selector: 'app-site-seo',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    StatusBannerComponent,
    SeoPreviewPanelComponent,
    MediaPickerModalComponent,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="section-bar">
      <div>
        <h2 class="section-heading">{{ 'seo.title' | t }}</h2>
        <p class="helper-note">
          {{ 'seo.subtitle' | t }}
        </p>
      </div>
      @if (site(); as s) {
        <div class="crawl-links">
          <a class="studio-btn" [href]="sitemapUrl(s.slug)" target="_blank" rel="noopener">
            Sitemap XML ↗
          </a>
          <a class="studio-btn" [href]="robotsUrl(s.slug)" target="_blank" rel="noopener">
            Robots.txt ↗
          </a>
        </div>
      }
    </div>

    @if (feedback()) {
      <div class="alert-banner alert-success" role="status" style="margin-bottom: 14px;">
        {{ feedback() }}
      </div>
    }

    <app-status-banner [loading]="loading()" [error]="error()" loadingText="Loading SEO audit…" />

    @if (!loading() && site(); as s) {
      <section class="studio-card seo-guide-strip" aria-label="What to do for SEO">
        <div class="guide-step">
          <strong>1. Set site defaults</strong>
          <span>Fill in your default home title, meta description &amp; social image below, and keep indexing allowed.</span>
        </div>
        <div class="guide-step">
          <strong>2. Fix each page</strong>
          <span>Click <em>Optimize</em> on any page, use <em>Auto-fill</em> or write custom tags, and follow <em>What to do next</em>.</span>
        </div>
        <div class="guide-step">
          <strong>3. Publish &amp; submit</strong>
          <span>Click <em>Save &amp; Publish SEO</em> so live meta tags update, then submit your <em>Sitemap XML</em> to Google Search Console.</span>
        </div>
      </section>

      <section class="summary-grid" aria-label="Site SEO health summary">
        <div class="studio-card summary-card">
          <span class="summary-label">Average SEO Score</span>
          <strong class="summary-val tabular-nums">{{ averageScore() }} / 100</strong>
        </div>
        <div class="studio-card summary-card">
          <span class="summary-label">Well-Optimized Pages</span>
          <strong class="summary-val tabular-nums">
            {{ optimizedCount() }} / {{ auditedPages().length }}
          </strong>
        </div>
        <div class="studio-card summary-card">
          <span class="summary-label">Search Indexing</span>
          <strong class="summary-val">
            {{ siteForm.controls.robotsAllowIndexing.value ? 'Allowed (Index)' : 'Blocked (Noindex)' }}
          </strong>
        </div>
      </section>

      <form class="studio-card site-seo-card" [formGroup]="siteForm" (ngSubmit)="saveSiteSeo()" novalidate>
        <h3 class="card-subhead">Site-Wide SEO Defaults &amp; Indexing</h3>
        <div class="grid-2">
          <div class="field-group">
            <label class="field-label" for="seo-def-title">
              Default home SEO title ({{ siteForm.controls.defaultSeoTitle.value.length }}/160)
            </label>
            <input
              id="seo-def-title"
              class="studio-input"
              type="text"
              maxlength="160"
              formControlName="defaultSeoTitle"
              placeholder="e.g. Maria Cake — Fresh Cream & Celebration Cakes"
            />
          </div>
          <div class="field-group">
            <label class="field-label" for="seo-def-img">Default social share image (og:image)</label>
            <div class="input-with-btn">
              <input
                id="seo-def-img"
                class="studio-input"
                type="url"
                formControlName="defaultSeoImageUrl"
                placeholder="https://..."
              />
              @if (canEdit()) {
                <button
                  class="studio-btn"
                  type="button"
                  (click)="mediaPickerTarget.set({ kind: 'site_default' })"
                >
                  Media
                </button>
              }
            </div>
          </div>
        </div>

        <div class="field-group">
          <label class="field-label" for="seo-def-desc">
            Default meta description ({{ siteForm.controls.defaultSeoDescription.value.length }}/320)
          </label>
          <textarea
            id="seo-def-desc"
            class="studio-textarea"
            rows="2"
            maxlength="320"
            formControlName="defaultSeoDescription"
            placeholder="Used when an individual page does not have its own meta description."
          ></textarea>
        </div>

        <div class="site-seo-footer">
          <label class="checkbox-row">
            <input type="checkbox" formControlName="robotsAllowIndexing" />
            <span>Allow search engines to index this site (robots.txt &amp; meta robots)</span>
          </label>
          @if (canEdit()) {
            <button class="studio-btn studio-btn-primary" type="submit" [disabled]="saving()">
              {{ saving() ? 'Saving…' : 'Save Site SEO' }}
            </button>
          }
        </div>
      </form>

      <div class="optimizer-layout">
        <section class="studio-card" aria-labelledby="pages-seo-heading">
          <h3 id="pages-seo-heading" class="card-subhead">Page SEO Audit ({{ auditedPages().length }})</h3>

          @for (row of auditedPages(); track row.page.id) {
            <div
              class="page-audit-row"
              [class.selected]="selectedPageId() === row.page.id"
            >
              <div class="page-audit-main">
                <div class="page-audit-title-line">
                  <strong>{{ row.page.title }}</strong>
                  <span class="page-slug">/{{ row.page.slug }}</span>
                  <span
                    class="score-pill"
                    [class.score-good]="row.audit.level === 'good'"
                    [class.score-fair]="row.audit.level === 'fair'"
                    [class.score-poor]="row.audit.level === 'poor'"
                  >
                    {{ row.audit.score }}%
                  </span>
                </div>
                <div class="page-audit-sub">
                  {{ row.audit.effectiveTitle }}
                </div>
              </div>
              <button
                class="studio-btn"
                type="button"
                (click)="selectPage(row.page)"
              >
                {{ selectedPageId() === row.page.id ? 'Editing' : 'Optimize' }}
              </button>
            </div>
          } @empty {
            <p class="helper-note">No pages created yet.</p>
          }
        </section>

        <section class="studio-card" aria-labelledby="page-opt-heading">
          @if (selectedPage(); as sp) {
            <div class="opt-head">
              <div>
                <h3 id="page-opt-heading" class="card-subhead" style="margin: 0;">
                  Optimize: {{ sp.title }}
                </h3>
                <span class="page-slug">/sites/{{ s.slug }}/{{ sp.slug }}</span>
              </div>
              @if (canEdit()) {
                <button class="studio-btn" type="button" (click)="autoFillSelectedPage()">
                  Auto-fill from content
                </button>
              }
            </div>

            <form [formGroup]="pageForm" novalidate style="margin-top: 12px;">
              <div class="field-group">
                <label class="field-label" for="opt-seo-title">
                  SEO Title ({{ pageForm.controls.seoTitle.value.length }}/160)
                </label>
                <input
                  id="opt-seo-title"
                  class="studio-input"
                  type="text"
                  maxlength="160"
                  formControlName="seoTitle"
                  placeholder="Target 30–65 characters"
                />
              </div>
              <div class="field-group">
                <label class="field-label" for="opt-seo-desc">
                  Meta Description ({{ pageForm.controls.seoDescription.value.length }}/320)
                </label>
                <textarea
                  id="opt-seo-desc"
                  class="studio-textarea"
                  rows="3"
                  maxlength="320"
                  formControlName="seoDescription"
                  placeholder="Target 70–160 characters summarizing this page"
                ></textarea>
              </div>
              <div class="field-group">
                <label class="field-label" for="opt-seo-img">Social Share Image (og:image)</label>
                <div class="input-with-btn">
                  <input
                    id="opt-seo-img"
                    class="studio-input"
                    type="url"
                    formControlName="seoImageUrl"
                    placeholder="https://..."
                  />
                  @if (canEdit()) {
                    <button
                      class="studio-btn"
                      type="button"
                      (click)="mediaPickerTarget.set({ kind: 'page_og' })"
                    >
                      Media
                    </button>
                  }
                </div>
              </div>
              <div class="field-group">
                <label class="field-label" for="opt-seo-canon">Canonical URL (optional)</label>
                <input
                  id="opt-seo-canon"
                  class="studio-input"
                  type="url"
                  formControlName="canonicalUrl"
                  placeholder="https://..."
                />
              </div>
            </form>

            @if (selectedPageAudit(); as audit) {
              <app-seo-preview-panel
                [audit]="audit"
                [previewUrl]="pagePreviewUrl(s.slug, sp.slug)"
              />
            }

            @if (canEdit()) {
              <div class="opt-actions">
                <button
                  class="studio-btn"
                  type="button"
                  [disabled]="saving()"
                  (click)="savePageSeo(false)"
                >
                  Save Draft SEO
                </button>
                <button
                  class="studio-btn studio-btn-primary"
                  type="button"
                  [disabled]="saving()"
                  (click)="savePageSeo(true)"
                >
                  Save &amp; Publish SEO
                </button>
              </div>
            }
          } @else {
            <p class="helper-note">Select any page on the left to inspect and optimize its SEO.</p>
          }
        </section>
      </div>
    }

    @if (mediaPickerTarget() && site(); as s) {
      <app-media-picker-modal
        [siteId]="s.id"
        (picked)="onMediaPicked($event)"
        (closed)="mediaPickerTarget.set(null)"
      />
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
      .section-heading {
        margin: 0;
        font-size: 16px;
      }
      .crawl-links {
        display: flex;
        gap: 8px;
      }
      .seo-guide-strip {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
        gap: 12px;
        margin-bottom: 16px;
        padding: 14px 16px;
        background: var(--accent-soft);
        border-color: #bfdbfe;
      }
      .guide-step {
        display: flex;
        flex-direction: column;
        gap: 3px;
        font-size: 12px;
        color: var(--ink-secondary);
      }
      .guide-step strong {
        color: var(--ink-primary);
        font-size: 13px;
      }
      .summary-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
        gap: 12px;
        margin-bottom: 16px;
      }
      .summary-card {
        display: flex;
        flex-direction: column;
        gap: 4px;
        padding: 14px 16px;
      }
      .summary-label {
        font-size: 11px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: var(--ink-muted);
      }
      .summary-val {
        font-size: 18px;
        font-weight: 700;
      }
      .site-seo-card {
        margin-bottom: 16px;
      }
      .card-subhead {
        margin: 0 0 12px;
        font-size: 14px;
        font-weight: 600;
      }
      .grid-2 {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
        gap: 12px;
      }
      .input-with-btn {
        display: flex;
        gap: 6px;
      }
      .input-with-btn .studio-input {
        flex: 1;
        min-width: 0;
      }
      .site-seo-footer {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
        flex-wrap: wrap;
      }
      .checkbox-row {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        font-size: 13px;
        font-weight: 500;
      }
      .optimizer-layout {
        display: grid;
        grid-template-columns: 1.05fr 1fr;
        gap: 16px;
        align-items: start;
      }
      .page-audit-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 10px;
        padding: 10px;
        border-radius: var(--radius-md);
        border: 1px solid var(--border-hairline);
        margin-bottom: 8px;
      }
      .page-audit-row.selected {
        border-color: var(--accent-primary);
        background: var(--accent-soft);
      }
      .page-audit-main {
        min-width: 0;
      }
      .page-audit-title-line {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }
      .page-slug {
        font-family: var(--font-mono);
        font-size: 11px;
        color: var(--ink-muted);
      }
      .page-audit-sub {
        margin-top: 3px;
        font-size: 12px;
        color: var(--ink-secondary);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .score-pill {
        font-size: 11px;
        font-weight: 700;
        padding: 2px 8px;
        border-radius: 999px;
      }
      .score-good {
        background: #dcfce7;
        color: #166534;
      }
      .score-fair {
        background: #fef3c7;
        color: #92400e;
      }
      .score-poor {
        background: #fee2e2;
        color: #991b1b;
      }
      .opt-head {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 10px;
        flex-wrap: wrap;
      }
      .opt-actions {
        display: flex;
        justify-content: flex-end;
        gap: 8px;
        margin-top: 14px;
      }
      @media (max-width: 960px) {
        .optimizer-layout {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
})
export class SiteSeoComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(CmsApiService);
  private readonly auth = inject(AuthService);

  private siteId = '';

  readonly site = signal<Site | null>(null);
  readonly pages = signal<Page[]>([]);
  readonly selectedPageId = signal<string | null>(null);
  readonly mediaPickerTarget = signal<SeoMediaTarget | null>(null);
  readonly pageFormTick = signal(0);

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly feedback = signal<string | null>(null);

  readonly canEdit = computed(() => {
    const role = this.auth.user()?.role;
    return role === 'owner' || role === 'editor' || role === 'platform_admin';
  });

  readonly siteForm = this.fb.nonNullable.group({
    defaultSeoTitle: ['', [Validators.maxLength(160)]],
    defaultSeoDescription: ['', [Validators.maxLength(320)]],
    defaultSeoImageUrl: [''],
    robotsAllowIndexing: [true],
  });

  readonly pageForm = this.fb.nonNullable.group({
    seoTitle: ['', [Validators.maxLength(160)]],
    seoDescription: ['', [Validators.maxLength(320)]],
    seoImageUrl: [''],
    canonicalUrl: [''],
  });

  readonly auditedPages = computed<AuditedPageRow[]>(() => {
    const s = this.site();
    return this.pages().map((page) => ({
      page,
      audit: auditPageSeo({
        pageTitle: page.title,
        pageSlug: page.slug,
        seoTitle: page.seoTitle,
        seoDescription: page.seoDescription,
        seoImageUrl: page.seoImageUrl,
        canonicalUrl: page.canonicalUrl,
        blocks: page.blocks,
        siteTitle: s?.title,
        siteSettings: s?.settings,
      }),
    }));
  });

  readonly averageScore = computed(() => {
    const rows = this.auditedPages();
    if (rows.length === 0) return 0;
    const sum = rows.reduce((acc, r) => acc + r.audit.score, 0);
    return Math.round(sum / rows.length);
  });

  readonly optimizedCount = computed(
    () => this.auditedPages().filter((r) => r.audit.level === 'good').length,
  );

  readonly selectedPage = computed(
    () => this.pages().find((p) => p.id === this.selectedPageId()) ?? null,
  );

  readonly selectedPageAudit = computed<SeoAuditResult | null>(() => {
    this.pageFormTick();
    const sp = this.selectedPage();
    const s = this.site();
    if (!sp) return null;
    const v = this.pageForm.getRawValue();
    return auditPageSeo({
      pageTitle: sp.title,
      pageSlug: sp.slug,
      seoTitle: v.seoTitle,
      seoDescription: v.seoDescription,
      seoImageUrl: v.seoImageUrl,
      canonicalUrl: v.canonicalUrl,
      blocks: sp.blocks,
      siteTitle: s?.title,
      siteSettings: s?.settings,
    });
  });

  ngOnInit(): void {
    this.siteId = this.route.parent?.snapshot.paramMap.get('siteId') ?? '';
    if (!this.siteId) {
      this.loading.set(false);
      this.error.set('Missing site identifier.');
      return;
    }

    this.pageForm.valueChanges.subscribe(() => {
      this.pageFormTick.update((n) => n + 1);
    });

    forkJoin({
      site: this.api.getSite(this.siteId),
      pagesRes: this.api.listPages(this.siteId),
    }).subscribe({
      next: ({ site, pagesRes }) => {
        this.site.set(site);
        this.siteForm.patchValue({
          defaultSeoTitle: site.settings.defaultSeoTitle ?? '',
          defaultSeoDescription: site.settings.defaultSeoDescription ?? '',
          defaultSeoImageUrl: site.settings.defaultSeoImageUrl ?? '',
          robotsAllowIndexing: site.settings.robotsAllowIndexing !== false,
        });
        this.pages.set(pagesRes.items);
        if (pagesRes.items[0]) {
          this.selectPage(pagesRes.items[0]);
        }
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.error.set(this.extractError(err, 'Failed to load SEO data.'));
      },
    });
  }

  sitemapUrl(siteSlug: string): string {
    return `${environment.apiBaseUrl}/public/sites/${siteSlug}/sitemap.xml`;
  }

  robotsUrl(siteSlug: string): string {
    return `${environment.apiBaseUrl}/public/sites/${siteSlug}/robots.txt`;
  }

  pagePreviewUrl(siteSlug: string, pageSlug: string): string {
    return `https://yoursite.com/sites/${siteSlug}/${pageSlug}`;
  }

  selectPage(page: Page): void {
    this.selectedPageId.set(page.id);
    this.pageForm.patchValue({
      seoTitle: page.seoTitle ?? '',
      seoDescription: page.seoDescription ?? '',
      seoImageUrl: page.seoImageUrl ?? '',
      canonicalUrl: page.canonicalUrl ?? '',
    });
    this.pageFormTick.update((n) => n + 1);
  }

  autoFillSelectedPage(): void {
    const sp = this.selectedPage();
    if (!sp) return;
    const suggestion = suggestSeoFromPage({
      pageTitle: sp.title,
      siteTitle: this.site()?.title,
      blocks: sp.blocks,
    });
    const cur = this.pageForm.getRawValue();
    this.pageForm.patchValue({
      seoTitle: cur.seoTitle.trim() ? cur.seoTitle : suggestion.seoTitle,
      seoDescription: cur.seoDescription.trim() ? cur.seoDescription : suggestion.seoDescription,
      seoImageUrl: cur.seoImageUrl.trim() ? cur.seoImageUrl : suggestion.seoImageUrl,
    });
    this.pageFormTick.update((n) => n + 1);
  }

  saveSiteSeo(): void {
    const current = this.site();
    if (!current || this.siteForm.invalid) return;

    const v = this.siteForm.getRawValue();
    this.saving.set(true);
    this.error.set(null);
    this.feedback.set(null);

    const nextSettings = {
      ...current.settings,
      robotsAllowIndexing: v.robotsAllowIndexing,
      ...(v.defaultSeoTitle.trim()
        ? { defaultSeoTitle: v.defaultSeoTitle.trim() }
        : { defaultSeoTitle: undefined }),
      ...(v.defaultSeoDescription.trim()
        ? { defaultSeoDescription: v.defaultSeoDescription.trim() }
        : { defaultSeoDescription: undefined }),
      ...(v.defaultSeoImageUrl.trim()
        ? { defaultSeoImageUrl: v.defaultSeoImageUrl.trim() }
        : { defaultSeoImageUrl: undefined }),
    };

    this.api.updateSite(current.id, { settings: nextSettings }).subscribe({
      next: (updated) => {
        this.site.set(updated);
        this.saving.set(false);
        this.feedback.set('Site-wide SEO defaults saved.');
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.error.set(this.extractError(err, 'Failed to save site SEO settings.'));
      },
    });
  }

  savePageSeo(publishAfterSave: boolean): void {
    const sp = this.selectedPage();
    if (!sp || this.pageForm.invalid) return;

    const v = this.pageForm.getRawValue();
    this.saving.set(true);
    this.error.set(null);
    this.feedback.set(null);

    this.api
      .updatePage(sp.id, {
        seoTitle: v.seoTitle.trim() || null,
        seoDescription: v.seoDescription.trim() || null,
        seoImageUrl: v.seoImageUrl.trim() || null,
        canonicalUrl: v.canonicalUrl.trim() || null,
      })
      .subscribe({
        next: (updated) => {
          this.pages.update((list) => list.map((p) => (p.id === updated.id ? updated : p)));
          if (publishAfterSave) {
            this.api.publishPage(updated.id).subscribe({
              next: (published) => {
                this.pages.update((list) =>
                  list.map((p) => (p.id === published.id ? published : p)),
                );
                this.saving.set(false);
                this.feedback.set(`SEO saved & published for "${published.title}".`);
              },
              error: (err: unknown) => {
                this.saving.set(false);
                this.error.set(this.extractError(err, 'SEO saved, but publish failed.'));
              },
            });
          } else {
            this.saving.set(false);
            this.feedback.set(`Draft SEO saved for "${updated.title}".`);
          }
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.error.set(this.extractError(err, 'Failed to save page SEO.'));
        },
      });
  }

  onMediaPicked(item: MediaItem): void {
    const target = this.mediaPickerTarget();
    this.mediaPickerTarget.set(null);
    if (!target) return;

    if (target.kind === 'site_default') {
      this.siteForm.controls.defaultSeoImageUrl.setValue(item.url);
    } else if (target.kind === 'page_og') {
      this.pageForm.controls.seoImageUrl.setValue(item.url);
      this.pageFormTick.update((n) => n + 1);
    }
  }

  private extractError(err: unknown, fallback: string): string {
    if (err instanceof HttpErrorResponse) {
      const body = err.error as ApiErrorBody | undefined;
      if (body?.error?.message) return body.error.message;
    }
    return fallback;
  }
}

import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FacebookPostBlockComponent } from '../../blocks/facebook-post-block.component';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import type { ApiErrorBody, MediaItem, Page, PageBlock, Site } from '../../core/models/cms.models';
import { AuthService } from '../../core/services/auth.service';
import { CmsApiService } from '../../core/services/cms-api.service';
import { StatusBannerComponent } from '../../shared/components/status-banner.component';
import { MediaPickerModalComponent } from '../pages/media-picker-modal.component';

interface ExistingFbPostItem {
  pageId: string;
  pageTitle: string;
  pageSlug: string;
  pageStatus: string;
  block: PageBlock;
}

@Component({
  selector: 'app-site-facebook-posts',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    StatusBannerComponent,
    FacebookPostBlockComponent,
    MediaPickerModalComponent,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="fb-head">
      <div>
        <h2 style="margin: 0; font-size: 18px;">{{ 'fb.title' | t }}</h2>
        <p style="margin: 4px 0 0; font-size: 13px; color: var(--ink-secondary);">
          {{ 'fb.subtitle' | t }}
        </p>
      </div>
    </div>

    @if (feedback()) {
      <div class="alert-banner alert-success" role="status" style="margin-bottom: 14px;">
        {{ feedback() }}
      </div>
    }
    @if (previewNotice()) {
      <div class="alert-banner" style="margin-bottom: 14px; background: var(--accent-soft); border: 1px solid #bfdbfe;" role="status">
        {{ previewNotice() }}
      </div>
    }
    @if (error()) {
      <div class="alert-banner alert-error" role="alert" style="margin-bottom: 14px;">
        {{ error() }}
      </div>
    }

    <app-status-banner [loading]="loading()" loadingText="Loading pages…" />

    @if (!loading()) {
      <div class="fb-layout">
        <section class="studio-card">
          <h3 style="margin: 0 0 12px; font-size: 15px;">{{ 'fb.detailsHeading' | t }}</h3>

          <form [formGroup]="form" (ngSubmit)="publishPost()" novalidate>
            <div class="field-group">
              <label class="field-label" for="fb-page">Publish on Page</label>
              <select id="fb-page" class="studio-select" formControlName="pageId">
                @for (p of pages(); track p.id) {
                  <option [value]="p.id">{{ p.title }} (/{{ p.slug }})</option>
                }
              </select>
            </div>

            <div class="field-group">
              <label class="field-label" for="fb-url">Facebook Post URL</label>
              <div class="input-with-btn">
                <input
                  id="fb-url"
                  class="studio-input"
                  type="url"
                  formControlName="postUrl"
                  placeholder="https://www.facebook.com/..."
                />
                <button
                  class="studio-btn"
                  type="button"
                  [disabled]="fetchingPreview()"
                  (click)="fetchPreview()"
                >
                  {{ fetchingPreview() ? 'Fetching…' : 'Fetch Details' }}
                </button>
              </div>
            </div>

            <div class="two-col">
              <div class="field-group">
                <label class="field-label" for="fb-heading">Section Heading (optional)</label>
                <input id="fb-heading" class="studio-input" type="text" formControlName="heading" placeholder="Latest from Facebook" />
              </div>
              <div class="field-group">
                <label class="field-label" for="fb-author">Page / Author Name</label>
                <input id="fb-author" class="studio-input" type="text" formControlName="authorName" />
              </div>
            </div>

            <div class="field-group">
              <label class="field-label" for="fb-caption">Post Caption / Message</label>
              <textarea
                id="fb-caption"
                class="studio-textarea"
                rows="4"
                formControlName="caption"
                placeholder="Paste your Facebook post text or announcement here..."
              ></textarea>
            </div>

            <div class="field-group">
              <label class="field-label" for="fb-img">Photo URL (optional)</label>
              <div class="input-with-btn">
                <input
                  id="fb-img"
                  class="studio-input"
                  type="url"
                  formControlName="imageUrl"
                  placeholder="https://... or choose from Media Library"
                />
                <button class="studio-btn" type="button" (click)="mediaPickerOpen.set(true)">
                  Media
                </button>
              </div>
            </div>

            <div class="two-col">
              <div class="field-group">
                <label class="field-label" for="fb-date">Date Label</label>
                <input id="fb-date" class="studio-input" type="text" formControlName="publishedDate" placeholder="Today" />
              </div>
              <div class="field-group">
                <label class="field-label" for="fb-cta">Button Text</label>
                <input id="fb-cta" class="studio-input" type="text" formControlName="ctaLabel" placeholder="View on Facebook" />
              </div>
            </div>

            <div class="two-col">
              <div class="field-group">
                <label class="field-label" for="fb-pos">Placement on Page</label>
                <select id="fb-pos" class="studio-select" formControlName="position">
                  <option value="after_hero">After Top Banner (Recommended)</option>
                  <option value="top">Top of Page</option>
                  <option value="bottom">Bottom of Page</option>
                </select>
              </div>
              <div class="field-group">
                <label class="field-label" for="fb-style">Card Style</label>
                <select id="fb-style" class="studio-select" formControlName="displayStyle">
                  <option value="card">Standard Card</option>
                  <option value="featured">Featured Highlight</option>
                </select>
              </div>
            </div>

            <label class="checkbox-row">
              <input type="checkbox" formControlName="publishNow" />
              <span>Make page live on website right away</span>
            </label>

            @if (canEdit()) {
              <button
                class="studio-btn studio-btn-primary"
                type="submit"
                [disabled]="publishing() || pages().length === 0"
              >
                {{ publishing() ? 'Publishing…' : 'Publish FB Post to Website' }}
              </button>
            }
          </form>
        </section>

        <section class="studio-card">
          <h3 style="margin: 0 0 12px; font-size: 15px;">Live Preview</h3>
          <app-facebook-post-block [props]="previewProps()" />
        </section>
      </div>

      <section class="studio-card" style="margin-top: 18px;">
        <h3 style="margin: 0 0 12px; font-size: 15px;">Published Facebook Posts on This Website ({{ existingPosts().length }})</h3>
        @for (item of existingPosts(); track item.block.id) {
          <div class="existing-row">
            <div>
              <strong>{{ item.pageTitle }}</strong>
              <span class="badge" [class.badge-published]="item.pageStatus === 'published'" [class.badge-draft]="item.pageStatus !== 'published'" style="margin-left: 8px;">
                {{ item.pageStatus }}
              </span>
              <p class="existing-caption">{{ asText(item.block.props['caption']) }}</p>
            </div>
            <div class="existing-actions">
              <a class="studio-btn" [routerLink]="['/admin/pages', item.pageId, 'edit']">
                Edit in Page Editor
              </a>
              @if (site(); as s) {
                @if (item.pageStatus === 'published') {
                  <a class="studio-btn" [routerLink]="['/sites', s.slug, item.pageSlug]" target="_blank">
                    View Live ↗
                  </a>
                }
              }
            </div>
          </div>
        } @empty {
          <p style="font-size: 13px; color: var(--ink-muted); margin: 0;">
            No Facebook posts added to pages yet. Use the form above to publish your first post!
          </p>
        }
      </section>
    }

    @if (mediaPickerOpen() && siteId()) {
      <app-media-picker-modal
        [siteId]="siteId()"
        (picked)="onMediaPicked($event)"
        (closed)="mediaPickerOpen.set(false)"
      />
    }
  `,
  styles: [
    `
      .fb-head {
        margin-bottom: 16px;
      }
      .fb-layout {
        display: grid;
        grid-template-columns: minmax(300px, 1.15fr) minmax(280px, 0.85fr);
        gap: 16px;
        align-items: start;
      }
      @media (max-width: 900px) {
        .fb-layout {
          grid-template-columns: 1fr;
        }
      }
      .two-col {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 10px;
      }
      .input-with-btn {
        display: flex;
        gap: 6px;
      }
      .input-with-btn .studio-input {
        flex: 1;
        min-width: 0;
      }
      .checkbox-row {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 13px;
        margin: 6px 0 14px;
        cursor: pointer;
      }
      .existing-row {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 12px;
        flex-wrap: wrap;
        padding: 12px 0;
        border-top: 1px solid var(--border-hairline);
        font-size: 13px;
      }
      .existing-caption {
        margin: 6px 0 0;
        font-size: 12px;
        color: var(--ink-secondary);
        max-width: 640px;
      }
      .existing-actions {
        display: flex;
        gap: 8px;
      }
    `,
  ],
})
export class SiteFacebookPostsComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(CmsApiService);
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);

  readonly siteId = signal('');
  readonly site = signal<Site | null>(null);
  readonly pages = signal<Page[]>([]);
  readonly loading = signal(true);
  readonly fetchingPreview = signal(false);
  readonly publishing = signal(false);
  readonly mediaPickerOpen = signal(false);
  readonly feedback = signal<string | null>(null);
  readonly previewNotice = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    pageId: ['', [Validators.required]],
    heading: ['Latest from Facebook'],
    authorName: ['', [Validators.required, Validators.maxLength(120)]],
    postUrl: ['https://www.facebook.com/', [Validators.required]],
    publishedDate: ['Today'],
    caption: ['', [Validators.required, Validators.maxLength(4000)]],
    imageUrl: [''],
    ctaLabel: ['View on Facebook'],
    displayStyle: ['card' as 'card' | 'featured'],
    position: ['after_hero' as 'top' | 'after_hero' | 'bottom'],
    publishNow: [true],
  });

  readonly existingPosts = computed<ExistingFbPostItem[]>(() => {
    const out: ExistingFbPostItem[] = [];
    for (const p of this.pages()) {
      for (const b of p.blocks) {
        if (b.type === 'facebook_post') {
          out.push({
            pageId: p.id,
            pageTitle: p.title,
            pageSlug: p.slug,
            pageStatus: p.status,
            block: b,
          });
        }
      }
    }
    return out;
  });

  ngOnInit(): void {
    const id = this.route.parent?.snapshot.paramMap.get('siteId') ?? '';
    this.siteId.set(id);
    if (!id) {
      this.loading.set(false);
      return;
    }

    this.api.getSite(id).subscribe({
      next: (s) => {
        this.site.set(s);
        if (!this.form.controls.authorName.value) {
          this.form.controls.authorName.setValue(s.title);
        }
        if (s.settings.socialLinks?.facebook) {
          this.form.controls.postUrl.setValue(s.settings.socialLinks.facebook);
        }
      },
      error: () => {},
    });

    this.api.listPages(id).subscribe({
      next: (res) => {
        this.pages.set(res.items);
        const home = res.items.find((p) => p.slug === 'home') ?? res.items[0];
        if (home) {
          this.form.controls.pageId.setValue(home.id);
        }
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.error.set('Could not load pages for this site.');
      },
    });
  }

  canEdit(): boolean {
    const role = this.auth.user()?.role;
    return role === 'owner' || role === 'editor' || role === 'platform_admin';
  }

  previewProps(): Record<string, unknown> {
    const v = this.form.getRawValue();
    return {
      heading: v.heading,
      authorName: v.authorName || this.site()?.title || 'Your Page',
      postUrl: v.postUrl,
      publishedDate: v.publishedDate,
      caption: v.caption || 'Your Facebook post caption preview will appear here.',
      ...(v.imageUrl.trim() ? { imageUrl: v.imageUrl.trim() } : {}),
      ctaLabel: v.ctaLabel || 'View on Facebook',
      displayStyle: v.displayStyle,
    };
  }

  fetchPreview(): void {
    const url = this.form.controls.postUrl.value.trim();
    if (!url || !this.siteId()) return;
    this.fetchingPreview.set(true);
    this.error.set(null);
    this.previewNotice.set(null);

    this.api.previewFacebookPost(this.siteId(), url).subscribe({
      next: (preview) => {
        this.fetchingPreview.set(false);
        if (preview.fetched) {
          if (preview.authorName) this.form.controls.authorName.setValue(preview.authorName);
          if (preview.caption) this.form.controls.caption.setValue(preview.caption);
          if (preview.imageUrl) this.form.controls.imageUrl.setValue(preview.imageUrl);
          this.previewNotice.set('Fetched post preview details from Facebook.');
        } else {
          this.previewNotice.set(
            preview.message ??
              'Facebook restricted auto-preview — enter your caption and choose a photo below.',
          );
        }
      },
      error: (err: unknown) => {
        this.fetchingPreview.set(false);
        this.error.set(this.extractError(err, 'Enter a valid Facebook URL (facebook.com / fb.com).'));
      },
    });
  }

  onMediaPicked(item: MediaItem): void {
    this.mediaPickerOpen.set(false);
    this.form.controls.imageUrl.setValue(item.url);
  }

  publishPost(): void {
    if (this.form.invalid || !this.siteId()) {
      this.error.set('Select a page, enter a valid Facebook URL, author name, and post caption.');
      return;
    }

    const v = this.form.getRawValue();
    this.publishing.set(true);
    this.error.set(null);
    this.feedback.set(null);

    this.api
      .publishFacebookPost(this.siteId(), {
        pageId: v.pageId,
        ...(v.heading.trim() ? { heading: v.heading.trim() } : {}),
        authorName: v.authorName.trim(),
        postUrl: v.postUrl.trim(),
        ...(v.publishedDate.trim() ? { publishedDate: v.publishedDate.trim() } : {}),
        caption: v.caption.trim(),
        ...(v.imageUrl.trim() ? { imageUrl: v.imageUrl.trim() } : {}),
        ...(v.ctaLabel.trim() ? { ctaLabel: v.ctaLabel.trim() } : {}),
        displayStyle: v.displayStyle,
        position: v.position,
        publishNow: v.publishNow,
      })
      .subscribe({
        next: (res) => {
          this.publishing.set(false);
          this.pages.update((list) =>
            list.map((p) => (p.id === res.page.id ? res.page : p)),
          );
          this.feedback.set(
            v.publishNow
              ? `Facebook post published live on "${res.page.title}".`
              : `Facebook post saved as draft on "${res.page.title}".`,
          );
        },
        error: (err: unknown) => {
          this.publishing.set(false);
          this.error.set(this.extractError(err, 'Could not publish Facebook post.'));
        },
      });
  }

  asText(val: unknown): string {
    return typeof val === 'string' ? val : '';
  }

  private extractError(err: unknown, fallback: string): string {
    if (err instanceof HttpErrorResponse) {
      const body = err.error as ApiErrorBody | undefined;
      if (body?.error?.message) return body.error.message;
    }
    return fallback;
  }
}

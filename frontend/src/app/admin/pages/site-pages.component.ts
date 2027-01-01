import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import type { ApiErrorBody, Page, SiteLocaleDefinition } from '../../core/models/cms.models';
import { CmsApiService } from '../../core/services/cms-api.service';
import { toUrlSlug } from '../../core/utils/slugify';
import { StatusBannerComponent } from '../../shared/components/status-banner.component';

@Component({
  selector: 'app-site-pages',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, StatusBannerComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="section-bar">
      <div>
        <h2 class="section-heading">{{ 'pages.title' | t }}</h2>
        <p class="helper-note">{{ 'pages.subtitle' | t }}</p>
      </div>
      <button class="studio-btn studio-btn-primary" type="button" (click)="showNew.set(!showNew())">
        {{ showNew() ? ('common.cancel' | t) : ('pages.newBtn' | t) }}
      </button>
    </div>

    @if (showNew()) {
      <form class="studio-card create-box" [formGroup]="form" (ngSubmit)="createPage()" novalidate>
        <div class="create-grid">
          <div class="field-group">
            <label class="field-label" for="page-title">Page name</label>
            <input
              id="page-title"
              class="studio-input"
              type="text"
              formControlName="title"
              placeholder="e.g. Our Cakes"
              (input)="onTitleInput()"
            />
          </div>
          <div class="field-group">
            <label class="field-label" for="page-slug">Page web address (auto-filled)</label>
            <input
              id="page-slug"
              class="studio-input"
              type="text"
              formControlName="slug"
              placeholder="our-cakes"
              (input)="slugTouched = true"
            />
          </div>
        </div>
        <button class="studio-btn studio-btn-primary" type="submit" [disabled]="creating()">
          {{ creating() ? 'Creating…' : 'Create Page' }}
        </button>
      </form>
    }

    <app-status-banner
      [loading]="loading()"
      [error]="error()"
      [empty]="!loading() && !error() && pages().length === 0"
      loadingText="Loading pages…"
      emptyTitle="No pages on this site"
      emptyDescription="Create a page to open the block editor."
    />

    @if (!loading() && pages().length > 0) {
      <div class="studio-card table-card">
        <table class="studio-table">
          <thead>
            <tr>
              <th>Page</th>
              <th>Web Address</th>
              <th>Visibility</th>
              <th>Sections</th>
              <th class="actions-col">Actions</th>
            </tr>
          </thead>
          <tbody>
            @for (page of pages(); track page.id) {
              <tr>
                <td><strong>{{ page.title }}</strong></td>
                <td class="mono">/{{ page.slug }}</td>
                <td>
                  <span class="badge" [class.badge-published]="page.status === 'published'" [class.badge-draft]="page.status !== 'published'">
                    {{ page.status === 'published' ? 'Live' : 'Draft' }}
                  </span>
                </td>
                <td class="tabular-nums">{{ page.blocks.length }}</td>
                <td class="actions-col">
                  <div class="row-actions">
                    @for (loc of siteLocales(); track loc.code) {
                      <a
                        class="studio-btn"
                        [routerLink]="['/admin/pages', page.id, 'edit']"
                        [queryParams]="{ lang: loc.code }"
                        [title]="'Edit in ' + loc.name"
                      >
                        {{ loc.code.toUpperCase() }}
                      </a>
                    }
                    <a class="studio-btn studio-btn-primary" [routerLink]="['/admin/pages', page.id, 'edit']">
                      Edit Page
                    </a>
                    <button class="studio-btn" type="button" (click)="publish(page)">
                      {{ page.status === 'published' ? 'Update Live' : 'Make Live' }}
                    </button>
                    <button class="studio-btn studio-btn-danger" type="button" (click)="remove(page)">
                      Trash
                    </button>
                  </div>
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    }
  `,
  styles: [
    `
      .section-bar {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 14px;
      }
      .section-heading {
        margin: 0;
        font-size: 16px;
        font-weight: 600;
      }
      .create-box {
        margin-bottom: 16px;
      }
      .create-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
        gap: 14px;
      }
      .table-card {
        padding: 0;
        overflow-x: auto;
      }
      .studio-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 13px;
      }
      .studio-table th,
      .studio-table td {
        padding: 12px 16px;
        border-bottom: 1px solid var(--border-hairline);
        text-align: left;
      }
      .studio-table th {
        font-size: 11px;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: var(--ink-muted);
        background: var(--bg-canvas);
      }
      .mono {
        font-family: var(--font-mono);
        font-size: 12px;
        color: var(--ink-secondary);
      }
      .actions-col {
        text-align: right;
      }
      .row-actions {
        display: inline-flex;
        gap: 8px;
      }
    `,
  ],
})
export class SitePagesComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(CmsApiService);
  private readonly fb = inject(FormBuilder);

  private siteId = '';

  readonly pages = signal<Page[]>([]);
  readonly siteLocales = signal<SiteLocaleDefinition[]>([
    { code: 'en', name: 'English', nativeName: 'English', dir: 'ltr' },
  ]);
  readonly loading = signal(true);
  readonly creating = signal(false);
  readonly showNew = signal(false);
  readonly error = signal<string | null>(null);
  slugTouched = false;

  readonly form = this.fb.nonNullable.group({
    title: ['', [Validators.required]],
    slug: ['', [Validators.required, Validators.pattern(/^[a-z0-9-]+$/)]],
  });

  ngOnInit(): void {
    this.siteId = this.route.parent?.snapshot.paramMap.get('siteId') ?? '';
    this.loadPages();
    if (this.siteId && typeof this.api.getSite === 'function') {
      this.api.getSite(this.siteId).subscribe({
        next: (site) => {
          const configured = site.settings.supportedLocales;
          if (configured && configured.length > 0) {
            this.siteLocales.set(configured);
          }
        },
        error: () => {},
      });
    }
  }

  loadPages(): void {
    if (!this.siteId) return;
    this.loading.set(true);
    this.api.listPages(this.siteId).subscribe({
      next: (res) => {
        this.pages.set(res.items);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.error.set(this.extractError(err, 'Could not load pages.'));
      },
    });
  }

  onTitleInput(): void {
    if (this.slugTouched) return;
    const title = this.form.controls.title.value;
    this.form.controls.slug.setValue(toUrlSlug(title));
  }

  createPage(): void {
    if (this.form.invalid || !this.siteId) {
      this.error.set('Enter a valid page title and lowercase slug.');
      return;
    }
    const { title, slug } = this.form.getRawValue();
    this.creating.set(true);
    this.error.set(null);

    this.api.createPage(this.siteId, { title: title.trim(), slug: slug.trim() }).subscribe({
      next: (created) => {
        this.creating.set(false);
        this.showNew.set(false);
        this.slugTouched = false;
        this.form.reset({ title: '', slug: '' });
        this.pages.update((list) => [...list, created]);
      },
      error: (err: unknown) => {
        this.creating.set(false);
        this.error.set(this.extractError(err, 'Failed to create page.'));
      },
    });
  }

  publish(page: Page): void {
    this.api.publishPage(page.id).subscribe({
      next: (updated) => {
        this.pages.update((list) => list.map((p) => (p.id === updated.id ? updated : p)));
      },
      error: (err: unknown) => {
        this.error.set(this.extractError(err, 'Failed to publish page.'));
      },
    });
  }

  remove(page: Page): void {
    this.api.deletePage(page.id).subscribe({
      next: () => {
        this.pages.update((list) => list.filter((p) => p.id !== page.id));
      },
      error: (err: unknown) => {
        this.error.set(this.extractError(err, 'Failed to move page to trash.'));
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

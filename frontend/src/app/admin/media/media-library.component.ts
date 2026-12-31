import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import type { ApiErrorBody, MediaItem } from '../../core/models/cms.models';
import { CmsApiService } from '../../core/services/cms-api.service';
import { StatusBannerComponent } from '../../shared/components/status-banner.component';

@Component({
  selector: 'app-media-library',
  standalone: true,
  imports: [FormsModule, StatusBannerComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="studio-card upload-card">
      <h2 class="section-heading">{{ 'media.title' | t }}</h2>
      <div class="upload-grid">
        <div class="field-group">
          <label class="field-label" for="media-file">{{ 'media.fileLabel' | t }}</label>
          <input id="media-file" class="studio-input" type="file" (change)="onFileSelected($event)" />
        </div>
        <div class="field-group">
          <label class="field-label" for="media-folder">{{ 'media.folderLabel' | t }}</label>
          <input id="media-folder" class="studio-input" type="text" [(ngModel)]="uploadFolder" placeholder="/hero" />
        </div>
        <div class="field-group">
          <label class="field-label" for="media-alt">{{ 'media.altLabel' | t }}</label>
          <input id="media-alt" class="studio-input" type="text" [(ngModel)]="uploadAltText" placeholder="Descriptive text" />
        </div>
      </div>
      <div class="upload-actions">
        <button class="studio-btn studio-btn-primary" type="button" [disabled]="uploading() || !selectedFile" (click)="upload()">
          {{ uploading() ? 'Uploading…' : ('media.uploadBtn' | t) }}
        </button>
      </div>
    </div>

    <div class="filter-bar">
      <label class="field-label" for="filter-folder">{{ 'media.filterFolder' | t }}</label>
      <input
        id="filter-folder"
        class="studio-input"
        style="max-width: 240px;"
        type="text"
        [(ngModel)]="filterFolder"
        placeholder="/ or /hero"
      />
      <button class="studio-btn" type="button" (click)="loadMedia()">{{ 'media.applyBtn' | t }}</button>
    </div>

    <app-status-banner
      [loading]="loading()"
      [error]="error()"
      [empty]="!loading() && !error() && items().length === 0"
      loadingText="Loading media…"
      emptyTitle="No media uploaded"
      emptyDescription="Upload images or PDFs to reuse across your pages."
    />

    @if (!loading() && items().length > 0) {
      <div class="media-grid">
        @for (item of items(); track item.id) {
          <article class="studio-card media-card">
            @if (item.mimeType.startsWith('image/')) {
              <img
                class="thumb"
                [src]="item.variants?.thumbnailUrl || item.url"
                [alt]="item.altText || 'Uploaded asset'"
                loading="lazy"
              />
            } @else {
              <div class="doc-thumb">PDF Document</div>
            }

            <div class="media-meta">
              <div class="mono-sm">{{ item.folder }} · {{ formatKb(item.sizeBytes) }} KB</div>
              <div class="field-group" style="margin: 8px 0;">
                <label class="field-label" [for]="'alt-' + item.id">Alt text</label>
                <input
                  [id]="'alt-' + item.id"
                  class="studio-input"
                  type="text"
                  [ngModel]="item.altText"
                  (blur)="saveAlt(item, $any($event.target).value)"
                />
              </div>
              <div class="media-actions">
                <button class="studio-btn" type="button" (click)="copyUrl(item.url)">Copy URL</button>
                <button class="studio-btn studio-btn-danger" type="button" (click)="remove(item)">Delete</button>
              </div>
            </div>
          </article>
        }
      </div>
    }
  `,
  styles: [
    `
      .section-heading {
        margin: 0 0 14px;
        font-size: 16px;
      }
      .upload-card {
        margin-bottom: 16px;
      }
      .upload-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
        gap: 12px;
      }
      .upload-actions {
        display: flex;
        justify-content: flex-end;
      }
      .filter-bar {
        display: flex;
        align-items: center;
        gap: 10px;
        margin-bottom: 14px;
      }
      .media-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
        gap: 14px;
      }
      .media-card {
        padding: 12px;
      }
      .thumb {
        width: 100%;
        height: 150px;
        object-fit: cover;
        border-radius: var(--radius-md);
        border: 1px solid var(--border-hairline);
      }
      .doc-thumb {
        height: 150px;
        display: grid;
        place-items: center;
        background: var(--bg-subtle);
        border-radius: var(--radius-md);
        font-weight: 600;
        color: var(--ink-secondary);
      }
      .media-meta {
        margin-top: 10px;
      }
      .mono-sm {
        font-family: var(--font-mono);
        font-size: 11px;
        color: var(--ink-muted);
      }
      .media-actions {
        display: flex;
        gap: 8px;
      }
    `,
  ],
})
export class MediaLibraryComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(CmsApiService);

  private siteId = '';
  selectedFile: File | null = null;
  uploadFolder = '/';
  uploadAltText = '';
  filterFolder = '';

  readonly items = signal<MediaItem[]>([]);
  readonly loading = signal(true);
  readonly uploading = signal(false);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.siteId = this.route.parent?.snapshot.paramMap.get('siteId') ?? '';
    this.loadMedia();
  }

  formatKb(bytes: number): string {
    return (bytes / 1024).toFixed(1);
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.selectedFile = input.files?.[0] ?? null;
  }

  loadMedia(): void {
    if (!this.siteId) return;
    this.loading.set(true);
    this.error.set(null);
    this.api.listMedia(this.siteId, this.filterFolder.trim() || undefined).subscribe({
      next: (res) => {
        this.items.set(res.items);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.error.set(this.extractError(err, 'Failed to load media library.'));
      },
    });
  }

  upload(): void {
    if (!this.selectedFile || !this.siteId) return;
    this.uploading.set(true);
    this.error.set(null);
    this.api
      .uploadMedia(
        this.siteId,
        this.selectedFile,
        this.uploadFolder.trim() || '/',
        this.uploadAltText.trim(),
      )
      .subscribe({
        next: (created) => {
          this.uploading.set(false);
          this.selectedFile = null;
          this.uploadAltText = '';
          this.items.update((list) => [created, ...list]);
        },
        error: (err: unknown) => {
          this.uploading.set(false);
          this.error.set(this.extractError(err, 'Upload failed.'));
        },
      });
  }

  saveAlt(item: MediaItem, altText: string): void {
    if (altText === item.altText) return;
    this.api.updateMedia(item.id, { altText }).subscribe({
      next: (updated) => {
        this.items.update((list) => list.map((m) => (m.id === updated.id ? updated : m)));
      },
      error: (err: unknown) => {
        this.error.set(this.extractError(err, 'Failed to update alt text.'));
      },
    });
  }

  copyUrl(url: string): void {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(url);
    }
  }

  remove(item: MediaItem): void {
    this.api.deleteMedia(item.id).subscribe({
      next: () => {
        this.items.update((list) => list.filter((m) => m.id !== item.id));
      },
      error: (err: unknown) => {
        this.error.set(this.extractError(err, 'Failed to delete media.'));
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

import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { ApiErrorBody, MediaItem } from '../../core/models/cms.models';
import { CmsApiService } from '../../core/services/cms-api.service';
import { StatusBannerComponent } from '../../shared/components/status-banner.component';

@Component({
  selector: 'app-media-picker-modal',
  standalone: true,
  imports: [FormsModule, StatusBannerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="modal-backdrop" (click)="closed.emit()">
      <section
        class="modal-card studio-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="media-picker-title"
        (click)="$event.stopPropagation()"
      >
        <header class="modal-head">
          <div>
            <h2 id="media-picker-title" class="modal-title">Media Library</h2>
            <p class="modal-sub">Select an uploaded image or upload a new file.</p>
          </div>
          <button class="studio-btn" type="button" aria-label="Close media library" (click)="closed.emit()">
            Close
          </button>
        </header>

        <div class="modal-controls">
          <div class="search-wrap">
            <label class="sr-only" for="media-picker-search">Search media</label>
            <input
              id="media-picker-search"
              class="studio-input"
              type="search"
              placeholder="Search by alt text or folder…"
              [ngModel]="query()"
              (ngModelChange)="query.set($event)"
            />
          </div>
          <label class="studio-btn studio-btn-primary upload-label">
            <span>{{ uploading() ? 'Uploading…' : '+ Upload image' }}</span>
            <input
              class="sr-only"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              [disabled]="uploading()"
              (change)="onFileSelected($event)"
            />
          </label>
        </div>

        <app-status-banner
          [loading]="loading()"
          [error]="error()"
          [empty]="!loading() && !error() && filteredItems().length === 0"
          loadingText="Loading media library…"
          emptyTitle="No matching media"
          emptyDescription="Upload an image above to use it on your page."
        />

        @if (!loading() && filteredItems().length > 0) {
          <div class="media-grid">
            @for (item of filteredItems(); track item.id) {
              <button
                type="button"
                class="media-tile"
                (click)="picked.emit(item)"
              >
                <img
                  class="media-thumb"
                  [src]="item.url"
                  [alt]="item.altText || 'Uploaded media'"
                  loading="lazy"
                />
                <div class="media-caption">
                  <span class="media-alt">{{ item.altText || 'Untitled image' }}</span>
                  <span class="media-folder">{{ item.folder }}</span>
                </div>
              </button>
            }
          </div>
        }
      </section>
    </div>
  `,
  styles: [
    `
      .modal-backdrop {
        position: fixed;
        inset: 0;
        background: rgba(24, 24, 27, 0.55);
        display: grid;
        place-items: center;
        padding: 20px;
        z-index: 60;
      }
      .modal-card {
        width: 100%;
        max-width: 780px;
        max-height: 85vh;
        overflow-y: auto;
        padding: 20px;
      }
      .modal-head {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 12px;
        margin-bottom: 14px;
      }
      .modal-title {
        margin: 0;
        font-size: 17px;
        font-weight: 600;
      }
      .modal-sub {
        margin: 2px 0 0;
        font-size: 12px;
        color: var(--ink-muted);
      }
      .modal-controls {
        display: flex;
        gap: 10px;
        align-items: center;
        margin-bottom: 14px;
        flex-wrap: wrap;
      }
      .search-wrap {
        flex: 1 1 220px;
      }
      .upload-label {
        cursor: pointer;
      }
      .media-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
        gap: 12px;
      }
      .media-tile {
        border: 1px solid var(--border-hairline);
        border-radius: var(--radius-md);
        background: var(--bg-canvas);
        padding: 0;
        overflow: hidden;
        cursor: pointer;
        text-align: left;
        display: flex;
        flex-direction: column;
      }
      .media-tile:hover {
        border-color: var(--accent-primary);
        box-shadow: 0 0 0 2px rgba(29, 78, 216, 0.14);
      }
      .media-thumb {
        width: 100%;
        height: 112px;
        object-fit: cover;
        background: var(--bg-subtle);
      }
      .media-caption {
        padding: 8px;
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .media-alt {
        font-size: 12px;
        font-weight: 600;
        color: var(--ink-primary);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .media-folder {
        font-size: 11px;
        color: var(--ink-muted);
      }
    `,
  ],
})
export class MediaPickerModalComponent implements OnInit {
  private readonly api = inject(CmsApiService);

  readonly siteId = input.required<string>();
  readonly picked = output<MediaItem>();
  readonly closed = output<void>();

  readonly items = signal<MediaItem[]>([]);
  readonly query = signal('');
  readonly loading = signal(true);
  readonly uploading = signal(false);
  readonly error = signal<string | null>(null);

  readonly filteredItems = computed(() => {
    const q = this.query().trim().toLowerCase();
    if (!q) return this.items();
    return this.items().filter(
      (item) =>
        item.altText.toLowerCase().includes(q) || item.folder.toLowerCase().includes(q),
    );
  });

  ngOnInit(): void {
    this.api.listMedia(this.siteId()).subscribe({
      next: (res) => {
        this.items.set(res.items);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.error.set(this.extractError(err, 'Unable to load media library.'));
      },
    });
  }

  onFileSelected(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    const file = inputEl.files?.[0];
    if (!file) return;

    this.uploading.set(true);
    this.error.set(null);
    const defaultAlt = file.name.replace(/\.[^.]+$/, '');
    this.api.uploadMedia(this.siteId(), file, '/', defaultAlt).subscribe({
      next: (created) => {
        this.items.update((list) => [created, ...list]);
        this.uploading.set(false);
        inputEl.value = '';
        this.picked.emit(created);
      },
      error: (err: unknown) => {
        this.uploading.set(false);
        inputEl.value = '';
        this.error.set(this.extractError(err, 'Upload failed.'));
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

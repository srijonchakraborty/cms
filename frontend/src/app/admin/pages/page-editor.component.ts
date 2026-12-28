import { NgComponentOutlet } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  BLOCK_DEFINITIONS,
  createDefaultBlock,
  getBlockComponent,
} from '../../blocks/block-registry';
import type { HasUnsavedChanges } from '../../core/guards/unsaved-changes.guard';
import type {
  ApiErrorBody,
  BlockType,
  Page,
  PageBlock,
  PageRevision,
} from '../../core/models/cms.models';
import { CmsApiService } from '../../core/services/cms-api.service';
import { StatusBannerComponent } from '../../shared/components/status-banner.component';

const MAX_UNDO_HISTORY = 30;

@Component({
  selector: 'app-page-editor',
  standalone: true,
  imports: [FormsModule, NgComponentOutlet, RouterLink, StatusBannerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="editor-toolbar studio-card">
      <div class="toolbar-left">
        @if (page(); as p) {
          <a class="studio-btn" [routerLink]="['/admin/sites', p.siteId, 'pages']">← Pages</a>
          <div>
            <h1 class="editor-title">{{ p.title }}</h1>
            <div class="editor-meta">
              <span class="badge" [class.badge-published]="p.status === 'published'" [class.badge-draft]="p.status !== 'published'">
                {{ p.status }}
              </span>
              <span class="save-state">
                @if (saving()) {
                  Saving…
                } @else if (dirty()) {
                  Unsaved changes
                } @else {
                  All changes saved
                }
              </span>
            </div>
          </div>
        }
      </div>

      <div class="toolbar-actions">
        <button class="studio-btn" type="button" [disabled]="undoStack().length === 0" (click)="undo()">
          Undo
        </button>
        <button class="studio-btn" type="button" (click)="toggleRevisions()">
          Revisions
        </button>
        <button class="studio-btn" type="button" (click)="openPreview()">
          Preview
        </button>
        <button class="studio-btn" type="button" [disabled]="saving() || !page()" (click)="saveDraft()">
          Save draft
        </button>
        <button
          class="studio-btn studio-btn-primary"
          type="button"
          [disabled]="saving() || !page()"
          (click)="publish()"
        >
          Publish
        </button>
      </div>
    </div>

    @if (feedback()) {
      <div class="alert-banner alert-info" role="status" style="margin-bottom: 14px;">
        {{ feedback() }}
      </div>
    }

    <app-status-banner [loading]="loading()" [error]="error()" loadingText="Loading page editor…" />

    @if (!loading() && page()) {
      <div class="editor-grid">
        <!-- Left Rail: Block Palette & SEO -->
        <aside class="studio-card rail">
          <h2 class="rail-heading">Add blocks</h2>
          <div class="palette-list">
            @for (def of blockDefinitions; track def.type) {
              <button class="palette-btn" type="button" (click)="addBlock(def.type)">
                <span class="palette-label">+ {{ def.label }}</span>
                <span class="palette-desc">{{ def.description }}</span>
              </button>
            }
          </div>

          <hr class="divider" />

          <h2 class="rail-heading">Page &amp; SEO</h2>
          <div class="field-group">
            <label class="field-label" for="ed-title">Page title</label>
            <input
              id="ed-title"
              class="studio-input"
              type="text"
              [ngModel]="title()"
              (ngModelChange)="onMetaChange('title', $event)"
            />
          </div>
          <div class="field-group">
            <label class="field-label" for="ed-slug">Slug</label>
            <input
              id="ed-slug"
              class="studio-input"
              type="text"
              [ngModel]="slug()"
              (ngModelChange)="onMetaChange('slug', $event)"
            />
          </div>
          <div class="field-group">
            <label class="field-label" for="ed-seo-title">SEO title</label>
            <input
              id="ed-seo-title"
              class="studio-input"
              type="text"
              [ngModel]="seoTitle()"
              (ngModelChange)="onMetaChange('seoTitle', $event)"
            />
          </div>
          <div class="field-group">
            <label class="field-label" for="ed-seo-desc">SEO description</label>
            <textarea
              id="ed-seo-desc"
              class="studio-textarea"
              rows="2"
              [ngModel]="seoDescription()"
              (ngModelChange)="onMetaChange('seoDescription', $event)"
            ></textarea>
          </div>

          <hr class="divider" />

          <h2 class="rail-heading">Schedule publish</h2>
          <div class="field-group">
            <label class="field-label" for="ed-schedule">Publish at (local time)</label>
            <input
              id="ed-schedule"
              class="studio-input"
              type="datetime-local"
              [(ngModel)]="scheduleLocal"
            />
          </div>
          <button class="studio-btn" style="width: 100%;" type="button" (click)="schedule()">
            Schedule
          </button>
        </aside>

        <!-- Center Canvas: Ordered Blocks -->
        <section class="canvas" aria-label="Page blocks canvas">
          @if (blocks().length === 0) {
            <div class="studio-card empty-canvas">
              <p style="margin: 0; font-weight: 600;">No blocks on this page yet</p>
              <p style="margin: 6px 0 0; color: var(--ink-secondary); font-size: 13px;">
                Select a block from the left panel to start building.
              </p>
            </div>
          }

          @for (block of blocks(); track block.id; let idx = $index) {
            <article
              class="studio-card block-frame"
              [class.selected]="selectedBlockId() === block.id"
            >
              <div class="block-bar">
                <button
                  type="button"
                  class="block-select-btn"
                  (click)="selectedBlockId.set(block.id)"
                >
                  <span class="badge badge-draft">{{ block.type }}</span>
                  <span class="block-id">{{ block.id }}</span>
                </button>
                <div class="block-controls">
                  <button
                    class="studio-btn"
                    type="button"
                    [disabled]="idx === 0"
                    aria-label="Move block up"
                    (click)="moveBlock(idx, -1)"
                  >
                    ↑
                  </button>
                  <button
                    class="studio-btn"
                    type="button"
                    [disabled]="idx === blocks().length - 1"
                    aria-label="Move block down"
                    (click)="moveBlock(idx, 1)"
                  >
                    ↓
                  </button>
                  <button
                    class="studio-btn studio-btn-danger"
                    type="button"
                    aria-label="Remove block"
                    (click)="removeBlock(idx)"
                  >
                    Remove
                  </button>
                </div>
              </div>

              <div class="block-preview" (click)="selectedBlockId.set(block.id)">
                @if (resolveComponent(block.type); as comp) {
                  <ng-container
                    *ngComponentOutlet="
                      comp;
                      inputs: blockInputs(block)
                    "
                  />
                }
              </div>
            </article>
          }
        </section>

        <!-- Right Inspector -->
        <aside class="studio-card rail" aria-label="Block inspector">
          @if (selectedBlock(); as block) {
            <h2 class="rail-heading">Edit {{ block.type }} block</h2>

            @switch (block.type) {
              @case ('hero') {
                <div class="field-group">
                  <label class="field-label" for="insp-hero-heading">Heading</label>
                  <input
                    id="insp-hero-heading"
                    class="studio-input"
                    type="text"
                    [ngModel]="strProp(block, 'heading')"
                    (ngModelChange)="updateSelectedProp('heading', $event)"
                  />
                </div>
                <div class="field-group">
                  <label class="field-label" for="insp-hero-sub">Subheading</label>
                  <textarea
                    id="insp-hero-sub"
                    class="studio-textarea"
                    rows="2"
                    [ngModel]="strProp(block, 'subheading')"
                    (ngModelChange)="updateSelectedProp('subheading', $event)"
                  ></textarea>
                </div>
                <div class="field-group">
                  <label class="field-label" for="insp-hero-cta">Button label</label>
                  <input
                    id="insp-hero-cta"
                    class="studio-input"
                    type="text"
                    [ngModel]="strProp(block, 'ctaLabel')"
                    (ngModelChange)="updateSelectedProp('ctaLabel', $event)"
                  />
                </div>
                <div class="field-group">
                  <label class="field-label" for="insp-hero-href">Button link</label>
                  <input
                    id="insp-hero-href"
                    class="studio-input"
                    type="text"
                    [ngModel]="strProp(block, 'ctaHref')"
                    (ngModelChange)="updateSelectedProp('ctaHref', $event)"
                  />
                </div>
                <div class="field-group">
                  <label class="field-label" for="insp-hero-align">Alignment</label>
                  <select
                    id="insp-hero-align"
                    class="studio-select"
                    [ngModel]="strProp(block, 'align') || 'left'"
                    (ngModelChange)="updateSelectedProp('align', $event)"
                  >
                    <option value="left">Left</option>
                    <option value="center">Center</option>
                  </select>
                </div>
              }
              @case ('text') {
                <div class="field-group">
                  <label class="field-label" for="insp-text-heading">Heading</label>
                  <input
                    id="insp-text-heading"
                    class="studio-input"
                    type="text"
                    [ngModel]="strProp(block, 'heading')"
                    (ngModelChange)="updateSelectedProp('heading', $event)"
                  />
                </div>
                <div class="field-group">
                  <label class="field-label" for="insp-text-body">HTML / Rich text</label>
                  <textarea
                    id="insp-text-body"
                    class="studio-textarea"
                    rows="7"
                    [ngModel]="strProp(block, 'body')"
                    (ngModelChange)="updateSelectedProp('body', $event)"
                  ></textarea>
                </div>
              }
              @case ('image') {
                <div class="field-group">
                  <label class="field-label" for="insp-img-url">Image URL (https://)</label>
                  <input
                    id="insp-img-url"
                    class="studio-input"
                    type="url"
                    [ngModel]="strProp(block, 'url')"
                    (ngModelChange)="updateSelectedProp('url', $event)"
                  />
                </div>
                <div class="field-group">
                  <label class="field-label" for="insp-img-alt">Alt text</label>
                  <input
                    id="insp-img-alt"
                    class="studio-input"
                    type="text"
                    [ngModel]="strProp(block, 'alt')"
                    (ngModelChange)="updateSelectedProp('alt', $event)"
                  />
                </div>
                <div class="field-group">
                  <label class="field-label" for="insp-img-cap">Caption</label>
                  <input
                    id="insp-img-cap"
                    class="studio-input"
                    type="text"
                    [ngModel]="strProp(block, 'caption')"
                    (ngModelChange)="updateSelectedProp('caption', $event)"
                  />
                </div>
              }
              @case ('button') {
                <div class="field-group">
                  <label class="field-label" for="insp-btn-label">Label</label>
                  <input
                    id="insp-btn-label"
                    class="studio-input"
                    type="text"
                    [ngModel]="strProp(block, 'label')"
                    (ngModelChange)="updateSelectedProp('label', $event)"
                  />
                </div>
                <div class="field-group">
                  <label class="field-label" for="insp-btn-href">Href</label>
                  <input
                    id="insp-btn-href"
                    class="studio-input"
                    type="text"
                    [ngModel]="strProp(block, 'href')"
                    (ngModelChange)="updateSelectedProp('href', $event)"
                  />
                </div>
                <div class="field-group">
                  <label class="field-label" for="insp-btn-var">Variant</label>
                  <select
                    id="insp-btn-var"
                    class="studio-select"
                    [ngModel]="strProp(block, 'variant') || 'primary'"
                    (ngModelChange)="updateSelectedProp('variant', $event)"
                  >
                    <option value="primary">Primary</option>
                    <option value="secondary">Secondary</option>
                    <option value="outline">Outline</option>
                  </select>
                </div>
              }
              @case ('contact_form') {
                <div class="field-group">
                  <label class="field-label" for="insp-cf-key">Form key</label>
                  <input
                    id="insp-cf-key"
                    class="studio-input"
                    type="text"
                    [ngModel]="strProp(block, 'formKey')"
                    (ngModelChange)="updateSelectedProp('formKey', $event)"
                  />
                </div>
                <div class="field-group">
                  <label class="field-label" for="insp-cf-head">Heading</label>
                  <input
                    id="insp-cf-head"
                    class="studio-input"
                    type="text"
                    [ngModel]="strProp(block, 'heading')"
                    (ngModelChange)="updateSelectedProp('heading', $event)"
                  />
                </div>
                <div class="field-group">
                  <label class="field-label" for="insp-cf-btn">Submit label</label>
                  <input
                    id="insp-cf-btn"
                    class="studio-input"
                    type="text"
                    [ngModel]="strProp(block, 'submitLabel')"
                    (ngModelChange)="updateSelectedProp('submitLabel', $event)"
                  />
                </div>
              }
              @case ('footer') {
                <div class="field-group">
                  <label class="field-label" for="insp-ft-copy">Copyright text</label>
                  <input
                    id="insp-ft-copy"
                    class="studio-input"
                    type="text"
                    [ngModel]="strProp(block, 'copyrightText')"
                    (ngModelChange)="updateSelectedProp('copyrightText', $event)"
                  />
                </div>
              }
              @case ('gallery') {
                <div class="field-group">
                  <label class="field-label" for="insp-gal-head">Gallery heading</label>
                  <input
                    id="insp-gal-head"
                    class="studio-input"
                    type="text"
                    [ngModel]="strProp(block, 'heading')"
                    (ngModelChange)="updateSelectedProp('heading', $event)"
                  />
                </div>
                <p style="font-size: 12px; color: var(--ink-muted);">
                  Upload images in the Media tab and paste their URLs into gallery items.
                </p>
              }
            }
          } @else {
            <p style="margin: 0; font-size: 13px; color: var(--ink-secondary);">
              Click any block on the canvas to edit its properties.
            </p>
          }

          @if (showRevisions()) {
            <hr class="divider" />
            <h2 class="rail-heading">Revision history (last 20)</h2>
            @for (rev of revisions(); track rev.id) {
              <div class="revision-row">
                <span class="rev-time">{{ rev.createdAt }}</span>
                <button class="studio-btn" type="button" (click)="restoreRevision(rev)">
                  Restore
                </button>
              </div>
            } @empty {
              <p style="font-size: 12px; color: var(--ink-muted);">No revisions saved yet.</p>
            }
          }
        </aside>
      </div>
    }
  `,
  styles: [
    `
      .editor-toolbar {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 14px;
        flex-wrap: wrap;
        margin-bottom: 16px;
        padding: 14px 18px;
      }
      .toolbar-left {
        display: flex;
        align-items: center;
        gap: 14px;
      }
      .editor-title {
        margin: 0;
        font-size: 17px;
        font-weight: 600;
      }
      .editor-meta {
        display: flex;
        align-items: center;
        gap: 10px;
        margin-top: 3px;
      }
      .save-state {
        font-size: 12px;
        color: var(--ink-muted);
      }
      .toolbar-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .editor-grid {
        display: grid;
        grid-template-columns: 240px 1fr 270px;
        gap: 16px;
        align-items: start;
      }
      .rail {
        padding: 16px;
      }
      .rail-heading {
        margin: 0 0 10px;
        font-size: 12px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: var(--ink-muted);
      }
      .palette-list {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .palette-btn {
        text-align: left;
        padding: 8px 10px;
        border-radius: var(--radius-md);
        border: 1px solid var(--border-hairline);
        background: var(--bg-canvas);
        cursor: pointer;
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .palette-btn:hover {
        border-color: var(--accent-primary);
        background: var(--accent-soft);
      }
      .palette-label {
        font-size: 13px;
        font-weight: 600;
        color: var(--ink-primary);
      }
      .palette-desc {
        font-size: 11px;
        color: var(--ink-muted);
      }
      .divider {
        border: 0;
        border-top: 1px solid var(--border-hairline);
        margin: 16px 0;
      }
      .canvas {
        display: flex;
        flex-direction: column;
        gap: 12px;
        min-width: 0;
      }
      .empty-canvas {
        text-align: center;
        padding: 40px 20px;
      }
      .block-frame {
        padding: 14px;
        border: 1px solid var(--border-hairline);
      }
      .block-frame.selected {
        border-color: var(--accent-primary);
        box-shadow: 0 0 0 2px rgba(29, 78, 216, 0.12);
      }
      .block-bar {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 10px;
        padding-bottom: 10px;
        margin-bottom: 12px;
        border-bottom: 1px solid var(--border-hairline);
      }
      .block-select-btn {
        border: 0;
        background: transparent;
        padding: 0;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        cursor: pointer;
      }
      .block-id {
        font-family: var(--font-mono);
        font-size: 11px;
        color: var(--ink-muted);
      }
      .block-controls {
        display: flex;
        gap: 6px;
      }
      .block-preview {
        cursor: pointer;
      }
      .revision-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
        padding: 8px 0;
        border-bottom: 1px solid var(--border-hairline);
        font-size: 11px;
      }
      .rev-time {
        color: var(--ink-secondary);
        overflow: hidden;
        text-overflow: ellipsis;
      }
      @media (max-width: 1100px) {
        .editor-grid {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
})
export class PageEditorComponent implements OnInit, OnDestroy, HasUnsavedChanges {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(CmsApiService);

  readonly blockDefinitions = BLOCK_DEFINITIONS;

  readonly page = signal<Page | null>(null);
  readonly blocks = signal<PageBlock[]>([]);
  readonly selectedBlockId = signal<string | null>(null);
  readonly undoStack = signal<PageBlock[][]>([]);
  readonly revisions = signal<PageRevision[]>([]);
  readonly showRevisions = signal(false);

  readonly title = signal('');
  readonly slug = signal('');
  readonly seoTitle = signal('');
  readonly seoDescription = signal('');

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly dirty = signal(false);
  readonly error = signal<string | null>(null);
  readonly feedback = signal<string | null>(null);

  scheduleLocal = '';
  private autosaveTimer: ReturnType<typeof setTimeout> | null = null;

  readonly selectedBlock = computed(() => {
    const id = this.selectedBlockId();
    return this.blocks().find((b) => b.id === id) ?? null;
  });

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.dirty()) {
      event.preventDefault();
    }
  }

  hasUnsavedChanges(): boolean {
    return this.dirty();
  }

  ngOnInit(): void {
    const pageId = this.route.snapshot.paramMap.get('pageId');
    if (!pageId) return;

    this.api.getPage(pageId).subscribe({
      next: (p) => {
        this.page.set(p);
        this.blocks.set(structuredClone(p.blocks));
        this.title.set(p.title);
        this.slug.set(p.slug);
        this.seoTitle.set(p.seoTitle ?? '');
        this.seoDescription.set(p.seoDescription ?? '');
        this.selectedBlockId.set(p.blocks[0]?.id ?? null);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.error.set(this.extractError(err, 'Failed to load page.'));
      },
    });
  }

  ngOnDestroy(): void {
    if (this.autosaveTimer) {
      clearTimeout(this.autosaveTimer);
    }
  }

  resolveComponent(type: string) {
    return getBlockComponent(type);
  }

  blockInputs(block: PageBlock): Record<string, unknown> {
    if (block.type === 'contact_form') {
      return { props: block.props, previewMode: true };
    }
    return { props: block.props };
  }

  strProp(block: PageBlock, key: string): string {
    const entry = Object.entries(block.props).find(([k]) => k === key);
    return typeof entry?.[1] === 'string' ? entry[1] : '';
  }

  addBlock(type: BlockType): void {
    this.pushUndoSnapshot();
    const block = createDefaultBlock(type);
    this.blocks.update((list) => [...list, block]);
    this.selectedBlockId.set(block.id);
    this.markDirtyAndScheduleAutosave();
  }

  moveBlock(index: number, delta: -1 | 1): void {
    const list = [...this.blocks()];
    const targetIndex = index + delta;
    const current = list.at(index);
    const target = list.at(targetIndex);
    if (!current || !target) return;

    this.pushUndoSnapshot();
    list.splice(index, 1);
    list.splice(targetIndex, 0, current);
    this.blocks.set(list);
    this.markDirtyAndScheduleAutosave();
  }

  removeBlock(index: number): void {
    const current = this.blocks().at(index);
    if (!current) return;
    this.pushUndoSnapshot();
    this.blocks.update((list) => list.filter((_, i) => i !== index));
    if (this.selectedBlockId() === current.id) {
      this.selectedBlockId.set(this.blocks()[0]?.id ?? null);
    }
    this.markDirtyAndScheduleAutosave();
  }

  updateSelectedProp(key: string, value: unknown): void {
    const selectedId = this.selectedBlockId();
    if (!selectedId) return;
    this.pushUndoSnapshot();
    this.blocks.update((list) =>
      list.map((b) =>
        b.id === selectedId
          ? {
              ...b,
              props: { ...b.props, [key]: value },
            }
          : b,
      ),
    );
    this.markDirtyAndScheduleAutosave();
  }

  onMetaChange(field: 'title' | 'slug' | 'seoTitle' | 'seoDescription', value: string): void {
    if (field === 'title') this.title.set(value);
    if (field === 'slug') this.slug.set(value);
    if (field === 'seoTitle') this.seoTitle.set(value);
    if (field === 'seoDescription') this.seoDescription.set(value);
    this.markDirtyAndScheduleAutosave();
  }

  undo(): void {
    const stack = this.undoStack();
    const previous = stack[stack.length - 1];
    if (!previous) return;
    this.undoStack.set(stack.slice(0, -1));
    this.blocks.set(previous);
    this.markDirtyAndScheduleAutosave();
  }

  saveDraft(): void {
    const current = this.page();
    if (!current) return;
    if (this.autosaveTimer) {
      clearTimeout(this.autosaveTimer);
      this.autosaveTimer = null;
    }

    this.saving.set(true);
    this.error.set(null);

    this.api
      .updatePage(current.id, {
        title: this.title().trim() || current.title,
        slug: this.slug().trim() || current.slug,
        seoTitle: this.seoTitle().trim() || null,
        seoDescription: this.seoDescription().trim() || null,
        blocks: this.blocks(),
      })
      .subscribe({
        next: (updated) => {
          this.page.set(updated);
          this.saving.set(false);
          this.dirty.set(false);
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.error.set(this.extractError(err, 'Failed to save draft.'));
        },
      });
  }

  publish(): void {
    const current = this.page();
    if (!current) return;
    this.saving.set(true);
    this.api.publishPage(current.id).subscribe({
      next: (published) => {
        this.page.set(published);
        this.saving.set(false);
        this.feedback.set('Page published to live site.');
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.error.set(this.extractError(err, 'Failed to publish page.'));
      },
    });
  }

  schedule(): void {
    const current = this.page();
    if (!current || !this.scheduleLocal) return;
    const iso = new Date(this.scheduleLocal).toISOString();
    this.api.schedulePage(current.id, iso).subscribe({
      next: (updated) => {
        this.page.set(updated);
        this.feedback.set(`Scheduled for ${new Date(iso).toLocaleString()}.`);
      },
      error: (err: unknown) => {
        this.error.set(this.extractError(err, 'Could not schedule page.'));
      },
    });
  }

  openPreview(): void {
    const current = this.page();
    if (!current) return;
    this.api.createPreviewToken(current.id).subscribe({
      next: ({ previewToken }) => {
        if (typeof window !== 'undefined') {
          window.open(`/preview?token=${encodeURIComponent(previewToken)}`, '_blank', 'noopener');
        }
      },
      error: (err: unknown) => {
        this.error.set(this.extractError(err, 'Failed to create preview link.'));
      },
    });
  }

  toggleRevisions(): void {
    const next = !this.showRevisions();
    this.showRevisions.set(next);
    const current = this.page();
    if (next && current) {
      this.api.listRevisions(current.id).subscribe({
        next: (list) => this.revisions.set(list),
        error: () => {},
      });
    }
  }

  restoreRevision(rev: PageRevision): void {
    const current = this.page();
    if (!current) return;
    this.api.restoreRevision(current.id, rev.id).subscribe({
      next: (res) => {
        this.pushUndoSnapshot();
        this.blocks.set(res.blocks);
        this.dirty.set(false);
        this.feedback.set('Revision restored to draft.');
      },
      error: (err: unknown) => {
        this.error.set(this.extractError(err, 'Failed to restore revision.'));
      },
    });
  }

  private pushUndoSnapshot(): void {
    const snapshot = structuredClone(this.blocks());
    this.undoStack.update((stack) => [...stack.slice(-(MAX_UNDO_HISTORY - 1)), snapshot]);
  }

  private markDirtyAndScheduleAutosave(): void {
    this.dirty.set(true);
    if (this.autosaveTimer) {
      clearTimeout(this.autosaveTimer);
    }
    this.autosaveTimer = setTimeout(() => {
      if (this.dirty() && !this.saving()) {
        this.saveDraft();
      }
    }, 1500);
  }

  private extractError(err: unknown, fallback: string): string {
    if (err instanceof HttpErrorResponse) {
      const body = err.error as ApiErrorBody | undefined;
      if (body?.error?.message) return body.error.message;
    }
    return fallback;
  }
}

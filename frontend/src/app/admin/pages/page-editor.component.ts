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
import { switchMap } from 'rxjs';
import {
  BLOCK_DEFINITIONS,
  createDefaultBlock,
  getBlockComponent,
} from '../../blocks/block-registry';
import type { HasUnsavedChanges } from '../../core/guards/unsaved-changes.guard';
import type {
  ApiErrorBody,
  BlockType,
  MediaItem,
  Page,
  PageBlock,
  PageRevision,
  PageTranslation,
  Site,
  SiteLocaleDefinition,
} from '../../core/models/cms.models';
import { CmsApiService } from '../../core/services/cms-api.service';
import {
  DEFAULT_THEMES,
  detectActiveThemeId,
  resolveSiteThemeTokens,
} from '../../core/themes/theme-presets';
import { auditPageSeo, suggestSeoFromPage } from '../../core/utils/seo-audit';
import { SeoPreviewPanelComponent } from '../../shared/components/seo-preview-panel.component';
import { StatusBannerComponent } from '../../shared/components/status-banner.component';
import {
  BlockInspectorComponent,
  type GalleryImageItem,
  type MediaPickTarget,
} from './block-inspector.component';
import { MediaPickerModalComponent } from './media-picker-modal.component';

const MAX_UNDO_HISTORY = 40;

type EditorMediaTarget = MediaPickTarget | { kind: 'seo_image' };

@Component({
  selector: 'app-page-editor',
  standalone: true,
  imports: [
    FormsModule,
    NgComponentOutlet,
    RouterLink,
    StatusBannerComponent,
    SeoPreviewPanelComponent,
    BlockInspectorComponent,
    MediaPickerModalComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="editor-topbar studio-card">
      <div class="topbar-left">
        @if (page(); as p) {
          <a class="studio-btn" [routerLink]="['/admin/sites', p.siteId, 'pages']">← Back</a>
          <div>
            <div class="doc-title-line">
              <h1 class="editor-title">{{ title() || p.title }}</h1>
              <span
                class="badge"
                [class.badge-published]="p.status === 'published'"
                [class.badge-draft]="p.status !== 'published'"
              >
                {{ p.status === 'published' ? 'Live' : 'Draft' }}
              </span>
            </div>
            <div class="helper-note">
              @if (saving()) {
                Saving changes…
              } @else if (dirty()) {
                Not saved yet
              } @else {
                Saved
              }
            </div>
          </div>
        }
      </div>

      <div class="topbar-center" role="group" aria-label="Screen size preview">
        <button
          type="button"
          class="vp-btn"
          [class.active]="deviceMode() === 'desktop'"
          (click)="deviceMode.set('desktop')"
        >
          Computer
        </button>
        <button
          type="button"
          class="vp-btn"
          [class.active]="deviceMode() === 'tablet'"
          (click)="deviceMode.set('tablet')"
        >
          Tablet
        </button>
        <button
          type="button"
          class="vp-btn"
          [class.active]="deviceMode() === 'mobile'"
          (click)="deviceMode.set('mobile')"
        >
          Phone
        </button>
      </div>

      <div class="topbar-actions">
        @if (availableLocales().length > 1) {
          <div class="topbar-center" role="group" aria-label="Editing language">
            @for (loc of availableLocales(); track loc.code) {
              <button
                type="button"
                class="vp-btn"
                [class.active]="activeLocale() === loc.code"
                (click)="switchEditingLocale(loc.code)"
              >
                {{ loc.nativeName }}
              </button>
            }
          </div>
        }
        <button
          class="studio-btn"
          type="button"
          title="Undo (Ctrl+Z)"
          aria-label="Undo"
          [disabled]="undoStack().length === 0"
          (click)="undo()"
        >
          ↶ Undo
        </button>
        <button
          class="studio-btn"
          type="button"
          title="Redo (Ctrl+Shift+Z)"
          aria-label="Redo"
          [disabled]="redoStack().length === 0"
          (click)="redo()"
        >
          ↷ Redo
        </button>
        <button class="studio-btn" type="button" (click)="openPreview()">
          Preview
        </button>
        @if (livePagePath(); as livePath) {
          <a class="studio-btn" [href]="livePath" target="_blank" rel="noopener">
            View Live ↗
          </a>
        }
        <button
          class="studio-btn"
          type="button"
          [disabled]="saving() || !page()"
          (click)="saveDraft()"
        >
          Save
        </button>
        <button
          class="studio-btn studio-btn-primary"
          type="button"
          [disabled]="saving() || !page()"
          (click)="publish()"
        >
          {{ page()?.status === 'published' ? 'Save & Update' : 'Make Live' }}
        </button>
      </div>
    </header>

    @if (feedback()) {
      <div class="alert-banner alert-info" role="status" style="margin-bottom: 12px;">
        {{ feedback() }}
      </div>
    }

    <app-status-banner [loading]="loading()" [error]="error()" loadingText="Opening your page…" />

    @if (!loading() && page()) {
      <div
        class="studio-layout"
        [class.left-collapsed]="!leftPanelOpen()"
        [class.right-collapsed]="!rightPanelOpen()"
      >
        <aside class="studio-card side-panel" aria-label="Add parts and page order">
          <div class="panel-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              class="panel-tab"
              [attr.aria-selected]="leftPanelTab() === 'blocks'"
              [class.active]="leftPanelTab() === 'blocks'"
              (click)="leftPanelTab.set('blocks')"
            >
              + Add Part
            </button>
            <button
              type="button"
              role="tab"
              class="panel-tab"
              [attr.aria-selected]="leftPanelTab() === 'outline'"
              [class.active]="leftPanelTab() === 'outline'"
              (click)="leftPanelTab.set('outline')"
            >
              Page Order ({{ blocks().length }})
            </button>
          </div>

          @if (leftPanelTab() === 'blocks') {
            <div class="field-group" style="margin-bottom: 10px;">
              <label class="sr-only" for="block-search">Search blocks</label>
              <input
                id="block-search"
                class="studio-input"
                type="search"
                placeholder="Search blocks…"
                [ngModel]="blockSearch()"
                (ngModelChange)="blockSearch.set($event)"
              />
            </div>

            <div class="palette-grid">
              @for (def of filteredDefinitions(); track def.type) {
                <button class="palette-tile" type="button" (click)="addBlock(def.type)">
                  <span class="tile-icon" aria-hidden="true">{{ blockIcon(def.type) }}</span>
                  <span class="tile-label">{{ def.label }}</span>
                  <span class="tile-desc">{{ def.description }}</span>
                </button>
              } @empty {
                <p class="helper-note">No blocks match "{{ blockSearch() }}".</p>
              }
            </div>
          } @else {
            <div class="outline-list">
              @for (block of blocks(); track block.id; let idx = $index) {
                <div
                  class="outline-row"
                  [class.selected]="selectedBlockId() === block.id"
                >
                  <button
                    type="button"
                    class="outline-select"
                    (click)="selectBlock(block.id)"
                  >
                    <span class="outline-icon" aria-hidden="true">{{ blockIcon(block.type) }}</span>
                    <span class="outline-info">
                      <strong>{{ blockLabel(block) }}</strong>
                      <span>{{ blockSummary(block) }}</span>
                    </span>
                  </button>
                  <div class="outline-actions">
                    <button
                      type="button"
                      class="mini-btn"
                      [disabled]="idx === 0"
                      aria-label="Move up"
                      (click)="moveBlock(idx, -1)"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      class="mini-btn"
                      [disabled]="idx === blocks().length - 1"
                      aria-label="Move down"
                      (click)="moveBlock(idx, 1)"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      class="mini-btn danger"
                      aria-label="Delete block"
                      (click)="removeBlock(idx)"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              } @empty {
                <p class="helper-note">No sections yet. Switch to "+ Add Part" to add one.</p>
              }
            </div>
          }
        </aside>

        <!-- Center Visual Canvas -->
        <main class="canvas-stage" aria-label="Visual page canvas">
          <div class="canvas-controls-bar">
            <button
              type="button"
              class="studio-btn"
              (click)="leftPanelOpen.set(!leftPanelOpen())"
            >
              {{ leftPanelOpen() ? 'Hide inserter' : 'Show inserter' }}
            </button>
            <div class="theme-bar-pick">
              <label class="theme-bar-label" for="studio-theme-select">Theme</label>
              <select
                id="studio-theme-select"
                class="studio-select theme-bar-select"
                [ngModel]="activeThemeId() ?? ''"
                (ngModelChange)="applyStudioThemeById($event)"
              >
                @if (!activeThemeId()) {
                  <option value="">Custom theme</option>
                }
                @for (t of defaultThemes; track t.id) {
                  <option [value]="t.id">{{ t.name }}</option>
                }
              </select>
            </div>
            <button
              type="button"
              class="studio-btn"
              (click)="rightPanelOpen.set(!rightPanelOpen())"
            >
              {{ rightPanelOpen() ? 'Hide inspector' : 'Show inspector' }}
            </button>
          </div>

          <div
            class="canvas-sheet studio-card"
            [class.vp-desktop]="deviceMode() === 'desktop'"
            [class.vp-tablet]="deviceMode() === 'tablet'"
            [class.vp-mobile]="deviceMode() === 'mobile'"
            [style.--site-primary]="themeTokens().primaryColor"
            [style.--site-secondary]="themeTokens().secondaryColor"
            [style.--site-surface]="themeTokens().surfaceColor"
            [style.--site-border]="themeTokens().borderColor"
            [style.--site-ink]="themeTokens().textColor"
            [style.--site-ink-muted]="themeTokens().mutedColor"
            [style.background-color]="themeTokens().backgroundColor"
            [style.color]="themeTokens().textColor"
            [style.font-family]="themeTokens().fontFamily"
          >
            <div class="canvas-doc-header">
              <label class="sr-only" for="canvas-page-title">Page title</label>
              <input
                id="canvas-page-title"
                class="canvas-title-input"
                type="text"
                placeholder="Add page title…"
                [ngModel]="title()"
                (ngModelChange)="onMetaChange('title', $event)"
              />
              <div class="canvas-permalink">
                /{{ siteSlug() ? 'sites/' + siteSlug() + '/' : '' }}{{ slug() }}
              </div>
            </div>

            @if (blocks().length === 0) {
              <div class="empty-canvas">
                <p class="empty-heading">Start building your page</p>
                <p class="helper-note" style="margin-bottom: 14px;">
                  Choose a starter block below or pick any block from the left panel.
                </p>
                <div class="quick-starter-row">
                  @for (def of blockDefinitions; track def.type) {
                    <button class="studio-btn" type="button" (click)="addBlock(def.type)">
                      {{ blockIcon(def.type) }} + {{ def.label }}
                    </button>
                  }
                </div>
              </div>
            }

            @for (block of blocks(); track block.id; let idx = $index) {
              <article
                class="canvas-block"
                [class.selected]="selectedBlockId() === block.id"
                [class.drag-over]="dragOverIndex() === idx"
                draggable="true"
                (dragstart)="onDragStart($event, idx)"
                (dragover)="onDragOver($event, idx)"
                (dragleave)="onDragLeave(idx)"
                (drop)="onDrop($event, idx)"
                (dragend)="onDragEnd()"
                (click)="selectBlock(block.id)"
              >
                <div class="block-floating-bar" (click)="$event.stopPropagation()">
                  <div class="bar-left">
                    <span class="drag-grip" title="Drag to reorder" aria-hidden="true">⋮⋮</span>
                    <span class="badge badge-draft">{{ blockLabel(block) }}</span>

                    @if (block.type === 'hero') {
                      <div class="quick-seg">
                        <button
                          type="button"
                          class="mini-btn"
                          [class.active]="(strProp(block, 'align') || 'left') === 'left'"
                          (click)="updateBlockProp(block.id, 'align', 'left')"
                        >
                          Left
                        </button>
                        <button
                          type="button"
                          class="mini-btn"
                          [class.active]="strProp(block, 'align') === 'center'"
                          (click)="updateBlockProp(block.id, 'align', 'center')"
                        >
                          Center
                        </button>
                      </div>
                    }
                  </div>

                  <div class="bar-right">
                    <button
                      class="mini-btn"
                      type="button"
                      [disabled]="idx === 0"
                      title="Move up"
                      aria-label="Move block up"
                      (click)="moveBlock(idx, -1)"
                    >
                      ↑
                    </button>
                    <button
                      class="mini-btn"
                      type="button"
                      [disabled]="idx === blocks().length - 1"
                      title="Move down"
                      aria-label="Move block down"
                      (click)="moveBlock(idx, 1)"
                    >
                      ↓
                    </button>
                    <button
                      class="mini-btn"
                      type="button"
                      title="Duplicate block"
                      aria-label="Duplicate block"
                      (click)="duplicateBlock(idx)"
                    >
                      Duplicate
                    </button>
                    <button
                      class="mini-btn danger"
                      type="button"
                      title="Remove block"
                      aria-label="Remove block"
                      (click)="removeBlock(idx)"
                    >
                      Remove
                    </button>
                  </div>
                </div>

                <div class="block-render-area">
                  @if (resolveComponent(block.type); as comp) {
                    <ng-container *ngComponentOutlet="comp; inputs: blockInputs(block)" />
                  }
                </div>
              </article>

              <!-- Between-block quick inserter -->
              <div class="inserter-gap">
                <button
                  type="button"
                  class="gap-plus-btn"
                  [attr.aria-label]="'Insert block after ' + blockLabel(block)"
                  (click)="toggleGapInserter(idx + 1)"
                >
                  + Insert block here
                </button>

                @if (openGapIndex() === idx + 1) {
                  <div class="gap-popover studio-card" role="menu" aria-label="Choose block to insert">
                    @for (def of blockDefinitions; track def.type) {
                      <button
                        type="button"
                        class="gap-option"
                        role="menuitem"
                        (click)="insertBlockAt(def.type, idx + 1)"
                      >
                        <span>{{ blockIcon(def.type) }}</span>
                        <span>{{ def.label }}</span>
                      </button>
                    }
                  </div>
                }
              </div>
            }
          </div>
        </main>

        <!-- Right Rail: Block Inspector & Page Settings -->
        <aside class="studio-card side-panel" aria-label="Block and page inspector">
          <div class="panel-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                class="panel-tab"
                [attr.aria-selected]="inspectorTab() === 'block'"
                [class.active]="inspectorTab() === 'block'"
                (click)="inspectorTab.set('block')"
              >
                Edit Part
              </button>
              <button
                type="button"
                role="tab"
                class="panel-tab"
                [attr.aria-selected]="inspectorTab() === 'page'"
                [class.active]="inspectorTab() === 'page'"
                (click)="openPageTab()"
              >
                Page &amp; Look
              </button>
          </div>

          @if (inspectorTab() === 'block') {
            <app-block-inspector
              [block]="selectedBlock()"
              [siteCategories]="siteCategoryNames()"
              (propChange)="updateSelectedProp($event.key, $event.value)"
              (pickMedia)="openMediaPicker($event)"
            />
          } @else {
            <div class="page-settings">
              <h2 class="rail-heading">Site Theme</h2>
              <div class="theme-chip-list">
                @for (t of defaultThemes; track t.id) {
                  <button
                    type="button"
                    class="theme-chip"
                    [class.active]="activeThemeId() === t.id"
                    (click)="applyStudioThemeById(t.id)"
                  >
                    <span class="chip-dot" [style.background-color]="t.theme.primaryColor"></span>
                    <span>{{ t.name }}</span>
                  </button>
                }
              </div>

              <hr class="divider" />

              <h2 class="rail-heading">URL &amp; Visibility</h2>
              <div class="field-group">
                <label class="field-label" for="ed-slug">URL slug</label>
                <input
                  id="ed-slug"
                  class="studio-input"
                  type="text"
                  [ngModel]="slug()"
                  (ngModelChange)="onMetaChange('slug', $event)"
                />
              </div>
              <div class="field-group">
                <label class="field-label" for="ed-sort">Sort order</label>
                <input
                  id="ed-sort"
                  class="studio-input"
                  type="number"
                  min="0"
                  max="10000"
                  [ngModel]="sortOrder()"
                  (ngModelChange)="onSortOrderChange($event)"
                />
              </div>

              <hr class="divider" />

              <h2 class="rail-heading">Schedule Publish</h2>
              <div class="field-group">
                <label class="field-label" for="ed-schedule">Publish at (local time)</label>
                <input
                  id="ed-schedule"
                  class="studio-input"
                  type="datetime-local"
                  [(ngModel)]="scheduleLocal"
                />
              </div>
              <div class="btn-row">
                <button class="studio-btn" style="flex: 1;" type="button" (click)="schedule()">
                  Schedule
                </button>
                @if (page()?.publishAt) {
                  <button class="studio-btn" type="button" (click)="clearSchedule()">
                    Clear
                  </button>
                }
              </div>

              <hr class="divider" />

              <div class="rev-head" style="margin-bottom: 10px;">
                <h2 class="rail-heading" style="margin: 0;">SEO &amp; Social</h2>
                <button class="mini-btn" type="button" (click)="autoFillSeo()">
                  Auto-fill
                </button>
              </div>
              <div class="field-group">
                <label class="field-label" for="ed-seo-title">
                  SEO title ({{ seoTitle().length }}/160)
                </label>
                <input
                  id="ed-seo-title"
                  class="studio-input"
                  type="text"
                  maxlength="160"
                  [ngModel]="seoTitle()"
                  (ngModelChange)="onMetaChange('seoTitle', $event)"
                />
              </div>
              <div class="field-group">
                <label class="field-label" for="ed-seo-desc">
                  SEO description ({{ seoDescription().length }}/320)
                </label>
                <textarea
                  id="ed-seo-desc"
                  class="studio-textarea"
                  rows="3"
                  maxlength="320"
                  [ngModel]="seoDescription()"
                  (ngModelChange)="onMetaChange('seoDescription', $event)"
                ></textarea>
              </div>
              <div class="field-group">
                <label class="field-label" for="ed-seo-img">Social share image URL</label>
                <div class="input-with-btn">
                  <input
                    id="ed-seo-img"
                    class="studio-input"
                    type="url"
                    placeholder="https://..."
                    [ngModel]="seoImageUrl()"
                    (ngModelChange)="onMetaChange('seoImageUrl', $event)"
                  />
                  <button
                    class="studio-btn"
                    type="button"
                    (click)="openMediaPicker({ kind: 'seo_image' })"
                  >
                    Media
                  </button>
                </div>
              </div>
              <div class="field-group">
                <label class="field-label" for="ed-canon">Canonical URL</label>
                <input
                  id="ed-canon"
                  class="studio-input"
                  type="url"
                  placeholder="https://..."
                  [ngModel]="canonicalUrl()"
                  (ngModelChange)="onMetaChange('canonicalUrl', $event)"
                />
              </div>

              <app-seo-preview-panel
                [audit]="pageSeoAudit()"
                [previewUrl]="seoPreviewUrl()"
              />

              <hr class="divider" />

              <div class="rev-head">
                <h2 class="rail-heading" style="margin: 0;">Revisions (last 20)</h2>
                <button class="mini-btn" type="button" (click)="loadRevisions()">
                  Refresh
                </button>
              </div>
              @for (rev of revisions(); track rev.id) {
                <div class="revision-row">
                  <span class="rev-time">{{ formatRevisionTime(rev.createdAt) }}</span>
                  <button class="mini-btn" type="button" (click)="restoreRevision(rev)">
                    Restore
                  </button>
                </div>
              } @empty {
                <p class="helper-note">No revisions saved yet.</p>
              }
            </div>
          }
        </aside>
      </div>
    }

    @if (mediaPickerTarget() && page(); as p) {
      <app-media-picker-modal
        [siteId]="p.siteId"
        (picked)="onMediaPicked($event)"
        (closed)="mediaPickerTarget.set(null)"
      />
    }
  `,
  styles: [
    `
      .editor-topbar {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
        margin-bottom: 12px;
        padding: 10px 14px;
        position: sticky;
        top: 6px;
        z-index: 25;
      }
      .topbar-left, .doc-title-line, .topbar-actions, .bar-left, .bar-right, .quick-seg, .btn-row, .input-with-btn, .rev-head {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }
      .rev-head, .block-floating-bar, .revision-row, .canvas-controls-bar {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
        width: 100%;
      }
      .editor-title { margin: 0; font-size: 16px; font-weight: 600; }
      .topbar-center { display: inline-flex; padding: 3px; border-radius: var(--radius-md); background: var(--bg-subtle); border: 1px solid var(--border-hairline); }
      .vp-btn { border: 0; background: transparent; padding: 5px 10px; border-radius: var(--radius-sm); font: inherit; font-size: 13px; font-weight: 500; color: var(--ink-secondary); cursor: pointer; }
      .vp-btn.active { background: var(--bg-surface); color: var(--ink-primary); box-shadow: 0 1px 2px rgba(0,0,0,0.08); }
      .studio-layout { display: grid; grid-template-columns: 260px 1fr 300px; gap: 14px; align-items: start; }
      .studio-layout.left-collapsed { grid-template-columns: 1fr 300px; }
      .studio-layout.left-collapsed aside:first-child,
      .studio-layout.right-collapsed aside:last-child { display: none; }
      .studio-layout.right-collapsed { grid-template-columns: 260px 1fr; }
      .studio-layout.left-collapsed.right-collapsed { grid-template-columns: 1fr; }
      .side-panel { padding: 14px; position: sticky; top: 80px; max-height: calc(100vh - 96px); overflow-y: auto; }
      .palette-grid, .outline-list { display: flex; flex-direction: column; gap: 8px; }
      .palette-tile {
        text-align: left; padding: 10px; border-radius: var(--radius-md); border: 1px solid var(--border-hairline);
        background: var(--bg-canvas); cursor: pointer; display: grid; grid-template-columns: 24px 1fr; column-gap: 8px;
      }
      .palette-tile:hover, .gap-option:hover { border-color: var(--accent-primary); background: var(--accent-soft); }
      .tile-icon { grid-row: 1 / span 2; font-size: 16px; }
      .tile-label { font-size: 14px; font-weight: 600; color: var(--ink-primary); }
      .tile-desc { font-size: 12px; color: var(--ink-muted); }
      .outline-row { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 6px 8px; border-radius: var(--radius-md); border: 1px solid var(--border-hairline); background: var(--bg-canvas); }
      .outline-row.selected { border-color: var(--accent-primary); background: var(--accent-soft); }
      .outline-select { border: 0; background: transparent; padding: 0; text-align: left; display: flex; align-items: center; gap: 8px; flex: 1; min-width: 0; cursor: pointer; }
      .outline-info { display: flex; flex-direction: column; min-width: 0; font-size: 12px; }
      .outline-info span { font-size: 11px; color: var(--ink-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .outline-actions { display: flex; gap: 2px; }
      .canvas-stage { min-width: 0; display: flex; flex-direction: column; align-items: center; gap: 10px; }
      .theme-bar-pick { display: inline-flex; align-items: center; gap: 6px; }
      .theme-bar-label { font-size: 13px; font-weight: 600; color: var(--ink-muted); }
      .theme-bar-select { width: auto; padding: 5px 10px; font-size: 13px; }
      .theme-chip-list { display: flex; flex-wrap: wrap; gap: 6px; }
      .theme-chip { display: inline-flex; align-items: center; gap: 6px; padding: 6px 10px; border-radius: 999px; border: 1px solid var(--border-hairline); background: var(--bg-canvas); font: inherit; font-size: 12px; font-weight: 600; cursor: pointer; }
      .theme-chip.active { border-color: var(--accent-primary); background: var(--accent-soft); color: var(--accent-primary); }
      .chip-dot { width: 10px; height: 10px; border-radius: 999px; }
      .canvas-sheet { width: 100%; padding: 26px; transition: max-width 0.18s ease; }
      .canvas-sheet.vp-desktop { max-width: 880px; }
      .canvas-sheet.vp-tablet { max-width: 768px; }
      .canvas-sheet.vp-mobile { max-width: 390px; padding: 16px; }
      .canvas-doc-header { margin-bottom: 20px; padding-bottom: 12px; border-bottom: 1px solid var(--site-border, var(--border-hairline)); }
      .canvas-title-input { width: 100%; border: 0; background: transparent; font: inherit; font-size: clamp(24px, 3vw, 32px); font-weight: 700; color: var(--site-ink, var(--ink-primary)); padding: 4px 0; }
      .canvas-title-input:focus { outline: none; box-shadow: inset 0 -2px 0 var(--site-primary, var(--accent-primary)); }
      .canvas-permalink { font-family: var(--font-mono); font-size: 12px; color: var(--site-ink-muted, var(--ink-muted)); margin-top: 4px; }
      .empty-canvas { text-align: center; padding: 32px 18px; border: 1px dashed var(--border-strong); border-radius: var(--radius-lg); background: var(--bg-canvas); }
      .empty-heading { margin: 0 0 6px; font-size: 16px; font-weight: 600; }
      .quick-starter-row { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
      .canvas-block { border: 1.5px solid transparent; border-radius: var(--radius-lg); padding: 10px; cursor: pointer; }
      .canvas-block:hover { border-color: var(--border-strong); }
      .canvas-block.selected { border-color: var(--accent-primary); box-shadow: 0 0 0 3px rgba(29,78,216,0.1); }
      .canvas-block.drag-over { border-top: 3px solid var(--accent-primary); }
      .block-floating-bar { padding-bottom: 8px; margin-bottom: 8px; border-bottom: 1px solid var(--border-hairline); flex-wrap: wrap; }
      .drag-grip { cursor: grab; color: var(--ink-muted); font-weight: 700; user-select: none; }
      .inserter-gap { display: flex; flex-direction: column; align-items: center; padding: 6px 0; }
      .gap-plus-btn { border: 1px dashed var(--border-strong); background: var(--bg-canvas); color: var(--ink-muted); border-radius: 999px; padding: 3px 12px; font: inherit; font-size: 12px; font-weight: 600; cursor: pointer; }
      .gap-plus-btn:hover { border-color: var(--accent-primary); color: var(--accent-primary); background: var(--accent-soft); }
      .gap-popover { margin-top: 8px; padding: 10px; display: flex; flex-wrap: wrap; gap: 6px; justify-content: center; }
      .gap-option { display: inline-flex; align-items: center; gap: 6px; padding: 6px 10px; border-radius: var(--radius-md); border: 1px solid var(--border-hairline); background: var(--bg-canvas); font: inherit; font-size: 12px; font-weight: 600; cursor: pointer; }
      .rail-heading { margin: 0 0 10px; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: var(--ink-muted); }
      .divider { border: 0; border-top: 1px solid var(--border-hairline); margin: 14px 0; }
      .input-with-btn .studio-input { flex: 1; min-width: 0; }
      .revision-row { padding: 7px 0; border-bottom: 1px solid var(--border-hairline); font-size: 12px; }
      .rev-time { color: var(--ink-secondary); overflow: hidden; text-overflow: ellipsis; }
      @media (max-width: 1180px) {
        .studio-layout, .studio-layout.left-collapsed, .studio-layout.right-collapsed { grid-template-columns: 1fr; }
        .side-panel { position: static; max-height: none; }
      }
    `,
  ],
})
export class PageEditorComponent implements OnInit, OnDestroy, HasUnsavedChanges {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(CmsApiService);

  readonly blockDefinitions = BLOCK_DEFINITIONS;
  readonly defaultThemes = DEFAULT_THEMES;

  readonly page = signal<Page | null>(null);
  readonly site = signal<Site | null>(null);
  readonly siteSlug = signal<string | null>(null);
  readonly siteCategoryNames = signal<string[]>([]);
  readonly translations = signal<PageTranslation[]>([]);
  readonly activeLocale = signal('en');
  readonly availableLocales = computed<SiteLocaleDefinition[]>(() => {
    const s = this.site();
    const def = s?.settings.defaultLocale ?? 'en';
    const configured = s?.settings.supportedLocales;
    return configured && configured.length > 0
      ? configured
      : [{ code: def, name: def.toUpperCase(), nativeName: def.toUpperCase(), dir: 'ltr' }];
  });
  readonly isDefaultLocale = computed(
    () => this.activeLocale() === (this.site()?.settings.defaultLocale ?? 'en'),
  );
  readonly blocks = signal<PageBlock[]>([]);
  readonly selectedBlockId = signal<string | null>(null);
  readonly undoStack = signal<PageBlock[][]>([]);
  readonly redoStack = signal<PageBlock[][]>([]);
  readonly revisions = signal<PageRevision[]>([]);

  readonly deviceMode = signal<'desktop' | 'tablet' | 'mobile'>('desktop');
  readonly leftPanelTab = signal<'blocks' | 'outline'>('blocks');
  readonly inspectorTab = signal<'block' | 'page'>('block');
  readonly leftPanelOpen = signal(true);
  readonly rightPanelOpen = signal(true);
  readonly blockSearch = signal('');
  readonly openGapIndex = signal<number | null>(null);
  readonly dragOverIndex = signal<number | null>(null);
  readonly mediaPickerTarget = signal<EditorMediaTarget | null>(null);

  readonly title = signal('');
  readonly slug = signal('');
  readonly seoTitle = signal('');
  readonly seoDescription = signal('');
  readonly seoImageUrl = signal('');
  readonly canonicalUrl = signal('');
  readonly sortOrder = signal(0);

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly dirty = signal(false);
  readonly error = signal<string | null>(null);
  readonly feedback = signal<string | null>(null);

  scheduleLocal = '';
  private dragFromIndex: number | null = null;
  private autosaveTimer: ReturnType<typeof setTimeout> | null = null;

  readonly selectedBlock = computed(() => {
    const id = this.selectedBlockId();
    return this.blocks().find((b) => b.id === id) ?? null;
  });

  readonly filteredDefinitions = computed(() => {
    const q = this.blockSearch().trim().toLowerCase();
    if (!q) return this.blockDefinitions;
    return this.blockDefinitions.filter(
      (d) =>
        d.label.toLowerCase().includes(q) ||
        d.description.toLowerCase().includes(q) ||
        d.type.toLowerCase().includes(q),
    );
  });

  readonly livePagePath = computed(() => {
    const p = this.page();
    const sSlug = this.siteSlug();
    if (!p || !sSlug || p.status !== 'published') return null;
    return `/sites/${sSlug}/${p.slug}`;
  });

  readonly themeTokens = computed(() => resolveSiteThemeTokens(this.site()?.theme));
  readonly activeThemeId = computed(() => detectActiveThemeId(this.site()?.theme));
  readonly pageSeoAudit = computed(() =>
    auditPageSeo({
      pageTitle: this.title() || this.page()?.title || 'Page',
      pageSlug: this.slug() || this.page()?.slug || 'home',
      seoTitle: this.seoTitle(),
      seoDescription: this.seoDescription(),
      seoImageUrl: this.seoImageUrl(),
      canonicalUrl: this.canonicalUrl(),
      blocks: this.blocks(),
      siteTitle: this.site()?.title,
      siteSettings: this.site()?.settings,
    }),
  );
  readonly seoPreviewUrl = computed(
    () => `https://yoursite.com/sites/${this.siteSlug() ?? 'site'}/${this.slug() || 'home'}`,
  );

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.dirty()) {
      event.preventDefault();
    }
  }

  @HostListener('document:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    if (!(event.ctrlKey || event.metaKey)) return;
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
      return;
    }
    if (event.key.toLowerCase() === 'z' && !event.shiftKey) {
      event.preventDefault();
      this.undo();
    } else if ((event.key.toLowerCase() === 'z' && event.shiftKey) || event.key.toLowerCase() === 'y') {
      event.preventDefault();
      this.redo();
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
        this.seoImageUrl.set(p.seoImageUrl ?? '');
        this.canonicalUrl.set(p.canonicalUrl ?? '');
        this.sortOrder.set(p.sortOrder);
        this.selectedBlockId.set(p.blocks[0]?.id ?? null);
        this.loading.set(false);

        const requestedLang = this.route.snapshot.queryParamMap?.get('lang')?.trim().toLowerCase();

        if (typeof this.api.getSite === 'function') {
          this.api.getSite(p.siteId).subscribe({
            next: (site) => {
              this.site.set(site);
              this.siteSlug.set(site.slug);
              const defLoc = site.settings.defaultLocale ?? 'en';
              if (requestedLang && requestedLang !== defLoc) {
                this.activeLocale.set(requestedLang);
              } else {
                this.activeLocale.set(defLoc);
              }
            },
            error: () => {},
          });
        }
        if (typeof this.api.listPageTranslations === 'function') {
          this.api.listPageTranslations(p.id).subscribe({
            next: (trs) => {
              this.translations.set(trs);
              if (requestedLang && requestedLang !== (this.site()?.settings.defaultLocale ?? 'en')) {
                this.applyLocaleToEditor(requestedLang, p, trs);
              }
            },
            error: () => {},
          });
        }
        if (typeof this.api.listCategories === 'function') {
          this.api.listCategories(p.siteId).subscribe({
            next: (cats) => this.siteCategoryNames.set(cats.map((c) => c.name)),
            error: () => {},
          });
        }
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

  blockIcon(type: BlockType): string {
    switch (type) {
      case 'hero':
        return '✦';
      case 'text':
        return '¶';
      case 'image':
        return '🖼';
      case 'gallery':
        return '☷';
      case 'button':
        return '▢';
      case 'contact_form':
        return '✉';
      case 'footer':
        return '▬';
      case 'facebook_post':
        return 'f';
    }
  }

  blockLabel(block: PageBlock): string {
    return this.blockDefinitions.find((d) => d.type === block.type)?.label ?? block.type;
  }

  blockSummary(block: PageBlock): string {
    switch (block.type) {
      case 'hero':
      case 'text':
      case 'gallery':
      case 'contact_form':
        return this.strProp(block, 'heading') || block.id;
      case 'image':
        return this.strProp(block, 'alt') || 'Image';
      case 'button':
        return this.strProp(block, 'label') || 'Button';
      case 'footer':
        return this.strProp(block, 'copyrightText') || 'Footer';
      case 'facebook_post':
        return this.strProp(block, 'authorName') || this.strProp(block, 'heading') || 'Facebook Post';
    }
  }

  selectBlock(blockId: string): void {
    this.selectedBlockId.set(blockId);
    this.inspectorTab.set('block');
    this.openGapIndex.set(null);
  }

  addBlock(type: BlockType): void {
    const selectedIdx = this.blocks().findIndex((b) => b.id === this.selectedBlockId());
    const insertIdx = selectedIdx >= 0 ? selectedIdx + 1 : this.blocks().length;
    this.insertBlockAt(type, insertIdx);
  }

  insertBlockAt(type: BlockType, index: number): void {
    this.pushUndoSnapshot();
    const block = createDefaultBlock(type);
    const list = [...this.blocks()];
    const clampedIndex = Math.max(0, Math.min(index, list.length));
    list.splice(clampedIndex, 0, block);
    this.blocks.set(list);
    this.selectedBlockId.set(block.id);
    this.inspectorTab.set('block');
    this.openGapIndex.set(null);
    this.markDirtyAndScheduleAutosave();
  }

  duplicateBlock(index: number): void {
    const source = this.blocks().at(index);
    if (!source) return;
    this.pushUndoSnapshot();
    const copy = createDefaultBlock(source.type);
    const duplicated: PageBlock = {
      id: copy.id,
      type: source.type,
      props: structuredClone(source.props),
    };
    const list = [...this.blocks()];
    list.splice(index + 1, 0, duplicated);
    this.blocks.set(list);
    this.selectedBlockId.set(duplicated.id);
    this.markDirtyAndScheduleAutosave();
  }

  moveBlock(index: number, delta: -1 | 1): void {
    this.moveBlockTo(index, index + delta);
  }

  moveBlockTo(fromIndex: number, toIndex: number): void {
    const list = [...this.blocks()];
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= list.length ||
      toIndex >= list.length
    ) {
      return;
    }
    const [moved] = list.splice(fromIndex, 1);
    if (!moved) return;
    this.pushUndoSnapshot();
    list.splice(toIndex, 0, moved);
    this.blocks.set(list);
    this.markDirtyAndScheduleAutosave();
  }

  removeBlock(index: number): void {
    const current = this.blocks().at(index);
    if (!current) return;
    this.pushUndoSnapshot();
    this.blocks.update((list) => list.filter((_, i) => i !== index));
    if (this.selectedBlockId() === current.id) {
      this.selectedBlockId.set(this.blocks()[Math.max(0, index - 1)]?.id ?? null);
    }
    this.markDirtyAndScheduleAutosave();
  }

  updateSelectedProp(key: string, value: unknown): void {
    const selectedId = this.selectedBlockId();
    if (!selectedId) return;
    this.updateBlockProp(selectedId, key, value);
  }

  updateBlockProp(blockId: string, key: string, value: unknown): void {
    this.pushUndoSnapshot();
    this.blocks.update((list) =>
      list.map((b) => {
        if (b.id !== blockId) return b;
        const filtered = Object.entries(b.props).filter(([k]) => k !== key);
        const nextProps =
          value === undefined
            ? Object.fromEntries(filtered)
            : Object.fromEntries([...filtered, [key, value]]);
        return { ...b, props: nextProps };
      }),
    );
    this.markDirtyAndScheduleAutosave();
  }

  toggleGapInserter(index: number): void {
    this.openGapIndex.update((curr) => (curr === index ? null : index));
  }

  onDragStart(event: DragEvent, index: number): void {
    this.dragFromIndex = index;
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', String(index));
    }
  }

  onDragOver(event: DragEvent, index: number): void {
    if (this.dragFromIndex === null) return;
    event.preventDefault();
    if (this.dragOverIndex() !== index) {
      this.dragOverIndex.set(index);
    }
  }

  onDragLeave(index: number): void {
    if (this.dragOverIndex() === index) {
      this.dragOverIndex.set(null);
    }
  }

  onDrop(event: DragEvent, toIndex: number): void {
    event.preventDefault();
    const fromIndex = this.dragFromIndex;
    this.dragFromIndex = null;
    this.dragOverIndex.set(null);
    if (fromIndex !== null && fromIndex !== toIndex) {
      this.moveBlockTo(fromIndex, toIndex);
    }
  }

  onDragEnd(): void {
    this.dragFromIndex = null;
    this.dragOverIndex.set(null);
  }

  onMetaChange(
    field: 'title' | 'slug' | 'seoTitle' | 'seoDescription' | 'seoImageUrl' | 'canonicalUrl',
    value: string,
  ): void {
    if (field === 'title') this.title.set(value);
    if (field === 'slug') this.slug.set(value);
    if (field === 'seoTitle') this.seoTitle.set(value);
    if (field === 'seoDescription') this.seoDescription.set(value);
    if (field === 'seoImageUrl') this.seoImageUrl.set(value);
    if (field === 'canonicalUrl') this.canonicalUrl.set(value);
    this.markDirtyAndScheduleAutosave();
  }

  autoFillSeo(): void {
    const suggestion = suggestSeoFromPage({
      pageTitle: this.title() || this.page()?.title || 'Page',
      siteTitle: this.site()?.title,
      blocks: this.blocks(),
    });
    if (!this.seoTitle().trim()) this.seoTitle.set(suggestion.seoTitle);
    if (!this.seoDescription().trim()) this.seoDescription.set(suggestion.seoDescription);
    if (!this.seoImageUrl().trim() && suggestion.seoImageUrl) {
      this.seoImageUrl.set(suggestion.seoImageUrl);
    }
    this.markDirtyAndScheduleAutosave();
  }

  onSortOrderChange(value: number): void {
    const parsed = Number.isFinite(Number(value)) ? Math.max(0, Math.min(10_000, Math.trunc(Number(value)))) : 0;
    this.sortOrder.set(parsed);
    this.markDirtyAndScheduleAutosave();
  }

  undo(): void {
    const stack = this.undoStack();
    const previous = stack[stack.length - 1];
    if (!previous) return;
    this.redoStack.update((r) => [...r.slice(-(MAX_UNDO_HISTORY - 1)), structuredClone(this.blocks())]);
    this.undoStack.set(stack.slice(0, -1));
    this.blocks.set(previous);
    this.markDirtyAndScheduleAutosave();
  }

  redo(): void {
    const stack = this.redoStack();
    const next = stack[stack.length - 1];
    if (!next) return;
    this.undoStack.update((u) => [...u.slice(-(MAX_UNDO_HISTORY - 1)), structuredClone(this.blocks())]);
    this.redoStack.set(stack.slice(0, -1));
    this.blocks.set(next);
    this.markDirtyAndScheduleAutosave();
  }

  saveDraft(): void {
    const current = this.page();
    if (!current) return;
    this.clearAutosaveTimer();

    this.saving.set(true);
    this.error.set(null);

    if (!this.isDefaultLocale() && typeof this.api.upsertPageTranslation === 'function') {
      const loc = this.activeLocale();
      this.api
        .upsertPageTranslation(current.id, loc, {
          title: this.title().trim() || current.title,
          seoTitle: this.seoTitle().trim() || null,
          seoDescription: this.seoDescription().trim() || null,
          blocks: this.blocks(),
          publish: false,
        })
        .subscribe({
          next: (tr) => {
            this.translations.update((list) => [
              ...list.filter((t) => t.locale !== tr.locale),
              tr,
            ]);
            this.saving.set(false);
            this.dirty.set(false);
            this.feedback.set(`Saved ${loc.toUpperCase()} draft translation.`);
          },
          error: (err: unknown) => {
            this.saving.set(false);
            this.error.set(this.extractError(err, 'Failed to save translation.'));
          },
        });
      return;
    }

    this.api.updatePage(current.id, this.buildUpdatePatch(current)).subscribe({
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
    this.clearAutosaveTimer();
    this.saving.set(true);
    this.error.set(null);

    if (!this.isDefaultLocale() && typeof this.api.upsertPageTranslation === 'function') {
      const loc = this.activeLocale();
      this.api
        .upsertPageTranslation(current.id, loc, {
          title: this.title().trim() || current.title,
          seoTitle: this.seoTitle().trim() || null,
          seoDescription: this.seoDescription().trim() || null,
          blocks: this.blocks(),
          publish: true,
        })
        .subscribe({
          next: (tr) => {
            this.translations.update((list) => [
              ...list.filter((t) => t.locale !== tr.locale),
              tr,
            ]);
            this.saving.set(false);
            this.dirty.set(false);
            this.feedback.set(`Published ${loc.toUpperCase()} translation.`);
          },
          error: (err: unknown) => {
            this.saving.set(false);
            this.error.set(this.extractError(err, 'Failed to publish translation.'));
          },
        });
      return;
    }

    const publishOp$ = this.dirty()
      ? this.api
          .updatePage(current.id, this.buildUpdatePatch(current))
          .pipe(switchMap(() => this.api.publishPage(current.id)))
      : this.api.publishPage(current.id);

    publishOp$.subscribe({
      next: (published) => {
        this.page.set(published);
        this.saving.set(false);
        this.dirty.set(false);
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

  clearSchedule(): void {
    const current = this.page();
    if (!current) return;
    this.api.schedulePage(current.id, null).subscribe({
      next: (updated) => {
        this.page.set(updated);
        this.scheduleLocal = '';
        this.feedback.set('Scheduled publish cleared.');
      },
      error: (err: unknown) => {
        this.error.set(this.extractError(err, 'Could not clear schedule.'));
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

  openPageTab(): void {
    this.inspectorTab.set('page');
    this.loadRevisions();
  }

  applyStudioThemeById(themeId: string): void {
    const currentSite = this.site();
    const preset = this.defaultThemes.find((t) => t.id === themeId);
    if (!currentSite || !preset) return;

    const nextTheme = {
      ...preset.theme,
      ...(currentSite.theme.logoUrl ? { logoUrl: currentSite.theme.logoUrl } : {}),
    };

    this.api.updateSite(currentSite.id, { theme: nextTheme }).subscribe({
      next: (updated) => {
        this.site.set(updated);
        this.feedback.set(`Applied "${preset.name}" theme to ${updated.title}.`);
      },
      error: (err: unknown) => {
        this.error.set(this.extractError(err, 'Failed to apply theme.'));
      },
    });
  }

  loadRevisions(): void {
    const current = this.page();
    if (!current) return;
    this.api.listRevisions(current.id).subscribe({
      next: (list) => this.revisions.set(list),
      error: () => {},
    });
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

  openMediaPicker(target: EditorMediaTarget): void {
    this.mediaPickerTarget.set(target);
  }

  onMediaPicked(item: MediaItem): void {
    const target = this.mediaPickerTarget();
    this.mediaPickerTarget.set(null);
    if (!target) return;

    if (target.kind === 'seo_image') {
      this.onMetaChange('seoImageUrl', item.url);
      return;
    }

    const block = this.selectedBlock();
    if (!block) return;

    if (target.kind === 'hero_bg') {
      this.updateBlockProp(block.id, 'backgroundImageUrl', item.url);
    } else if (target.kind === 'fb_image') {
      this.updateBlockProp(block.id, 'imageUrl', item.url);
    } else if (target.kind === 'fb_avatar') {
      this.updateBlockProp(block.id, 'authorAvatarUrl', item.url);
    } else if (target.kind === 'image_url') {
      this.pushUndoSnapshot();
      this.blocks.update((list) =>
        list.map((b) =>
          b.id === block.id
            ? {
                ...b,
                props: {
                  ...b.props,
                  url: item.url,
                  alt: item.altText || this.strProp(b, 'alt'),
                },
              }
            : b,
        ),
      );
      this.markDirtyAndScheduleAutosave();
    } else if (target.kind === 'gallery_item') {
      const currentImages = Array.isArray(block.props['images'])
        ? (block.props['images'] as GalleryImageItem[])
        : [];
      const updated = currentImages.map((img, i) =>
        i === target.index
          ? { ...img, url: item.url, alt: item.altText || img.alt }
          : img,
      );
      this.updateBlockProp(block.id, 'images', updated);
    }
  }

  switchEditingLocale(localeCode: string): void {
    const current = this.page();
    if (!current || localeCode === this.activeLocale()) return;
    this.clearAutosaveTimer();
    this.activeLocale.set(localeCode);
    this.applyLocaleToEditor(localeCode, current, this.translations());
    this.dirty.set(false);
    this.undoStack.set([]);
    this.redoStack.set([]);
  }

  private applyLocaleToEditor(
    localeCode: string,
    page: Page,
    translations: PageTranslation[],
  ): void {
    const defLoc = this.site()?.settings.defaultLocale ?? 'en';
    if (localeCode === defLoc) {
      this.title.set(page.title);
      this.seoTitle.set(page.seoTitle ?? '');
      this.seoDescription.set(page.seoDescription ?? '');
      this.blocks.set(structuredClone(page.blocks));
      this.selectedBlockId.set(page.blocks[0]?.id ?? null);
      return;
    }
    const existing = translations.find((t) => t.locale === localeCode);
    if (existing) {
      this.title.set(existing.title);
      this.seoTitle.set(existing.seoTitle ?? '');
      this.seoDescription.set(existing.seoDescription ?? '');
      this.blocks.set(structuredClone(existing.blocks));
      this.selectedBlockId.set(existing.blocks[0]?.id ?? null);
    } else {
      // Prefill from default language blocks so translating is immediate
      this.title.set(page.title);
      this.seoTitle.set(page.seoTitle ?? '');
      this.seoDescription.set(page.seoDescription ?? '');
      this.blocks.set(structuredClone(page.blocks));
      this.selectedBlockId.set(page.blocks[0]?.id ?? null);
    }
  }

  formatRevisionTime(iso: string): string {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? iso : d.toLocaleString();
  }

  private buildUpdatePatch(current: Page): Parameters<CmsApiService['updatePage']>[1] {
    return {
      title: this.title().trim() || current.title,
      slug: this.slug().trim() || current.slug,
      seoTitle: this.seoTitle().trim() || null,
      seoDescription: this.seoDescription().trim() || null,
      seoImageUrl: this.seoImageUrl().trim() || null,
      canonicalUrl: this.canonicalUrl().trim() || null,
      sortOrder: this.sortOrder(),
      blocks: this.blocks(),
    };
  }

  private pushUndoSnapshot(): void {
    const snapshot = structuredClone(this.blocks());
    this.undoStack.update((stack) => [...stack.slice(-(MAX_UNDO_HISTORY - 1)), snapshot]);
    this.redoStack.set([]);
  }

  private clearAutosaveTimer(): void {
    if (this.autosaveTimer) {
      clearTimeout(this.autosaveTimer);
      this.autosaveTimer = null;
    }
  }

  private markDirtyAndScheduleAutosave(): void {
    this.dirty.set(true);
    this.clearAutosaveTimer();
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

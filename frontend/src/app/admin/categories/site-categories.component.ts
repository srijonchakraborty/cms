import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { concatMap, from, toArray } from 'rxjs';
import type { ApiErrorBody, SiteCategory } from '../../core/models/cms.models';
import { AuthService } from '../../core/services/auth.service';
import { CmsApiService } from '../../core/services/cms-api.service';
import { toUrlSlug } from '../../core/utils/slugify';
import { StatusBannerComponent } from '../../shared/components/status-banner.component';

const CAKE_OCCASION_PRESETS: ReadonlyArray<{ name: string; description: string }> = [
  { name: 'Birthday', description: 'Birthday celebration cakes and custom piped messages.' },
  { name: 'Office Event', description: 'Corporate milestones, team parties, and office treats.' },
  { name: 'Anniversary', description: 'Romantic anniversary cakes and heart-shaped sponges.' },
  { name: 'Welcome', description: 'Warm welcome, homecoming, and farewell celebration cakes.' },
  { name: 'Marriage', description: 'Tiered wedding, reception, and marriage celebration cakes.' },
  { name: 'Halud', description: 'Vibrant marigold and floral Gaye Holud ceremony cakes.' },
];

@Component({
  selector: 'app-site-categories',
  standalone: true,
  imports: [ReactiveFormsModule, FormsModule, StatusBannerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="section-bar">
      <div>
        <h2 class="section-heading">Categories</h2>
        <p class="helper-note">
          Organize cakes and products by occasion (such as Birthday, Office Event, Anniversary,
          Welcome, Marriage, Halud) so visitors can filter your gallery.
        </p>
      </div>
      @if (canEdit() && missingPresets().length > 0) {
        <button
          class="studio-btn"
          type="button"
          [disabled]="saving()"
          (click)="addMissingPresets()"
        >
          + Add Cake Occasion Presets ({{ missingPresets().length }})
        </button>
      }
    </div>

    @if (feedback()) {
      <div class="alert-banner alert-success" role="status" style="margin-bottom: 12px;">
        {{ feedback() }}
      </div>
    }

    @if (canEdit()) {
      <section class="studio-card create-card" aria-labelledby="add-cat-heading">
        <h3 id="add-cat-heading" class="card-subhead">Add Category</h3>

        <div class="preset-chips" aria-label="Quick add cake occasion categories">
          <span class="preset-label">Quick add:</span>
          @for (preset of CAKE_OCCASIONS; track preset.name) {
            <button
              type="button"
              class="preset-chip"
              [disabled]="saving() || hasCategoryName(preset.name)"
              (click)="quickAddPreset(preset.name, preset.description)"
            >
              {{ hasCategoryName(preset.name) ? '✓ ' : '+ ' }}{{ preset.name }}
            </button>
          }
        </div>

        <form class="create-form" [formGroup]="createForm" (ngSubmit)="createCategory()" novalidate>
          <div class="field-group">
            <label class="field-label" for="cat-name">Category name</label>
            <input
              id="cat-name"
              class="studio-input"
              type="text"
              formControlName="name"
              placeholder="e.g. Halud"
              (input)="onNameInput()"
            />
          </div>
          <div class="field-group">
            <label class="field-label" for="cat-slug">URL slug</label>
            <input
              id="cat-slug"
              class="studio-input"
              type="text"
              formControlName="slug"
              placeholder="halud"
              (input)="slugTouched = true"
            />
          </div>
          <div class="field-group">
            <label class="field-label" for="cat-desc">Description (optional)</label>
            <input
              id="cat-desc"
              class="studio-input"
              type="text"
              formControlName="description"
              placeholder="Short note for this category"
            />
          </div>
          <div class="field-group">
            <label class="field-label" for="cat-order">Order</label>
            <input
              id="cat-order"
              class="studio-input"
              type="number"
              min="0"
              max="1000"
              formControlName="sortOrder"
            />
          </div>
          <div class="submit-wrap">
            <button class="studio-btn studio-btn-primary" type="submit" [disabled]="saving()">
              {{ saving() ? 'Saving…' : 'Add Category' }}
            </button>
          </div>
        </form>
      </section>
    }

    <app-status-banner
      [loading]="loading()"
      [error]="error()"
      [empty]="!loading() && !error() && categories().length === 0"
      loadingText="Loading categories…"
      emptyTitle="No categories yet"
      emptyDescription="Add categories like Birthday, Office Event, Anniversary, Welcome, Marriage, or Halud above."
    />

    @if (!loading() && categories().length > 0) {
      <div class="studio-card list-card">
        @for (cat of categories(); track cat.id) {
          <div class="cat-row">
            @if (editingId() === cat.id) {
              <div class="edit-grid">
                <div>
                  <label class="field-label" [for]="'edit-name-' + cat.id">Name</label>
                  <input
                    [id]="'edit-name-' + cat.id"
                    class="studio-input"
                    type="text"
                    [(ngModel)]="editName"
                  />
                </div>
                <div>
                  <label class="field-label" [for]="'edit-slug-' + cat.id">Slug</label>
                  <input
                    [id]="'edit-slug-' + cat.id"
                    class="studio-input"
                    type="text"
                    [(ngModel)]="editSlug"
                  />
                </div>
                <div>
                  <label class="field-label" [for]="'edit-desc-' + cat.id">Description</label>
                  <input
                    [id]="'edit-desc-' + cat.id"
                    class="studio-input"
                    type="text"
                    [(ngModel)]="editDescription"
                  />
                </div>
                <div>
                  <label class="field-label" [for]="'edit-order-' + cat.id">Order</label>
                  <input
                    [id]="'edit-order-' + cat.id"
                    class="studio-input"
                    type="number"
                    min="0"
                    max="1000"
                    [(ngModel)]="editSortOrder"
                  />
                </div>
                <div class="row-actions">
                  <button
                    class="studio-btn studio-btn-primary"
                    type="button"
                    [disabled]="saving()"
                    (click)="saveEdit(cat.id)"
                  >
                    Save
                  </button>
                  <button class="studio-btn" type="button" (click)="cancelEdit()">Cancel</button>
                </div>
              </div>
            } @else {
              <div class="cat-info">
                <div class="cat-title-line">
                  <strong class="cat-name">{{ cat.name }}</strong>
                  <span class="cat-slug">/{{ cat.slug }}</span>
                  <span class="badge badge-draft">Order {{ cat.sortOrder }}</span>
                </div>
                @if (cat.description) {
                  <p class="cat-desc">{{ cat.description }}</p>
                }
              </div>
              @if (canEdit()) {
                <div class="row-actions">
                  <button class="studio-btn" type="button" (click)="startEdit(cat)">Edit</button>
                  <button
                    class="studio-btn studio-btn-danger"
                    type="button"
                    [disabled]="saving()"
                    (click)="deleteCategory(cat)"
                  >
                    Delete
                  </button>
                </div>
              }
            }
          </div>
        }
      </div>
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
      .create-card {
        margin-bottom: 16px;
      }
      .card-subhead {
        margin: 0 0 10px;
        font-size: 14px;
        font-weight: 600;
      }
      .preset-chips {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px;
        margin-bottom: 14px;
      }
      .preset-label {
        font-size: 12px;
        color: var(--ink-secondary);
        font-weight: 500;
      }
      .preset-chip {
        border: 1px solid var(--border-strong);
        background: var(--bg-canvas);
        color: var(--ink-primary);
        border-radius: 999px;
        padding: 4px 10px;
        font-family: inherit;
        font-size: 12px;
        font-weight: 500;
        cursor: pointer;
      }
      .preset-chip:hover:not(:disabled) {
        border-color: var(--accent-primary);
        color: var(--accent-primary);
      }
      .preset-chip:disabled {
        opacity: 0.6;
        cursor: default;
      }
      .create-form {
        display: grid;
        grid-template-columns: 1.2fr 1fr 1.6fr 90px auto;
        gap: 10px;
        align-items: end;
      }
      .submit-wrap {
        padding-bottom: 14px;
      }
      .cat-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
        padding: 12px 0;
        border-top: 1px solid var(--border-hairline);
      }
      .cat-row:first-child {
        border-top: 0;
        padding-top: 0;
      }
      .cat-info {
        min-width: 0;
      }
      .cat-title-line {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }
      .cat-name {
        font-size: 14px;
      }
      .cat-slug {
        font-family: var(--font-mono);
        font-size: 12px;
        color: var(--ink-muted);
      }
      .cat-desc {
        margin: 4px 0 0;
        font-size: 12px;
        color: var(--ink-secondary);
      }
      .row-actions {
        display: flex;
        gap: 6px;
        flex-shrink: 0;
      }
      .edit-grid {
        width: 100%;
        display: grid;
        grid-template-columns: 1fr 1fr 1.5fr 80px auto;
        gap: 10px;
        align-items: end;
      }
      @media (max-width: 900px) {
        .create-form,
        .edit-grid {
          grid-template-columns: 1fr;
        }
        .submit-wrap {
          padding-bottom: 0;
        }
      }
    `,
  ],
})
export class SiteCategoriesComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(CmsApiService);
  private readonly auth = inject(AuthService);

  readonly CAKE_OCCASIONS = CAKE_OCCASION_PRESETS;

  private siteId = '';
  slugTouched = false;

  readonly categories = signal<SiteCategory[]>([]);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly feedback = signal<string | null>(null);

  readonly editingId = signal<string | null>(null);
  editName = '';
  editSlug = '';
  editDescription = '';
  editSortOrder = 0;

  readonly canEdit = computed(() => {
    const role = this.auth.user()?.role;
    return role === 'owner' || role === 'editor' || role === 'platform_admin';
  });

  readonly missingPresets = computed(() => {
    const existingNames = new Set(this.categories().map((c) => c.name.trim().toLowerCase()));
    return CAKE_OCCASION_PRESETS.filter((p) => !existingNames.has(p.name.toLowerCase()));
  });

  readonly createForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(80)]],
    slug: ['', [Validators.required, Validators.pattern(/^[a-z0-9-]+$/)]],
    description: ['', [Validators.maxLength(300)]],
    sortOrder: [0],
  });

  ngOnInit(): void {
    this.siteId = this.route.parent?.snapshot.paramMap.get('siteId') ?? '';
    if (!this.siteId) {
      this.loading.set(false);
      this.error.set('Missing site identifier.');
      return;
    }
    this.loadCategories();
  }

  hasCategoryName(name: string): boolean {
    const target = name.trim().toLowerCase();
    return this.categories().some((c) => c.name.trim().toLowerCase() === target);
  }

  onNameInput(): void {
    if (this.slugTouched) return;
    const rawName = this.createForm.controls.name.value;
    this.createForm.controls.slug.setValue(toUrlSlug(rawName));
  }

  createCategory(): void {
    if (this.createForm.invalid || !this.siteId) {
      this.createForm.markAllAsTouched();
      return;
    }
    const raw = this.createForm.getRawValue();
    this.saving.set(true);
    this.error.set(null);
    this.feedback.set(null);

    this.api
      .createCategory(this.siteId, {
        name: raw.name.trim(),
        slug: raw.slug.trim().toLowerCase(),
        description: raw.description.trim(),
        sortOrder: Number(raw.sortOrder) || 0,
      })
      .subscribe({
        next: (created) => {
          this.categories.update((list) => this.sortCategories([...list, created]));
          this.createForm.reset({
            name: '',
            slug: '',
            description: '',
            sortOrder: this.categories().length,
          });
          this.slugTouched = false;
          this.saving.set(false);
          this.feedback.set(`Category "${created.name}" added.`);
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.error.set(this.extractError(err, 'Failed to create category.'));
        },
      });
  }

  quickAddPreset(name: string, description: string): void {
    if (!this.siteId || this.hasCategoryName(name)) return;
    this.saving.set(true);
    this.error.set(null);
    this.feedback.set(null);

    this.api
      .createCategory(this.siteId, {
        name,
        slug: toUrlSlug(name),
        description,
        sortOrder: this.categories().length,
      })
      .subscribe({
        next: (created) => {
          this.categories.update((list) => this.sortCategories([...list, created]));
          this.saving.set(false);
          this.feedback.set(`Category "${created.name}" added.`);
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.error.set(this.extractError(err, `Failed to add "${name}".`));
        },
      });
  }

  addMissingPresets(): void {
    const missing = this.missingPresets();
    if (!this.siteId || missing.length === 0) return;

    this.saving.set(true);
    this.error.set(null);
    this.feedback.set(null);

    const startOrder = this.categories().length;
    from(missing.map((item, idx) => ({ ...item, sortOrder: startOrder + idx })))
      .pipe(
        concatMap((item) =>
          this.api.createCategory(this.siteId, {
            name: item.name,
            slug: toUrlSlug(item.name),
            description: item.description,
            sortOrder: item.sortOrder,
          }),
        ),
        toArray(),
      )
      .subscribe({
        next: (createdList) => {
          this.categories.update((list) => this.sortCategories([...list, ...createdList]));
          this.saving.set(false);
          this.feedback.set(`Added ${createdList.length} cake occasion categories.`);
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.error.set(this.extractError(err, 'Failed to add occasion presets.'));
          this.loadCategories();
        },
      });
  }

  startEdit(cat: SiteCategory): void {
    this.editingId.set(cat.id);
    this.editName = cat.name;
    this.editSlug = cat.slug;
    this.editDescription = cat.description;
    this.editSortOrder = cat.sortOrder;
  }

  cancelEdit(): void {
    this.editingId.set(null);
  }

  saveEdit(categoryId: string): void {
    const name = this.editName.trim();
    const slug = this.editSlug.trim().toLowerCase();
    if (!name || !slug) {
      this.error.set('Category name and slug are required.');
      return;
    }

    this.saving.set(true);
    this.error.set(null);
    this.feedback.set(null);

    this.api
      .updateCategory(categoryId, {
        name,
        slug,
        description: this.editDescription.trim(),
        sortOrder: Number(this.editSortOrder) || 0,
      })
      .subscribe({
        next: (updated) => {
          this.categories.update((list) =>
            this.sortCategories(list.map((c) => (c.id === updated.id ? updated : c))),
          );
          this.editingId.set(null);
          this.saving.set(false);
          this.feedback.set(`Updated "${updated.name}".`);
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.error.set(this.extractError(err, 'Failed to update category.'));
        },
      });
  }

  deleteCategory(cat: SiteCategory): void {
    this.saving.set(true);
    this.error.set(null);
    this.feedback.set(null);

    this.api.deleteCategory(cat.id).subscribe({
      next: () => {
        this.categories.update((list) => list.filter((c) => c.id !== cat.id));
        this.saving.set(false);
        this.feedback.set(`Deleted "${cat.name}".`);
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.error.set(this.extractError(err, 'Failed to delete category.'));
      },
    });
  }

  private loadCategories(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.listCategories(this.siteId).subscribe({
      next: (cats) => {
        this.categories.set(this.sortCategories(cats));
        this.createForm.controls.sortOrder.setValue(cats.length);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.error.set(this.extractError(err, 'Failed to load categories.'));
      },
    });
  }

  private sortCategories(list: SiteCategory[]): SiteCategory[] {
    return [...list].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  }

  private extractError(err: unknown, fallback: string): string {
    if (err instanceof HttpErrorResponse) {
      const body = err.error as ApiErrorBody | undefined;
      if (body?.error?.message) return body.error.message;
    }
    return fallback;
  }
}

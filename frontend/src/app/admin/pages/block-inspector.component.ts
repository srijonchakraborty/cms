import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { PageBlock } from '../../core/models/cms.models';
import { toFieldKey } from '../../core/utils/slugify';
import { RichTextEditorComponent } from './rich-text-editor.component';

export interface GalleryImageItem {
  url: string;
  alt: string;
  caption?: string;
  category?: string;
}

const CAKE_CATEGORY_SUGGESTIONS = [
  'Birthday',
  'Office Event',
  'Anniversary',
  'Welcome',
  'Marriage',
  'Halud',
] as const;

export interface ContactFieldItem {
  name: string;
  label: string;
  type: 'text' | 'email' | 'textarea' | 'url';
  required?: boolean;
}

export interface FooterLinkItem {
  label: string;
  href: string;
}

export type MediaPickTarget =
  | { kind: 'hero_bg' }
  | { kind: 'image_url' }
  | { kind: 'gallery_item'; index: number }
  | { kind: 'fb_image' }
  | { kind: 'fb_avatar' };

@Component({
  selector: 'app-block-inspector',
  standalone: true,
  imports: [FormsModule, RichTextEditorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (block(); as b) {
      <div class="inspector-head">
        <span class="badge badge-draft">{{ b.type }}</span>
        <span class="insp-id">{{ b.id }}</span>
      </div>

      @switch (b.type) {
        @case ('hero') {
          <div class="field-group">
            <label class="field-label" for="insp-hero-heading">Heading</label>
            <input
              id="insp-hero-heading"
              class="studio-input"
              type="text"
              [ngModel]="strProp(b, 'heading')"
              (ngModelChange)="propChange.emit({ key: 'heading', value: $event })"
            />
          </div>
          <div class="field-group">
            <label class="field-label" for="insp-hero-sub">Subheading</label>
            <textarea
              id="insp-hero-sub"
              class="studio-textarea"
              rows="2"
              [ngModel]="strProp(b, 'subheading')"
              (ngModelChange)="optionalStrChange('subheading', $event)"
            ></textarea>
          </div>
          <div class="field-group">
            <label class="field-label" for="insp-hero-cta">Button label</label>
            <input
              id="insp-hero-cta"
              class="studio-input"
              type="text"
              [ngModel]="strProp(b, 'ctaLabel')"
              (ngModelChange)="optionalStrChange('ctaLabel', $event)"
            />
          </div>
          <div class="field-group">
            <label class="field-label" for="insp-hero-href">Button link</label>
            <input
              id="insp-hero-href"
              class="studio-input"
              type="text"
              placeholder="#contact or /about"
              [ngModel]="strProp(b, 'ctaHref')"
              (ngModelChange)="optionalStrChange('ctaHref', $event)"
            />
          </div>
          <div class="field-group">
            <span class="field-label">Alignment</span>
            <div class="segmented">
              <button
                type="button"
                class="seg-btn"
                [class.active]="(strProp(b, 'align') || 'left') === 'left'"
                (click)="propChange.emit({ key: 'align', value: 'left' })"
              >
                Left
              </button>
              <button
                type="button"
                class="seg-btn"
                [class.active]="strProp(b, 'align') === 'center'"
                (click)="propChange.emit({ key: 'align', value: 'center' })"
              >
                Center
              </button>
            </div>
          </div>
          <div class="field-group">
            <label class="field-label" for="insp-hero-bg">Background image URL</label>
            <div class="input-with-btn">
              <input
                id="insp-hero-bg"
                class="studio-input"
                type="url"
                placeholder="https://..."
                [ngModel]="strProp(b, 'backgroundImageUrl')"
                (ngModelChange)="optionalStrChange('backgroundImageUrl', $event)"
              />
              <button
                class="studio-btn"
                type="button"
                (click)="pickMedia.emit({ kind: 'hero_bg' })"
              >
                Media
              </button>
            </div>
          </div>
        }

        @case ('text') {
          <div class="field-group">
            <label class="field-label" for="insp-text-heading">Section heading</label>
            <input
              id="insp-text-heading"
              class="studio-input"
              type="text"
              [ngModel]="strProp(b, 'heading')"
              (ngModelChange)="optionalStrChange('heading', $event)"
            />
          </div>
          <div class="field-group">
            <span class="field-label">Content</span>
            <app-rich-text-editor
              [value]="strProp(b, 'body')"
              (valueChange)="propChange.emit({ key: 'body', value: $event })"
            />
          </div>
        }

        @case ('image') {
          <div class="field-group">
            <label class="field-label" for="insp-img-url">Image URL (https://)</label>
            <div class="input-with-btn">
              <input
                id="insp-img-url"
                class="studio-input"
                type="url"
                [ngModel]="strProp(b, 'url')"
                (ngModelChange)="propChange.emit({ key: 'url', value: $event })"
              />
              <button
                class="studio-btn"
                type="button"
                (click)="pickMedia.emit({ kind: 'image_url' })"
              >
                Media
              </button>
            </div>
          </div>
          <div class="field-group">
            <label class="field-label" for="insp-img-alt">Alt text</label>
            <input
              id="insp-img-alt"
              class="studio-input"
              type="text"
              [ngModel]="strProp(b, 'alt')"
              (ngModelChange)="propChange.emit({ key: 'alt', value: $event })"
            />
          </div>
          <div class="field-group">
            <label class="field-label" for="insp-img-cap">Caption</label>
            <input
              id="insp-img-cap"
              class="studio-input"
              type="text"
              [ngModel]="strProp(b, 'caption')"
              (ngModelChange)="optionalStrChange('caption', $event)"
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
              [ngModel]="strProp(b, 'heading')"
              (ngModelChange)="optionalStrChange('heading', $event)"
            />
          </div>

          <label class="checkbox-row">
            <input
              type="checkbox"
              [ngModel]="b.props['showCategoryFilter'] !== false"
              (ngModelChange)="propChange.emit({ key: 'showCategoryFilter', value: $event })"
            />
            <span>Show category filter buttons on page</span>
          </label>

          <div class="subitem-card">
            <div class="subitem-bar">
              <span class="subitem-idx">Categories ({{ galleryCategories(b).length }})</span>
            </div>
            @if (galleryCategories(b).length > 0) {
              <div class="cat-chip-list">
                @for (cat of galleryCategories(b); track cat) {
                  <span class="cat-chip">
                    <span>{{ cat }}</span>
                    <button
                      type="button"
                      class="cat-chip-remove"
                      [attr.aria-label]="'Remove category ' + cat"
                      (click)="removeGalleryCategory(b, cat)"
                    >
                      ✕
                    </button>
                  </span>
                }
              </div>
            }
            <div class="field-group" style="margin-bottom: 8px;">
              <label class="field-label" for="insp-gal-new-cat">Add category</label>
              <div class="input-with-btn">
                <input
                  id="insp-gal-new-cat"
                  class="studio-input"
                  type="text"
                  placeholder="e.g. Halud"
                  [ngModel]="newGalleryCategory"
                  (ngModelChange)="newGalleryCategory = $event"
                  (keydown.enter)="$event.preventDefault(); addGalleryCategoryFromInput(b)"
                />
                <button
                  class="studio-btn"
                  type="button"
                  (click)="addGalleryCategoryFromInput(b)"
                >
                  + Add
                </button>
              </div>
            </div>
            <div class="cat-suggest-row">
              @for (preset of availableCategorySuggestions(b); track preset) {
                <button
                  type="button"
                  class="cat-suggest-btn"
                  (click)="addGalleryCategory(b, preset)"
                >
                  + {{ preset }}
                </button>
              }
            </div>
          </div>

          <div class="sublist-header">
            <span class="field-label">Images ({{ galleryImages(b).length }})</span>
            <button class="studio-btn" type="button" (click)="addGalleryImage(b)">
              + Add image
            </button>
          </div>

          @for (img of galleryImages(b); track $index; let idx = $index) {
            <div class="subitem-card">
              <div class="subitem-bar">
                <span class="subitem-idx">Image {{ idx + 1 }}</span>
                <div class="subitem-actions">
                  <button
                    class="studio-btn"
                    type="button"
                    (click)="pickMedia.emit({ kind: 'gallery_item', index: idx })"
                  >
                    Media
                  </button>
                  <button
                    class="studio-btn studio-btn-danger"
                    type="button"
                    aria-label="Remove gallery image"
                    (click)="removeGalleryImage(b, idx)"
                  >
                    ✕
                  </button>
                </div>
              </div>
              <div class="field-group">
                <label class="field-label" [for]="'gal-url-' + idx">URL</label>
                <input
                  [id]="'gal-url-' + idx"
                  class="studio-input"
                  type="url"
                  [ngModel]="img.url"
                  (ngModelChange)="updateGalleryImage(b, idx, 'url', $event)"
                />
              </div>
              <div class="field-group">
                <label class="field-label" [for]="'gal-alt-' + idx">Alt text / Title</label>
                <input
                  [id]="'gal-alt-' + idx"
                  class="studio-input"
                  type="text"
                  [ngModel]="img.alt"
                  (ngModelChange)="updateGalleryImage(b, idx, 'alt', $event)"
                />
              </div>
              <div class="field-group">
                <label class="field-label" [for]="'gal-cat-' + idx">Category</label>
                <select
                  [id]="'gal-cat-' + idx"
                  class="studio-select"
                  [ngModel]="img.category ?? ''"
                  (ngModelChange)="onGalleryItemCategorySelect(b, idx, $event)"
                >
                  <option value="">Uncategorized</option>
                  @for (cat of assignableCategories(b, img.category); track cat) {
                    <option [value]="cat">{{ cat }}</option>
                  }
                </select>
              </div>
              <div class="field-group" style="margin-bottom: 0;">
                <label class="field-label" [for]="'gal-cap-' + idx">Caption</label>
                <input
                  [id]="'gal-cap-' + idx"
                  class="studio-input"
                  type="text"
                  [ngModel]="img.caption ?? ''"
                  (ngModelChange)="updateGalleryImage(b, idx, 'caption', $event)"
                />
              </div>
            </div>
          }
        }

        @case ('button') {
          <div class="field-group">
            <label class="field-label" for="insp-btn-label">Label</label>
            <input
              id="insp-btn-label"
              class="studio-input"
              type="text"
              [ngModel]="strProp(b, 'label')"
              (ngModelChange)="propChange.emit({ key: 'label', value: $event })"
            />
          </div>
          <div class="field-group">
            <label class="field-label" for="insp-btn-sub">Subtitle (for large links)</label>
            <input
              id="insp-btn-sub"
              class="studio-input"
              type="text"
              placeholder="Optional description under large link"
              [ngModel]="strProp(b, 'subtitle')"
              (ngModelChange)="optionalStrChange('subtitle', $event)"
            />
          </div>
          <div class="field-group">
            <label class="field-label" for="insp-btn-href">Link URL</label>
            <input
              id="insp-btn-href"
              class="studio-input"
              type="text"
              [ngModel]="strProp(b, 'href')"
              (ngModelChange)="propChange.emit({ key: 'href', value: $event })"
            />
          </div>
          <div class="field-group">
            <label class="field-label" for="insp-btn-size">Button / Link Size</label>
            <select
              id="insp-btn-size"
              class="studio-select"
              [ngModel]="strProp(b, 'size') || 'standard'"
              (ngModelChange)="propChange.emit({ key: 'size', value: $event })"
            >
              <option value="standard">Standard Button</option>
              <option value="large">Large Feature Reference Link</option>
            </select>
          </div>
          <div class="field-group">
            <label class="field-label" for="insp-btn-var">Style variant</label>
            <select
              id="insp-btn-var"
              class="studio-select"
              [ngModel]="strProp(b, 'variant') || 'primary'"
              (ngModelChange)="propChange.emit({ key: 'variant', value: $event })"
            >
              <option value="primary">Primary</option>
              <option value="secondary">Secondary</option>
              <option value="outline">Outline</option>
            </select>
          </div>
          <label class="checkbox-row">
            <input
              type="checkbox"
              [ngModel]="boolProp(b, 'openInNewTab')"
              (ngModelChange)="propChange.emit({ key: 'openInNewTab', value: $event })"
            />
            <span>Open link in new tab</span>
          </label>
        }

        @case ('contact_form') {
          <div class="field-group">
            <label class="field-label" for="insp-cf-head">Form heading</label>
            <input
              id="insp-cf-head"
              class="studio-input"
              type="text"
              [ngModel]="strProp(b, 'heading')"
              (ngModelChange)="optionalStrChange('heading', $event)"
            />
          </div>
          <div class="field-group">
            <label class="field-label" for="insp-cf-key">Form key (a-z, 0-9, _ or -)</label>
            <input
              id="insp-cf-key"
              class="studio-input"
              type="text"
              [ngModel]="strProp(b, 'formKey')"
              (ngModelChange)="propChange.emit({ key: 'formKey', value: $event })"
            />
          </div>
          <div class="field-group">
            <label class="field-label" for="insp-cf-btn">Submit button label</label>
            <input
              id="insp-cf-btn"
              class="studio-input"
              type="text"
              [ngModel]="strProp(b, 'submitLabel')"
              (ngModelChange)="optionalStrChange('submitLabel', $event)"
            />
          </div>

          <div class="subitem-card">
            <div class="subitem-bar">
              <span class="subitem-idx">Featured Reference Link (Large Link)</span>
            </div>
            <div class="field-group">
              <label class="field-label" for="insp-cf-ref-lbl">Reference Link Title</label>
              <input
                id="insp-cf-ref-lbl"
                class="studio-input"
                type="text"
                placeholder="e.g. Browse Cake Designs & Photo Album"
                [ngModel]="strProp(b, 'referenceLabel')"
                (ngModelChange)="optionalStrChange('referenceLabel', $event)"
              />
            </div>
            <div class="field-group">
              <label class="field-label" for="insp-cf-ref-url">Reference URL</label>
              <input
                id="insp-cf-ref-url"
                class="studio-input"
                type="url"
                placeholder="https://... or /sites/..."
                [ngModel]="strProp(b, 'referenceUrl')"
                (ngModelChange)="optionalStrChange('referenceUrl', $event)"
              />
            </div>
            <div class="field-group">
              <label class="field-label" for="insp-cf-ref-desc">Short Description (optional)</label>
              <input
                id="insp-cf-ref-desc"
                class="studio-input"
                type="text"
                placeholder="Open catalogue before submitting order"
                [ngModel]="strProp(b, 'referenceDescription')"
                (ngModelChange)="optionalStrChange('referenceDescription', $event)"
              />
            </div>
            <label class="checkbox-row" style="margin-bottom: 0;">
              <input
                type="checkbox"
                [ngModel]="b.props['referenceOpenInNewTab'] !== false"
                (ngModelChange)="propChange.emit({ key: 'referenceOpenInNewTab', value: $event })"
              />
              <span>Open reference link in new tab</span>
            </label>
          </div>

          <div class="sublist-header">
            <span class="field-label">Fields ({{ contactFields(b).length }})</span>
            <div style="display: flex; gap: 6px;">
              <button class="studio-btn" type="button" (click)="addReferenceLinkField(b)">
                + Ref Link Field
              </button>
              <button class="studio-btn" type="button" (click)="addContactField(b)">
                + Add field
              </button>
            </div>
          </div>

          @for (field of contactFields(b); track $index; let idx = $index) {
            <div class="subitem-card">
              <div class="subitem-bar">
                <span class="subitem-idx">Field {{ idx + 1 }}</span>
                <button
                  class="studio-btn studio-btn-danger"
                  type="button"
                  [disabled]="contactFields(b).length <= 1"
                  aria-label="Remove form field"
                  (click)="removeContactField(b, idx)"
                >
                  ✕
                </button>
              </div>
              <div class="field-group">
                <label class="field-label" [for]="'cf-lbl-' + idx">Question / Label</label>
                <input
                  [id]="'cf-lbl-' + idx"
                  class="studio-input"
                  type="text"
                  [ngModel]="field.label"
                  (ngModelChange)="onFieldLabelChange(b, idx, $event)"
                />
              </div>
              <div class="field-group">
                <label class="field-label" [for]="'cf-type-' + idx">Answer box type</label>
                <select
                  [id]="'cf-type-' + idx"
                  class="studio-select"
                  [ngModel]="field.type"
                  (ngModelChange)="updateContactField(b, idx, { type: $event })"
                >
                  <option value="text">Short answer</option>
                  <option value="email">Email address</option>
                  <option value="url">Reference Link (Large URL)</option>
                  <option value="textarea">Long message</option>
                </select>
              </div>
              <label class="checkbox-row">
                <input
                  type="checkbox"
                  [ngModel]="!!field.required"
                  (ngModelChange)="updateContactField(b, idx, { required: $event })"
                />
                <span>Required field</span>
              </label>
            </div>
          }
        }

        @case ('footer') {
          <div class="field-group">
            <label class="field-label" for="insp-ft-copy">Copyright text</label>
            <input
              id="insp-ft-copy"
              class="studio-input"
              type="text"
              [ngModel]="strProp(b, 'copyrightText')"
              (ngModelChange)="propChange.emit({ key: 'copyrightText', value: $event })"
            />
          </div>

          <div class="sublist-header">
            <span class="field-label">Footer links ({{ footerLinks(b).length }})</span>
            <button class="studio-btn" type="button" (click)="addFooterLink(b)">
              + Add link
            </button>
          </div>

          @for (link of footerLinks(b); track $index; let idx = $index) {
            <div class="subitem-card">
              <div class="subitem-bar">
                <span class="subitem-idx">Link {{ idx + 1 }}</span>
                <button
                  class="studio-btn studio-btn-danger"
                  type="button"
                  aria-label="Remove footer link"
                  (click)="removeFooterLink(b, idx)"
                >
                  ✕
                </button>
              </div>
              <div class="field-group">
                <label class="field-label" [for]="'ft-lbl-' + idx">Label</label>
                <input
                  [id]="'ft-lbl-' + idx"
                  class="studio-input"
                  type="text"
                  [ngModel]="link.label"
                  (ngModelChange)="updateFooterLink(b, idx, 'label', $event)"
                />
              </div>
              <div class="field-group" style="margin-bottom: 0;">
                <label class="field-label" [for]="'ft-href-' + idx">URL</label>
                <input
                  [id]="'ft-href-' + idx"
                  class="studio-input"
                  type="text"
                  [ngModel]="link.href"
                  (ngModelChange)="updateFooterLink(b, idx, 'href', $event)"
                />
              </div>
            </div>
          }
        }

        @case ('facebook_post') {
          <div class="field-group">
            <label class="field-label" for="insp-fb-heading">Section heading</label>
            <input
              id="insp-fb-heading"
              class="studio-input"
              type="text"
              [ngModel]="strProp(b, 'heading')"
              (ngModelChange)="optionalStrChange('heading', $event)"
            />
          </div>
          <div class="field-group">
            <label class="field-label" for="insp-fb-url">Facebook Post URL</label>
            <input
              id="insp-fb-url"
              class="studio-input"
              type="url"
              placeholder="https://www.facebook.com/..."
              [ngModel]="strProp(b, 'postUrl')"
              (ngModelChange)="propChange.emit({ key: 'postUrl', value: $event })"
            />
          </div>
          <div class="field-group">
            <label class="field-label" for="insp-fb-author">Page / Author name</label>
            <input
              id="insp-fb-author"
              class="studio-input"
              type="text"
              [ngModel]="strProp(b, 'authorName')"
              (ngModelChange)="propChange.emit({ key: 'authorName', value: $event })"
            />
          </div>
          <div class="field-group">
            <label class="field-label" for="insp-fb-date">Date label</label>
            <input
              id="insp-fb-date"
              class="studio-input"
              type="text"
              placeholder="e.g. Today"
              [ngModel]="strProp(b, 'publishedDate')"
              (ngModelChange)="optionalStrChange('publishedDate', $event)"
            />
          </div>
          <div class="field-group">
            <label class="field-label" for="insp-fb-caption">Post caption / text</label>
            <textarea
              id="insp-fb-caption"
              class="studio-textarea"
              rows="4"
              [ngModel]="strProp(b, 'caption')"
              (ngModelChange)="propChange.emit({ key: 'caption', value: $event })"
            ></textarea>
          </div>
          <div class="field-group">
            <label class="field-label" for="insp-fb-img">Post photo URL</label>
            <div class="input-with-btn">
              <input
                id="insp-fb-img"
                class="studio-input"
                type="url"
                placeholder="https://..."
                [ngModel]="strProp(b, 'imageUrl')"
                (ngModelChange)="optionalStrChange('imageUrl', $event)"
              />
              <button
                class="studio-btn"
                type="button"
                (click)="pickMedia.emit({ kind: 'fb_image' })"
              >
                Media
              </button>
            </div>
          </div>
          <div class="field-group">
            <label class="field-label" for="insp-fb-avatar">Author avatar URL (optional)</label>
            <div class="input-with-btn">
              <input
                id="insp-fb-avatar"
                class="studio-input"
                type="url"
                placeholder="https://..."
                [ngModel]="strProp(b, 'authorAvatarUrl')"
                (ngModelChange)="optionalStrChange('authorAvatarUrl', $event)"
              />
              <button
                class="studio-btn"
                type="button"
                (click)="pickMedia.emit({ kind: 'fb_avatar' })"
              >
                Media
              </button>
            </div>
          </div>
          <div class="field-group">
            <label class="field-label" for="insp-fb-cta">Button label</label>
            <input
              id="insp-fb-cta"
              class="studio-input"
              type="text"
              placeholder="View on Facebook"
              [ngModel]="strProp(b, 'ctaLabel')"
              (ngModelChange)="optionalStrChange('ctaLabel', $event)"
            />
          </div>
          <div class="field-group">
            <span class="field-label">Card style</span>
            <div class="segmented">
              <button
                type="button"
                class="seg-btn"
                [class.active]="(strProp(b, 'displayStyle') || 'card') === 'card'"
                (click)="propChange.emit({ key: 'displayStyle', value: 'card' })"
              >
                Standard
              </button>
              <button
                type="button"
                class="seg-btn"
                [class.active]="strProp(b, 'displayStyle') === 'featured'"
                (click)="propChange.emit({ key: 'displayStyle', value: 'featured' })"
              >
                Featured
              </button>
            </div>
          </div>
        }
      }
    } @else {
      <p class="empty-insp">
        Click any block on the canvas to customize its content, media, and settings.
      </p>
    }
  `,
  styles: [
    `
      .inspector-head {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
        margin-bottom: 14px;
        padding-bottom: 10px;
        border-bottom: 1px solid var(--border-hairline);
      }
      .insp-id {
        font-family: var(--font-mono);
        font-size: 11px;
        color: var(--ink-muted);
      }
      .input-with-btn {
        display: flex;
        gap: 6px;
      }
      .input-with-btn .studio-input {
        flex: 1;
        min-width: 0;
      }
      .segmented {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 4px;
        padding: 3px;
        background: var(--bg-subtle);
        border-radius: var(--radius-md);
      }
      .seg-btn {
        border: 0;
        background: transparent;
        padding: 6px 8px;
        border-radius: var(--radius-sm);
        font-family: inherit;
        font-size: 12px;
        font-weight: 500;
        cursor: pointer;
        color: var(--ink-secondary);
      }
      .seg-btn.active {
        background: var(--bg-surface);
        color: var(--ink-primary);
        box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06);
      }
      .checkbox-row {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 12px;
        color: var(--ink-secondary);
        cursor: pointer;
        margin-bottom: 8px;
      }
      .sublist-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin: 12px 0 8px;
      }
      .subitem-card {
        padding: 10px;
        border: 1px solid var(--border-hairline);
        border-radius: var(--radius-md);
        background: var(--bg-canvas);
        margin-bottom: 8px;
      }
      .subitem-bar {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 8px;
      }
      .subitem-idx {
        font-size: 11px;
        font-weight: 700;
        text-transform: uppercase;
        color: var(--ink-muted);
      }
      .subitem-actions {
        display: flex;
        gap: 4px;
      }
      .cat-chip-list {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        margin-bottom: 8px;
      }
      .cat-chip {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 3px 8px;
        border-radius: 999px;
        background: var(--bg-surface);
        border: 1px solid var(--border-strong);
        font-size: 11px;
        font-weight: 600;
      }
      .cat-chip-remove {
        border: 0;
        background: transparent;
        color: var(--ink-muted);
        cursor: pointer;
        padding: 0;
        font-size: 11px;
        line-height: 1;
      }
      .cat-chip-remove:hover {
        color: var(--danger);
      }
      .cat-suggest-row {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
      }
      .cat-suggest-btn {
        border: 1px dashed var(--border-strong);
        background: transparent;
        color: var(--ink-secondary);
        border-radius: 999px;
        padding: 2px 8px;
        font-family: inherit;
        font-size: 11px;
        cursor: pointer;
      }
      .cat-suggest-btn:hover {
        border-color: var(--accent-primary);
        color: var(--accent-primary);
      }
      .empty-insp {
        margin: 0;
        font-size: 13px;
        color: var(--ink-secondary);
      }
    `,
  ],
})
export class BlockInspectorComponent {
  readonly block = input<PageBlock | null>(null);
  readonly siteCategories = input<string[]>([]);
  readonly propChange = output<{ key: string; value: unknown }>();
  readonly pickMedia = output<MediaPickTarget>();

  newGalleryCategory = '';

  strProp(block: PageBlock, key: string): string {
    const entry = Object.entries(block.props).find(([k]) => k === key);
    return typeof entry?.[1] === 'string' ? entry[1] : '';
  }

  boolProp(block: PageBlock, key: string): boolean {
    const entry = Object.entries(block.props).find(([k]) => k === key);
    return entry?.[1] === true;
  }

  optionalStrChange(key: string, value: string): void {
    this.propChange.emit({ key, value: value.trim().length > 0 ? value : undefined });
  }

  galleryCategories(block: PageBlock): string[] {
    const raw = block.props['categories'];
    if (!Array.isArray(raw)) return [];
    return raw.filter((c): c is string => typeof c === 'string' && c.trim().length > 0);
  }

  availableCategorySuggestions(block: PageBlock): string[] {
    const current = new Set(this.galleryCategories(block).map((c) => c.toLowerCase()));
    const combined: string[] = [];
    const seen = new Set<string>();
    for (const candidate of [...this.siteCategories(), ...CAKE_CATEGORY_SUGGESTIONS]) {
      const trimmed = candidate.trim();
      const key = trimmed.toLowerCase();
      if (!trimmed || current.has(key) || seen.has(key)) continue;
      seen.add(key);
      combined.push(trimmed);
    }
    return combined;
  }

  assignableCategories(block: PageBlock, currentItemCategory?: string): string[] {
    const result: string[] = [];
    const seen = new Set<string>();
    for (const candidate of [
      ...this.galleryCategories(block),
      ...this.siteCategories(),
      ...(currentItemCategory ? [currentItemCategory] : []),
    ]) {
      const trimmed = candidate.trim();
      const key = trimmed.toLowerCase();
      if (!trimmed || seen.has(key)) continue;
      seen.add(key);
      result.push(trimmed);
    }
    return result;
  }

  addGalleryCategoryFromInput(block: PageBlock): void {
    const name = this.newGalleryCategory.trim();
    if (!name) return;
    this.addGalleryCategory(block, name);
    this.newGalleryCategory = '';
  }

  addGalleryCategory(block: PageBlock, rawName: string): void {
    const name = rawName.trim();
    if (!name) return;
    const current = this.galleryCategories(block);
    if (current.some((c) => c.toLowerCase() === name.toLowerCase())) return;
    this.propChange.emit({ key: 'categories', value: [...current, name] });
  }

  removeGalleryCategory(block: PageBlock, categoryName: string): void {
    const next = this.galleryCategories(block).filter(
      (c) => c.toLowerCase() !== categoryName.toLowerCase(),
    );
    this.propChange.emit({ key: 'categories', value: next });
  }

  galleryImages(block: PageBlock): GalleryImageItem[] {
    const raw = block.props['images'];
    return Array.isArray(raw) ? (raw as GalleryImageItem[]) : [];
  }

  addGalleryImage(block: PageBlock): void {
    const defaultCategory = this.galleryCategories(block)[0];
    const next: GalleryImageItem[] = [
      ...this.galleryImages(block),
      {
        url: 'https://placehold.co/600x400/png',
        alt: 'New gallery image',
        caption: '',
        ...(defaultCategory ? { category: defaultCategory } : {}),
      },
    ];
    this.propChange.emit({ key: 'images', value: next });
  }

  onGalleryItemCategorySelect(block: PageBlock, index: number, value: string): void {
    const trimmed = value.trim();
    if (trimmed) {
      this.addGalleryCategory(block, trimmed);
    }
    const next = this.galleryImages(block).map((item, i) => {
      if (i !== index) return item;
      const updated: GalleryImageItem = {
        url: item.url,
        alt: item.alt,
        ...(item.caption ? { caption: item.caption } : {}),
        ...(trimmed ? { category: trimmed } : {}),
      };
      return updated;
    });
    this.propChange.emit({ key: 'images', value: next });
  }

  updateGalleryImage(
    block: PageBlock,
    index: number,
    field: keyof GalleryImageItem,
    value: string,
  ): void {
    const next = this.galleryImages(block).map((item, i) =>
      i === index ? { ...item, [field]: value } : item,
    );
    this.propChange.emit({ key: 'images', value: next });
  }

  removeGalleryImage(block: PageBlock, index: number): void {
    const next = this.galleryImages(block).filter((_, i) => i !== index);
    this.propChange.emit({ key: 'images', value: next });
  }

  contactFields(block: PageBlock): ContactFieldItem[] {
    const raw = block.props['fields'];
    return Array.isArray(raw) ? (raw as ContactFieldItem[]) : [];
  }

  addContactField(block: PageBlock): void {
    const idx = this.contactFields(block).length + 1;
    const next: ContactFieldItem[] = [
      ...this.contactFields(block),
      { name: `field_${idx}`, label: `Field ${idx}`, type: 'text', required: false },
    ];
    this.propChange.emit({ key: 'fields', value: next });
  }

  addReferenceLinkField(block: PageBlock): void {
    const current = this.contactFields(block);
    const hasRef = current.some((f) => f.name === 'reference_link');
    const name = hasRef ? `reference_link_${current.length + 1}` : 'reference_link';
    const next: ContactFieldItem[] = [
      ...current,
      { name, label: 'Design / Reference Link (URL)', type: 'url', required: false },
    ];
    this.propChange.emit({ key: 'fields', value: next });
  }

  updateContactField(
    block: PageBlock,
    index: number,
    patch: Partial<ContactFieldItem>,
  ): void {
    const next = this.contactFields(block).map((f, i) =>
      i === index ? { ...f, ...patch } : f,
    );
    this.propChange.emit({ key: 'fields', value: next });
  }

  onFieldLabelChange(block: PageBlock, index: number, label: string): void {
    const name = toFieldKey(label, `field_${index + 1}`);
    this.updateContactField(block, index, { label, name });
  }

  removeContactField(block: PageBlock, index: number): void {
    const current = this.contactFields(block);
    if (current.length <= 1) return;
    this.propChange.emit({ key: 'fields', value: current.filter((_, i) => i !== index) });
  }

  footerLinks(block: PageBlock): FooterLinkItem[] {
    const raw = block.props['links'];
    return Array.isArray(raw) ? (raw as FooterLinkItem[]) : [];
  }

  addFooterLink(block: PageBlock): void {
    const next = [...this.footerLinks(block), { label: 'New link', href: '/' }];
    this.propChange.emit({ key: 'links', value: next });
  }

  updateFooterLink(
    block: PageBlock,
    index: number,
    field: keyof FooterLinkItem,
    value: string,
  ): void {
    const next = this.footerLinks(block).map((item, i) =>
      i === index ? { ...item, [field]: value } : item,
    );
    this.propChange.emit({ key: 'links', value: next });
  }

  removeFooterLink(block: PageBlock, index: number): void {
    this.propChange.emit({
      key: 'links',
      value: this.footerLinks(block).filter((_, i) => i !== index),
    });
  }
}

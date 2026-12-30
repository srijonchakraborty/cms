import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  PLATFORM_ID,
  SecurityContext,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DomSanitizer } from '@angular/platform-browser';

function isSafeEditorHref(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if ((trimmed.startsWith('/') && !trimmed.startsWith('//')) || trimmed.startsWith('#')) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === 'https:' ||
      parsed.protocol === 'http:' ||
      parsed.protocol === 'mailto:'
    );
  } catch {
    return false;
  }
}

@Component({
  selector: 'app-rich-text-editor',
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="rte-shell">
      <div class="rte-toolbar" role="toolbar" aria-label="Text formatting">
        <button
          class="rte-btn"
          type="button"
          title="Bold"
          aria-label="Bold"
          [disabled]="htmlMode()"
          (mousedown)="onToolbarMouseDown($event)"
          (click)="exec('bold')"
        >
          <strong>B</strong>
        </button>
        <button
          class="rte-btn"
          type="button"
          title="Italic"
          aria-label="Italic"
          [disabled]="htmlMode()"
          (mousedown)="onToolbarMouseDown($event)"
          (click)="exec('italic')"
        >
          <em>I</em>
        </button>
        <button
          class="rte-btn"
          type="button"
          title="Underline"
          aria-label="Underline"
          [disabled]="htmlMode()"
          (mousedown)="onToolbarMouseDown($event)"
          (click)="exec('underline')"
        >
          <u>U</u>
        </button>
        <span class="rte-sep" aria-hidden="true"></span>
        <button
          class="rte-btn"
          type="button"
          title="Paragraph"
          aria-label="Paragraph"
          [disabled]="htmlMode()"
          (mousedown)="onToolbarMouseDown($event)"
          (click)="formatBlock('p')"
        >
          P
        </button>
        <button
          class="rte-btn"
          type="button"
          title="Heading 2"
          aria-label="Heading 2"
          [disabled]="htmlMode()"
          (mousedown)="onToolbarMouseDown($event)"
          (click)="formatBlock('h2')"
        >
          H2
        </button>
        <button
          class="rte-btn"
          type="button"
          title="Heading 3"
          aria-label="Heading 3"
          [disabled]="htmlMode()"
          (mousedown)="onToolbarMouseDown($event)"
          (click)="formatBlock('h3')"
        >
          H3
        </button>
        <span class="rte-sep" aria-hidden="true"></span>
        <button
          class="rte-btn"
          type="button"
          title="Bullet list"
          aria-label="Bullet list"
          [disabled]="htmlMode()"
          (mousedown)="onToolbarMouseDown($event)"
          (click)="exec('insertUnorderedList')"
        >
          • List
        </button>
        <button
          class="rte-btn"
          type="button"
          title="Numbered list"
          aria-label="Numbered list"
          [disabled]="htmlMode()"
          (mousedown)="onToolbarMouseDown($event)"
          (click)="exec('insertOrderedList')"
        >
          1. List
        </button>
        <button
          class="rte-btn"
          type="button"
          title="Quote"
          aria-label="Quote"
          [disabled]="htmlMode()"
          (mousedown)="onToolbarMouseDown($event)"
          (click)="formatBlock('blockquote')"
        >
          “Quote”
        </button>
        <button
          class="rte-btn"
          type="button"
          title="Insert link"
          aria-label="Insert link"
          [disabled]="htmlMode()"
          (mousedown)="onToolbarMouseDown($event)"
          (click)="toggleLinkBar()"
        >
          Link
        </button>
        <button
          class="rte-btn"
          type="button"
          title="Clear formatting"
          aria-label="Clear formatting"
          [disabled]="htmlMode()"
          (mousedown)="onToolbarMouseDown($event)"
          (click)="exec('removeFormat')"
        >
          Clear
        </button>
        <button
          class="rte-btn rte-html-toggle"
          type="button"
          [class.active]="htmlMode()"
          (click)="toggleHtmlMode()"
        >
          {{ htmlMode() ? 'Visual' : 'HTML' }}
        </button>
      </div>

      @if (showLinkBar() && !htmlMode()) {
        <div class="rte-link-bar">
          <label class="sr-only" for="rte-link-url">Link URL</label>
          <input
            id="rte-link-url"
            class="studio-input"
            type="text"
            placeholder="https://example.com or /about"
            [(ngModel)]="linkUrl"
          />
          <button class="studio-btn studio-btn-primary" type="button" (click)="applyLink()">
            Apply
          </button>
          <button class="studio-btn" type="button" (click)="showLinkBar.set(false)">
            Cancel
          </button>
        </div>
        @if (linkError()) {
          <div class="rte-link-err">{{ linkError() }}</div>
        }
      }

      @if (htmlMode()) {
        <textarea
          class="studio-textarea rte-source"
          rows="8"
          aria-label="Rich text HTML source"
          [ngModel]="value()"
          (ngModelChange)="onSourceChange($event)"
        ></textarea>
      } @else {
        <div
          #editable
          class="rte-surface"
          contenteditable="true"
          role="textbox"
          aria-multiline="true"
          aria-label="Rich text content"
          (input)="onSurfaceInput()"
        ></div>
      }
    </div>
  `,
  styles: [
    `
      .rte-shell {
        border: 1px solid var(--border-strong);
        border-radius: var(--radius-md);
        background: var(--bg-surface);
        overflow: hidden;
      }
      .rte-toolbar {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px;
        padding: 6px 8px;
        background: var(--bg-subtle);
        border-bottom: 1px solid var(--border-hairline);
      }
      .rte-btn {
        border: 1px solid transparent;
        background: transparent;
        border-radius: var(--radius-sm);
        padding: 4px 7px;
        font-family: inherit;
        font-size: 12px;
        color: var(--ink-primary);
        cursor: pointer;
      }
      .rte-btn:hover:not(:disabled) {
        background: var(--bg-surface);
        border-color: var(--border-hairline);
      }
      .rte-btn:disabled {
        opacity: 0.45;
        cursor: not-allowed;
      }
      .rte-btn.active {
        background: var(--accent-soft);
        color: var(--accent-primary);
        border-color: #bfdbfe;
      }
      .rte-html-toggle {
        margin-left: auto;
        font-family: var(--font-mono);
        font-size: 11px;
      }
      .rte-sep {
        width: 1px;
        height: 16px;
        background: var(--border-strong);
        margin: 0 2px;
      }
      .rte-link-bar {
        display: flex;
        gap: 6px;
        padding: 8px;
        background: var(--bg-canvas);
        border-bottom: 1px solid var(--border-hairline);
      }
      .rte-link-err {
        padding: 4px 8px 6px;
        font-size: 11px;
        color: var(--status-danger);
        background: var(--status-danger-bg);
      }
      .rte-surface {
        min-height: 160px;
        max-height: 360px;
        overflow-y: auto;
        padding: 10px 12px;
        font-size: 13px;
        line-height: 1.6;
        outline: none;
      }
      .rte-surface:focus {
        box-shadow: inset 0 0 0 2px rgba(29, 78, 216, 0.14);
      }
      .rte-source {
        border: 0;
        border-radius: 0;
        font-family: var(--font-mono);
        font-size: 12px;
      }
    `,
  ],
})
export class RichTextEditorComponent {
  private readonly sanitizer = inject(DomSanitizer);
  private readonly platformId = inject(PLATFORM_ID);

  readonly value = input<string>('');
  readonly valueChange = output<string>();

  readonly editableRef = viewChild<ElementRef<HTMLDivElement>>('editable');
  readonly htmlMode = signal(false);
  readonly showLinkBar = signal(false);
  readonly linkError = signal<string | null>(null);
  linkUrl = '';
  private lastEmittedHtml = '';

  constructor() {
    effect(() => {
      const incoming = this.value();
      const mode = this.htmlMode();
      const el = this.editableRef()?.nativeElement;
      if (!isPlatformBrowser(this.platformId) || mode || !el) {
        return;
      }
      if (incoming === this.lastEmittedHtml && el.childNodes.length > 0) {
        return;
      }
      this.renderSanitizedIntoSurface(el, incoming);
    });
  }

  onToolbarMouseDown(event: MouseEvent): void {
    // Keep text selection active in contenteditable when clicking toolbar buttons
    event.preventDefault();
  }

  exec(command: string, arg?: string): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const el = this.editableRef()?.nativeElement;
    if (!el) return;
    el.focus();
    document.execCommand(command, false, arg);
    this.onSurfaceInput();
  }

  formatBlock(tag: 'p' | 'h2' | 'h3' | 'blockquote'): void {
    this.exec('formatBlock', tag);
  }

  toggleLinkBar(): void {
    this.linkError.set(null);
    this.showLinkBar.set(!this.showLinkBar());
  }

  applyLink(): void {
    const url = this.linkUrl.trim();
    if (!isSafeEditorHref(url)) {
      this.linkError.set('Enter a valid http(s)://, mailto:, /, or # URL.');
      return;
    }
    this.linkError.set(null);
    this.exec('createLink', url);
    this.linkUrl = '';
    this.showLinkBar.set(false);
  }

  toggleHtmlMode(): void {
    this.htmlMode.update((m) => !m);
    this.lastEmittedHtml = '';
  }

  onSurfaceInput(): void {
    const el = this.editableRef()?.nativeElement;
    if (!el) return;
    const serialized = this.serializeSurface(el);
    this.lastEmittedHtml = serialized;
    this.valueChange.emit(serialized);
  }

  onSourceChange(raw: string): void {
    const sanitized = this.sanitizer.sanitize(SecurityContext.HTML, raw) ?? '';
    this.lastEmittedHtml = sanitized;
    this.valueChange.emit(sanitized);
  }

  private renderSanitizedIntoSurface(el: HTMLDivElement, rawHtml: string): void {
    const sanitized = this.sanitizer.sanitize(SecurityContext.HTML, rawHtml) ?? '';
    const parsed = new DOMParser().parseFromString(sanitized, 'text/html');
    const nodes = Array.from(parsed.body.childNodes).map((n) => document.importNode(n, true));
    el.replaceChildren(...nodes);
    this.lastEmittedHtml = rawHtml;
  }

  private serializeSurface(el: HTMLDivElement): string {
    const serializer = new XMLSerializer();
    const parts: string[] = [];
    for (const child of Array.from(el.childNodes)) {
      if (child.nodeType === Node.TEXT_NODE) {
        const text = child.textContent ?? '';
        if (text.trim()) {
          parts.push(`<p>${this.escapeText(text)}</p>`);
        }
      } else {
        const html = serializer.serializeToString(child).replace(/\s+xmlns="[^"]*"/g, '');
        parts.push(html);
      }
    }
    const combined = parts.join('');
    return this.sanitizer.sanitize(SecurityContext.HTML, combined) ?? '';
  }

  private escapeText(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }
}

import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import type { ApiErrorBody, MenuItem } from '../../core/models/cms.models';
import { CmsApiService } from '../../core/services/cms-api.service';
import { StatusBannerComponent } from '../../shared/components/status-banner.component';

@Component({
  selector: 'app-menu-editor',
  standalone: true,
  imports: [FormsModule, StatusBannerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="section-bar">
      <h2 class="section-heading">Navigation Menu</h2>
      <div class="actions">
        <button class="studio-btn" type="button" (click)="addItem()">+ Add link</button>
        <button class="studio-btn studio-btn-primary" type="button" [disabled]="saving()" (click)="save()">
          {{ saving() ? 'Saving…' : 'Save menu' }}
        </button>
      </div>
    </div>

    @if (savedMsg()) {
      <div class="alert-banner alert-success" role="status" style="margin-bottom: 12px;">
        {{ savedMsg() }}
      </div>
    }

    <app-status-banner [loading]="loading()" [error]="error()" loadingText="Loading menu…" />

    @if (!loading()) {
      <div class="studio-card">
        <div class="field-group" style="max-width: 300px;">
          <label class="field-label" for="menu-name">Menu name</label>
          <input id="menu-name" class="studio-input" type="text" [(ngModel)]="menuName" />
        </div>

        @for (item of items(); track item.id; let idx = $index) {
          <div class="menu-row">
            <input class="studio-input" type="text" [(ngModel)]="item.label" placeholder="Label (e.g. About)" />
            <input class="studio-input" type="text" [(ngModel)]="item.pageSlug" placeholder="Page slug (e.g. about)" />
            <input class="studio-input" type="text" [(ngModel)]="item.url" placeholder="Or external URL (https://...)" />
            <div class="row-btns">
              <button class="studio-btn" type="button" [disabled]="idx === 0" (click)="move(idx, -1)">↑</button>
              <button class="studio-btn" type="button" [disabled]="idx === items().length - 1" (click)="move(idx, 1)">↓</button>
              <button class="studio-btn studio-btn-danger" type="button" (click)="remove(idx)">Remove</button>
            </div>
          </div>
        } @empty {
          <p style="color: var(--ink-secondary); font-size: 13px;">No navigation items yet. Add one above.</p>
        }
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
      }
      .actions {
        display: flex;
        gap: 8px;
      }
      .menu-row {
        display: grid;
        grid-template-columns: 1fr 1fr 1.2fr auto;
        gap: 10px;
        align-items: center;
        padding: 10px 0;
        border-top: 1px solid var(--border-hairline);
      }
      .row-btns {
        display: flex;
        gap: 6px;
      }
      @media (max-width: 820px) {
        .menu-row {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
})
export class MenuEditorComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(CmsApiService);

  private siteId = '';
  menuName = 'Main Navigation';

  readonly items = signal<MenuItem[]>([]);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly savedMsg = signal<string | null>(null);

  ngOnInit(): void {
    this.siteId = this.route.parent?.snapshot.paramMap.get('siteId') ?? '';
    if (!this.siteId) return;

    this.api.listMenus(this.siteId).subscribe({
      next: (menus) => {
        const first = menus[0];
        if (first) {
          this.menuName = first.name;
          this.items.set(structuredClone(first.items));
        }
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.error.set(this.extractError(err, 'Failed to load menus.'));
      },
    });
  }

  addItem(): void {
    this.items.update((list) => [
      ...list,
      { id: `nav_${Date.now()}`, label: 'Home', pageSlug: 'home' },
    ]);
  }

  move(idx: number, delta: -1 | 1): void {
    const list = [...this.items()];
    const cur = list.at(idx);
    const target = list.at(idx + delta);
    if (!cur || !target) return;
    list.splice(idx, 1);
    list.splice(idx + delta, 0, cur);
    this.items.set(list);
  }

  remove(idx: number): void {
    this.items.update((list) => list.filter((_, i) => i !== idx));
  }

  save(): void {
    if (!this.siteId) return;
    this.saving.set(true);
    this.error.set(null);
    this.savedMsg.set(null);

    const cleanItems: MenuItem[] = this.items().map((i) => ({
      id: i.id,
      label: i.label.trim(),
      ...(i.pageSlug?.trim() ? { pageSlug: i.pageSlug.trim() } : {}),
      ...(i.url?.trim() ? { url: i.url.trim() } : {}),
    }));

    this.api.upsertMenu(this.siteId, { name: this.menuName.trim(), items: cleanItems }).subscribe({
      next: (saved) => {
        this.items.set(saved.items);
        this.saving.set(false);
        this.savedMsg.set('Navigation menu saved.');
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.error.set(this.extractError(err, 'Failed to save menu.'));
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

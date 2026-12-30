import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import type { Site } from '../../core/models/cms.models';
import { CmsApiService } from '../../core/services/cms-api.service';

@Component({
  selector: 'app-site-workspace',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="workspace-head">
      <div class="breadcrumb-row">
        <a routerLink="/admin" class="back-link">← All sites</a>
        @if (site(); as s) {
          <span class="sep">/</span>
          <h1 class="site-heading">{{ s.title }}</h1>
          <span class="badge" [class.badge-published]="s.isPublished" [class.badge-draft]="!s.isPublished">
            {{ s.isPublished ? 'Published' : 'Draft' }}
          </span>
        }
      </div>

      <nav class="tabs" aria-label="Site sections">
        <a class="tab" routerLink="pages" routerLinkActive="active">Pages</a>
        <a class="tab" routerLink="media" routerLinkActive="active">Media</a>
        <a class="tab" routerLink="menus" routerLinkActive="active">Menus</a>
        <a class="tab" routerLink="themes" routerLinkActive="active">Themes</a>
        <a class="tab" routerLink="settings" routerLinkActive="active">Settings</a>
        <a class="tab" routerLink="submissions" routerLinkActive="active">Submissions</a>
      </nav>
    </div>

    <router-outlet />
  `,
  styles: [
    `
      .workspace-head {
        margin-bottom: 20px;
        border-bottom: 1px solid var(--border-hairline);
      }
      .breadcrumb-row {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
        margin-bottom: 14px;
      }
      .back-link {
        font-size: 13px;
        font-weight: 500;
        color: var(--ink-secondary);
      }
      .sep {
        color: var(--border-strong);
      }
      .site-heading {
        margin: 0;
        font-size: 19px;
        font-weight: 600;
      }
      .tabs {
        display: flex;
        gap: 4px;
        flex-wrap: wrap;
      }
      .tab {
        padding: 8px 12px;
        font-size: 13px;
        font-weight: 500;
        color: var(--ink-secondary);
        border-bottom: 2px solid transparent;
        text-decoration: none;
      }
      .tab:hover {
        color: var(--ink-primary);
        text-decoration: none;
      }
      .tab.active {
        color: var(--accent-primary);
        border-bottom-color: var(--accent-primary);
        font-weight: 600;
      }
    `,
  ],
})
export class SiteWorkspaceComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(CmsApiService);

  readonly site = signal<Site | null>(null);

  ngOnInit(): void {
    const siteId = this.route.snapshot.paramMap.get('siteId');
    if (siteId) {
      this.api.getSite(siteId).subscribe({
        next: (s) => this.site.set(s),
        error: () => {},
      });
    }
  }
}

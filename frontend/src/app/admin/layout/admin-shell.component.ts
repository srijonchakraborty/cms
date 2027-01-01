import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { AuthService } from '../../core/services/auth.service';
import { CmsApiService } from '../../core/services/cms-api.service';
import { WorkspaceContextService } from '../../core/services/workspace-context.service';

@Component({
  selector: 'app-admin-shell',
  standalone: true,
  imports: [FormsModule, RouterOutlet, RouterLink, RouterLinkActive, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="shell">
      <aside class="sidebar" [class.open]="mobileNavOpen()" aria-label="Workspace navigation">
        <div class="sidebar-brand">
          <span class="brand-mark" aria-hidden="true">A</span>
          <div>
            <div class="brand-name">{{ 'brand.name' | t }}</div>
            <div class="brand-sub">{{ 'brand.subtitle' | t }}</div>
          </div>
        </div>

        <nav class="nav-list">
          <a
            class="nav-item"
            routerLink="/admin"
            routerLinkActive="active"
            [routerLinkActiveOptions]="{ exact: true }"
            (click)="mobileNavOpen.set(false)"
          >
            {{ 'nav.sites' | t }}
          </a>
          <a
            class="nav-item"
            routerLink="/admin/themes"
            routerLinkActive="active"
            (click)="mobileNavOpen.set(false)"
          >
            {{ 'nav.themes' | t }}
          </a>
          <a
            class="nav-item"
            routerLink="/admin/trash"
            routerLinkActive="active"
            (click)="mobileNavOpen.set(false)"
          >
            {{ 'nav.trash' | t }}
          </a>
          @if (user()?.role === 'owner' || user()?.role === 'platform_admin') {
            <a
              class="nav-item"
              routerLink="/admin/team"
              routerLinkActive="active"
              (click)="mobileNavOpen.set(false)"
            >
              {{ 'nav.team' | t }}
            </a>
          }
          @if (user()?.role === 'platform_admin') {
            <a
              class="nav-item"
              routerLink="/admin/workspaces"
              routerLinkActive="active"
              (click)="mobileNavOpen.set(false)"
            >
              {{ 'nav.workspaces' | t }}
            </a>
          }
          <a
            class="nav-item"
            routerLink="/admin/localization"
            routerLinkActive="active"
            (click)="mobileNavOpen.set(false)"
          >
            {{ 'nav.localization' | t }}
          </a>
          <a
            class="nav-item"
            routerLink="/admin/security"
            routerLinkActive="active"
            (click)="mobileNavOpen.set(false)"
          >
            {{ 'nav.security' | t }}
          </a>

          @if (user()?.role === 'platform_admin' || user()?.fcMenuEnabled) {
            <div class="nav-group">
            <button
              type="button"
              class="nav-item nav-group-toggle"
              [attr.aria-expanded]="fcNavOpen()"
              (click)="fcNavOpen.set(!fcNavOpen())"
            >
              <span>{{ 'nav.fcommerce' | t }}</span>
              <span>{{ fcNavOpen() ? '−' : '+' }}</span>
            </button>
            @if (fcNavOpen()) {
              <div class="nav-sublist">
                <a
                  class="nav-item nav-subitem"
                  routerLink="/admin/fc"
                  routerLinkActive="active"
                  [routerLinkActiveOptions]="{ exact: true }"
                  (click)="mobileNavOpen.set(false)"
                >
                  {{ 'fc.nav.overview' | t }}
                </a>
                <a
                  class="nav-item nav-subitem"
                  routerLink="/admin/fc/inbox"
                  routerLinkActive="active"
                  (click)="mobileNavOpen.set(false)"
                >
                  {{ 'fc.nav.inbox' | t }}
                </a>
                <a
                  class="nav-item nav-subitem"
                  routerLink="/admin/fc/quick-order"
                  routerLinkActive="active"
                  (click)="mobileNavOpen.set(false)"
                >
                  {{ 'fc.nav.quickOrder' | t }}
                </a>
                <a
                  class="nav-item nav-subitem"
                  routerLink="/admin/fc/orders"
                  routerLinkActive="active"
                  (click)="mobileNavOpen.set(false)"
                >
                  {{ 'fc.nav.orders' | t }}
                </a>
                @if (user()?.role === 'owner' || user()?.role === 'platform_admin') {
                  <a
                    class="nav-item nav-subitem"
                    routerLink="/admin/fc/onboarding"
                    routerLinkActive="active"
                    (click)="mobileNavOpen.set(false)"
                  >
                    {{ 'fc.nav.onboarding' | t }}
                  </a>
                  <a
                    class="nav-item nav-subitem"
                    routerLink="/admin/fc/finance"
                    routerLinkActive="active"
                    (click)="mobileNavOpen.set(false)"
                  >
                    {{ 'fc.nav.finance' | t }}
                  </a>
                  <a
                    class="nav-item nav-subitem"
                    routerLink="/admin/fc/team-stats"
                    routerLinkActive="active"
                    (click)="mobileNavOpen.set(false)"
                  >
                    {{ 'fc.nav.teamStats' | t }}
                  </a>
                  <a
                    class="nav-item nav-subitem"
                    routerLink="/admin/fc/billing"
                    routerLinkActive="active"
                    (click)="mobileNavOpen.set(false)"
                  >
                    {{ 'fc.nav.billing' | t }}
                  </a>
                  <a
                    class="nav-item nav-subitem"
                    routerLink="/admin/fc/channels"
                    routerLinkActive="active"
                    (click)="mobileNavOpen.set(false)"
                  >
                    {{ 'fc.nav.channels' | t }}
                  </a>
                  <a
                    class="nav-item nav-subitem"
                    routerLink="/admin/fc/settings"
                    routerLinkActive="active"
                    (click)="mobileNavOpen.set(false)"
                  >
                    {{ 'fc.nav.settings' | t }}
                  </a>
                }
              </div>
            }
            </div>
          }
        </nav>

        @if (user()?.role === 'platform_admin' && workspaces().length > 0) {
          <div class="ws-switcher">
            <label class="ws-label" for="shell-ws-select">Active Workspace</label>
            <select
              id="shell-ws-select"
              class="studio-select"
              style="font-size: 12px; padding: 6px 8px;"
              [ngModel]="activeTenantId()"
              (ngModelChange)="switchWorkspace($event)"
            >
              @for (t of workspaces(); track t.id) {
                <option [value]="t.id">{{ t.name }}</option>
              }
            </select>
          </div>
        }

        <div class="sidebar-footer">
          @if (user(); as currentUser) {
            <div class="user-card">
              <div class="user-email" [title]="currentUser.email">{{ currentUser.email }}</div>
              <span class="badge badge-draft">{{ currentUser.role }}</span>
            </div>
          }
          <button class="studio-btn logout-btn" type="button" (click)="signOut()">
            {{ 'nav.signOut' | t }}
          </button>
        </div>
      </aside>

      <div class="main-area">
        <header class="topbar">
          <button
            class="studio-btn menu-toggle"
            type="button"
            aria-label="Toggle navigation"
            (click)="mobileNavOpen.set(!mobileNavOpen())"
          >
            {{ 'nav.menu' | t }}
          </button>
          <span class="topbar-meta">{{ 'brand.tagline' | t }}</span>
          <div class="lang-switcher" role="group" aria-label="CMS language">
            @for (loc of i18n.availableLocales(); track loc.code) {
              <button
                type="button"
                class="lang-btn"
                [class.active]="i18n.locale() === loc.code"
                [attr.aria-pressed]="i18n.locale() === loc.code"
                (click)="i18n.setLocale(loc.code)"
              >
                {{ loc.nativeName }}
              </button>
            }
          </div>
        </header>

        <main class="content">
          <router-outlet />
        </main>
      </div>
    </div>
  `,
  styles: [
    `
      .shell {
        min-height: 100vh;
        display: grid;
        grid-template-columns: 236px 1fr;
      }
      .sidebar {
        background: var(--bg-surface);
        border-right: 1px solid var(--border-hairline);
        display: flex;
        flex-direction: column;
        padding: 18px 14px;
      }
      .sidebar-brand {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 4px 8px 18px;
        border-bottom: 1px solid var(--border-hairline);
        margin-bottom: 14px;
      }
      .brand-mark {
        width: 28px;
        height: 28px;
        border-radius: var(--radius-md);
        background: var(--ink-primary);
        color: #ffffff;
        display: grid;
        place-items: center;
        font-weight: 700;
        font-size: 13px;
      }
      .brand-name {
        font-size: 14px;
        font-weight: 600;
      }
      .brand-sub {
        font-size: 11px;
        color: var(--ink-muted);
      }
      .nav-list {
        display: flex;
        flex-direction: column;
        gap: 4px;
        flex: 1;
      }
      .nav-item {
        padding: 8px 10px;
        border-radius: var(--radius-md);
        color: var(--ink-secondary);
        font-weight: 500;
        font-size: 13px;
        text-decoration: none;
      }
      .nav-item:hover {
        background: var(--bg-subtle);
        color: var(--ink-primary);
        text-decoration: none;
      }
      .nav-item.active {
        background: var(--accent-soft);
        color: var(--accent-primary);
        font-weight: 600;
      }
      .nav-group {
        margin-top: 6px;
        border-top: 1px solid var(--border-hairline);
        padding-top: 6px;
      }
      .nav-group-toggle {
        width: 100%;
        background: transparent;
        border: 0;
        display: flex;
        justify-content: space-between;
        align-items: center;
        cursor: pointer;
        text-align: left;
      }
      .nav-sublist {
        display: flex;
        flex-direction: column;
        gap: 2px;
        padding-left: 10px;
      }
      .nav-subitem {
        font-size: 12px;
      }
      .sidebar-footer {
        border-top: 1px solid var(--border-hairline);
        padding-top: 14px;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .ws-switcher {
        padding: 10px 4px;
        border-top: 1px solid var(--border-hairline);
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .ws-label {
        font-size: 10px;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: var(--ink-muted);
      }
      .user-card {
        display: flex;
        flex-direction: column;
        gap: 4px;
        padding: 0 4px;
      }
      .user-email {
        font-size: 12px;
        font-weight: 500;
        color: var(--ink-primary);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .logout-btn {
        width: 100%;
      }
      .main-area {
        display: flex;
        flex-direction: column;
        min-width: 0;
      }
      .topbar {
        height: 52px;
        background: var(--bg-surface);
        border-bottom: 1px solid var(--border-hairline);
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 0 24px;
      }
      .topbar-meta {
        font-size: 12px;
        color: var(--ink-muted);
      }
      .lang-switcher {
        display: inline-flex;
        gap: 4px;
        padding: 3px;
        border-radius: 999px;
        background: var(--bg-subtle);
        border: 1px solid var(--border-hairline);
      }
      .lang-btn {
        border: 0;
        background: transparent;
        color: var(--ink-secondary);
        font-family: inherit;
        font-size: 12px;
        font-weight: 600;
        padding: 4px 10px;
        border-radius: 999px;
        cursor: pointer;
      }
      .lang-btn.active {
        background: var(--bg-surface);
        color: var(--accent-primary);
        box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
      }
      .menu-toggle {
        display: none;
      }
      .content {
        padding: 24px;
        max-width: 1240px;
        width: 100%;
      }
      @media (max-width: 820px) {
        .shell {
          grid-template-columns: 1fr;
        }
        .sidebar {
          display: none;
          position: fixed;
          inset: 0 auto 0 0;
          width: 240px;
          z-index: 40;
        }
        .sidebar.open {
          display: flex;
        }
        .menu-toggle {
          display: inline-flex;
        }
      }
    `,
  ],
})
export class AdminShellComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly api = inject(CmsApiService);
  private readonly workspaceContext = inject(WorkspaceContextService);
  private readonly router = inject(Router);
  readonly i18n = inject(I18nService);

  readonly user = this.authService.user;
  readonly mobileNavOpen = signal(false);
  readonly fcNavOpen = signal(true);
  readonly workspaces = this.workspaceContext.tenants;

  activeTenantId(): string {
    return this.workspaceContext.activeTenantId() ?? this.user()?.tenantId ?? '';
  }

  ngOnInit(): void {
    if (typeof this.api.getPublishedCmsLocalizationBundle === 'function') {
      this.api.getPublishedCmsLocalizationBundle().subscribe({
        next: (bundles) => this.i18n.applyRemoteCmsBundles(bundles),
        error: () => {},
      });
    }
    if (this.user()?.role === 'platform_admin' && typeof this.api.listTenants === 'function') {
      this.api.listTenants(1, 50).subscribe({
        next: (res) => this.workspaceContext.setTenants(res.items),
        error: () => {},
      });
    }
  }

  switchWorkspace(tenantId: string): void {
    this.workspaceContext.setActiveTenantId(tenantId || null);
    const currentUrl = this.router.url.startsWith('/admin/sites/') ? '/admin' : this.router.url;
    void this.router.navigateByUrl('/admin/security', { skipLocationChange: true }).then(() => {
      void this.router.navigateByUrl(currentUrl);
    });
  }

  signOut(): void {
    this.authService.logout().subscribe(() => {
      void this.router.navigate(['/login']);
    });
  }
}

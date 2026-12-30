import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-admin-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="shell">
      <aside class="sidebar" [class.open]="mobileNavOpen()" aria-label="Workspace navigation">
        <div class="sidebar-brand">
          <span class="brand-mark" aria-hidden="true">A</span>
          <div>
            <div class="brand-name">Atelier CMS</div>
            <div class="brand-sub">Studio Workspace</div>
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
            Sites
          </a>
          <a
            class="nav-item"
            routerLink="/admin/themes"
            routerLinkActive="active"
            (click)="mobileNavOpen.set(false)"
          >
            Themes
          </a>
          <a
            class="nav-item"
            routerLink="/admin/trash"
            routerLinkActive="active"
            (click)="mobileNavOpen.set(false)"
          >
            Trash
          </a>
          @if (user()?.role === 'owner' || user()?.role === 'platform_admin') {
            <a
              class="nav-item"
              routerLink="/admin/team"
              routerLinkActive="active"
              (click)="mobileNavOpen.set(false)"
            >
              Team &amp; Audit
            </a>
          }
          <a
            class="nav-item"
            routerLink="/admin/security"
            routerLinkActive="active"
            (click)="mobileNavOpen.set(false)"
          >
            Account Security
          </a>
        </nav>

        <div class="sidebar-footer">
          @if (user(); as currentUser) {
            <div class="user-card">
              <div class="user-email" [title]="currentUser.email">{{ currentUser.email }}</div>
              <span class="badge badge-draft">{{ currentUser.role }}</span>
            </div>
          }
          <button class="studio-btn logout-btn" type="button" (click)="signOut()">
            Sign out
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
            Menu
          </button>
          <span class="topbar-meta">Multi-tenant Website Builder</span>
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
      .sidebar-footer {
        border-top: 1px solid var(--border-hairline);
        padding-top: 14px;
        display: flex;
        flex-direction: column;
        gap: 10px;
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
export class AdminShellComponent {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  readonly user = this.authService.user;
  readonly mobileNavOpen = signal(false);

  signOut(): void {
    this.authService.logout().subscribe(() => {
      void this.router.navigate(['/login']);
    });
  }
}

import { Routes } from '@angular/router';
import { fcMenuAccessGuard } from './admin/fc/fc-owner.guard';
import { authGuard, guestGuard, roleGuard } from './core/guards/auth.guard';
import { unsavedChangesGuard } from './core/guards/unsaved-changes.guard';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./admin/auth/login.component').then((m) => m.LoginComponent),
  },
  {
    path: 'accept-invite',
    loadComponent: () =>
      import('./admin/auth/accept-invite.component').then((m) => m.AcceptInviteComponent),
  },
  {
    path: 'forgot-password',
    loadComponent: () =>
      import('./admin/auth/forgot-password.component').then((m) => m.ForgotPasswordComponent),
  },
  {
    path: 'reset-password',
    loadComponent: () =>
      import('./admin/auth/reset-password.component').then((m) => m.ResetPasswordComponent),
  },
  {
    path: 'admin',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./admin/layout/admin-shell.component').then((m) => m.AdminShellComponent),
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./admin/dashboard/admin-dashboard.component').then(
            (m) => m.AdminDashboardComponent,
          ),
      },
      {
        path: 'themes',
        loadComponent: () =>
          import('./admin/sites/site-themes.component').then((m) => m.SiteThemesComponent),
      },
      {
        path: 'trash',
        loadComponent: () =>
          import('./admin/governance/trash-page.component').then((m) => m.TrashPageComponent),
      },
      {
        path: 'team',
        canActivate: [roleGuard('owner', 'platform_admin')],
        loadComponent: () =>
          import('./admin/governance/team-audit.component').then((m) => m.TeamAuditComponent),
      },
      {
        path: 'workspaces',
        canActivate: [roleGuard('platform_admin')],
        loadComponent: () =>
          import('./admin/workspaces/workspaces.component').then((m) => m.WorkspacesComponent),
      },
      {
        path: 'localization',
        loadComponent: () =>
          import('./admin/localization/localization-portal.component').then(
            (m) => m.LocalizationPortalComponent,
          ),
      },
      {
        path: 'security',
        loadComponent: () =>
          import('./admin/auth/account-security.component').then(
            (m) => m.AccountSecurityComponent,
          ),
      },
      {
        path: 'fc',
        canActivate: [fcMenuAccessGuard],
        loadChildren: () => import('./admin/fc/fc.routes').then((m) => m.FC_ROUTES),
      },
      {
        path: 'pages/:pageId/edit',
        canDeactivate: [unsavedChangesGuard],
        loadComponent: () =>
          import('./admin/pages/page-editor.component').then((m) => m.PageEditorComponent),
      },
      {
        path: 'sites/:siteId',
        loadComponent: () =>
          import('./admin/sites/site-workspace.component').then((m) => m.SiteWorkspaceComponent),
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'pages' },
          {
            path: 'pages',
            loadComponent: () =>
              import('./admin/pages/site-pages.component').then((m) => m.SitePagesComponent),
          },
          {
            path: 'categories',
            loadComponent: () =>
              import('./admin/categories/site-categories.component').then(
                (m) => m.SiteCategoriesComponent,
              ),
          },
          {
            path: 'seo',
            loadComponent: () =>
              import('./admin/seo/site-seo.component').then((m) => m.SiteSeoComponent),
          },
          {
            path: 'languages',
            loadComponent: () =>
              import('./admin/languages/site-languages.component').then(
                (m) => m.SiteLanguagesComponent,
              ),
          },
          {
            path: 'localization',
            loadComponent: () =>
              import('./admin/localization/localization-portal.component').then(
                (m) => m.LocalizationPortalComponent,
              ),
          },
          {
            path: 'media',
            loadComponent: () =>
              import('./admin/media/media-library.component').then(
                (m) => m.MediaLibraryComponent,
              ),
          },
          {
            path: 'menus',
            loadComponent: () =>
              import('./admin/menus/menu-editor.component').then((m) => m.MenuEditorComponent),
          },
          {
            path: 'facebook',
            loadComponent: () =>
              import('./admin/social/site-facebook-posts.component').then(
                (m) => m.SiteFacebookPostsComponent,
              ),
          },
          {
            path: 'themes',
            loadComponent: () =>
              import('./admin/sites/site-themes.component').then((m) => m.SiteThemesComponent),
          },
          {
            path: 'settings',
            loadComponent: () =>
              import('./admin/sites/site-settings.component').then(
                (m) => m.SiteSettingsComponent,
              ),
          },
          {
            path: 'submissions',
            loadComponent: () =>
              import('./admin/forms/form-submissions.component').then(
                (m) => m.FormSubmissionsComponent,
              ),
          },
        ],
      },
    ],
  },
  {
    path: 'fc/calculator',
    loadComponent: () =>
      import('./public/fc/cod-calculator.component').then((m) => m.CodCalculatorComponent),
  },
  {
    path: 'fc/track',
    loadComponent: () =>
      import('./public/fc/parcel-lookup.component').then((m) => m.ParcelLookupComponent),
  },
  {
    path: 'sites/:slug',
    loadComponent: () =>
      import('./public/public-page.component').then((m) => m.PublicPageComponent),
  },
  {
    path: 'sites/:slug/:pageSlug',
    loadComponent: () =>
      import('./public/public-page.component').then((m) => m.PublicPageComponent),
  },
  {
    path: 'preview',
    loadComponent: () =>
      import('./public/public-page.component').then((m) => m.PublicPageComponent),
  },
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'admin',
  },
  {
    path: '**',
    redirectTo: 'admin',
  },
];

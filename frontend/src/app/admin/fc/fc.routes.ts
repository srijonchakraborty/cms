import { Routes } from '@angular/router';
import { fcOwnerGuard } from './fc-owner.guard';

export const FC_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/fc-hub.component').then((m) => m.FcHubComponent),
  },
  {
    path: 'inbox',
    loadComponent: () =>
      import('./pages/fc-inbox.component').then((m) => m.FcInboxComponent),
  },
  {
    path: 'quick-order',
    loadComponent: () =>
      import('./pages/fc-quick-order.component').then((m) => m.FcQuickOrderComponent),
  },
  {
    path: 'orders',
    loadComponent: () =>
      import('./pages/fc-orders-list.component').then((m) => m.FcOrdersListComponent),
  },
  {
    path: 'channels',
    canActivate: [fcOwnerGuard],
    loadComponent: () =>
      import('./pages/fc-channels.component').then((m) => m.FcChannelsComponent),
  },
  {
    path: 'onboarding',
    canActivate: [fcOwnerGuard],
    loadComponent: () =>
      import('./pages/fc-onboarding.component').then((m) => m.FcOnboardingComponent),
  },
  {
    path: 'settings',
    canActivate: [fcOwnerGuard],
    loadComponent: () =>
      import('./pages/fc-settings.component').then((m) => m.FcSettingsComponent),
  },
  {
    path: 'finance',
    canActivate: [fcOwnerGuard],
    loadComponent: () =>
      import('./pages/fc-money-tracker.component').then((m) => m.FcMoneyTrackerComponent),
  },
  {
    path: 'team-stats',
    canActivate: [fcOwnerGuard],
    loadComponent: () =>
      import('./pages/fc-team-stats.component').then((m) => m.FcTeamStatsComponent),
  },
  {
    path: 'billing',
    canActivate: [fcOwnerGuard],
    loadComponent: () =>
      import('./pages/fc-billing.component').then((m) => m.FcBillingComponent),
  },
];

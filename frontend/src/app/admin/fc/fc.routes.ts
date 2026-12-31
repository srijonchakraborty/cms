import { Routes } from '@angular/router';
import { fcOwnerGuard } from './fc-owner.guard';

export const FC_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/fc-hub.component').then((m) => m.FcHubComponent),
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
];

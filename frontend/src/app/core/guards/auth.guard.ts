import { isPlatformBrowser } from '@angular/common';
import { PLATFORM_ID, inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import type { UserRole } from '../models/cms.models';
import { AuthService } from '../services/auth.service';

export function sanitizeReturnUrl(url: string | undefined): string {
  if (!url || !url.startsWith('/') || url.startsWith('//')) {
    return '/admin';
  }
  return url;
}

export const authGuard: CanActivateFn = (_route, state) => {
  const platformId = inject(PLATFORM_ID);
  const authService = inject(AuthService);
  const router = inject(Router);

  if (!isPlatformBrowser(platformId)) {
    return true;
  }

  return authService.loadSession().pipe(
    map((user) => {
      if (user) {
        return true;
      }
      return router.createUrlTree(['/login'], {
        queryParams: { returnUrl: sanitizeReturnUrl(state.url) },
      });
    }),
  );
};

export const guestGuard: CanActivateFn = () => {
  const platformId = inject(PLATFORM_ID);
  const authService = inject(AuthService);
  const router = inject(Router);

  if (!isPlatformBrowser(platformId)) {
    return true;
  }

  return authService.loadSession().pipe(
    map((user) => (user ? router.createUrlTree(['/admin']) : true)),
  );
};

export function roleGuard(...allowedRoles: UserRole[]): CanActivateFn {
  const allowed = new Set<UserRole>(allowedRoles);
  return () => {
    const platformId = inject(PLATFORM_ID);
    const authService = inject(AuthService);
    const router = inject(Router);

    if (!isPlatformBrowser(platformId)) {
      return true;
    }

    return authService.loadSession().pipe(
      map((currentUser) => {
        if (!currentUser) {
          return router.createUrlTree(['/login']);
        }
        if (currentUser.role === 'platform_admin' || allowed.has(currentUser.role)) {
          return true;
        }
        return router.createUrlTree(['/admin']);
      }),
    );
  };
}

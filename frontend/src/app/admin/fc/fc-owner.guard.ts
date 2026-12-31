import { isPlatformBrowser } from '@angular/common';
import { PLATFORM_ID, inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';

/** Route guard allowing workspace owners and platform admins into sensitive F-Commerce screens. */
export const fcOwnerGuard: CanActivateFn = () => {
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
      if (currentUser.role === 'platform_admin' || currentUser.role === 'owner') {
        return true;
      }
      return router.createUrlTree(['/admin/fc']);
    }),
  );
};

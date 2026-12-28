import { isPlatformBrowser } from '@angular/common';
import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { PLATFORM_ID, inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, switchMap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../services/auth.service';

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const CSRF_COOKIE_NAME = 'cms_csrf_token';

function readBrowserCookie(name: string): string | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const pairs = document.cookie.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(pair.slice(idx + 1).trim());
    }
  }
  return null;
}

function shouldAttemptRefresh(url: string): boolean {
  return (
    url.startsWith(environment.apiBaseUrl) &&
    !url.includes('/auth/login') &&
    !url.includes('/auth/refresh') &&
    !url.includes('/auth/me') &&
    !url.includes('/auth/logout') &&
    !url.includes('/public/')
  );
}

export const apiInterceptor: HttpInterceptorFn = (req, next) => {
  const platformId = inject(PLATFORM_ID);
  const authService = inject(AuthService);
  const router = inject(Router);

  const isApiRequest = req.url.startsWith(environment.apiBaseUrl);
  if (!isApiRequest) {
    return next(req);
  }

  let headers = req.headers;
  if (
    isPlatformBrowser(platformId) &&
    STATE_CHANGING_METHODS.has(req.method.toUpperCase())
  ) {
    const csrfToken = readBrowserCookie(CSRF_COOKIE_NAME);
    if (csrfToken) {
      headers = headers.set('X-CSRF-Token', csrfToken);
    }
  }

  const authedReq = req.clone({
    withCredentials: true,
    headers,
  });

  return next(authedReq).pipe(
    catchError((err: unknown) => {
      if (
        err instanceof HttpErrorResponse &&
        err.status === 401 &&
        shouldAttemptRefresh(authedReq.url) &&
        !authedReq.headers.has('X-Auth-Retried')
      ) {
        return authService.refreshSession().pipe(
          switchMap((refreshedUser) => {
            if (!refreshedUser) {
              if (isPlatformBrowser(platformId)) {
                void router.navigate(['/login']);
              }
              return throwError(() => err);
            }

            let retryHeaders = authedReq.headers.set('X-Auth-Retried', '1');
            if (
              isPlatformBrowser(platformId) &&
              STATE_CHANGING_METHODS.has(authedReq.method.toUpperCase())
            ) {
              const freshCsrf = readBrowserCookie(CSRF_COOKIE_NAME);
              if (freshCsrf) {
                retryHeaders = retryHeaders.set('X-CSRF-Token', freshCsrf);
              }
            }
            return next(authedReq.clone({ headers: retryHeaders }));
          }),
        );
      }

      return throwError(() => err);
    }),
  );
};

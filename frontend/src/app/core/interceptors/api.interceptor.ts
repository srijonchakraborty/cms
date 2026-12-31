import { isPlatformBrowser } from '@angular/common';
import { HttpErrorResponse, HttpEvent, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { PLATFORM_ID, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, switchMap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../services/auth.service';
import { WorkspaceContextService } from '../services/workspace-context.service';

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

function isCsrfExemptPath(url: string): boolean {
  const path = url.split('?')[0] ?? '';
  return (
    path.endsWith('/auth/login') ||
    path.endsWith('/auth/accept-invite') ||
    path.endsWith('/auth/forgot-password') ||
    path.endsWith('/auth/reset-password') ||
    (path.includes('/public/sites/') && path.endsWith('/submit'))
  );
}

function shouldAttemptRefresh(url: string): boolean {
  return (
    url.startsWith(environment.apiBaseUrl) &&
    !url.includes('/auth/login') &&
    !url.includes('/auth/refresh') &&
    !url.includes('/auth/me') &&
    !url.includes('/auth/logout') &&
    !url.includes('/auth/csrf-token') &&
    !url.includes('/public/')
  );
}

function withCsrfHeader(req: HttpRequest<unknown>, token: string | null): HttpRequest<unknown> {
  if (!token) {
    return req;
  }
  return req.clone({
    headers: req.headers.set('X-CSRF-Token', token),
  });
}

function withTenantHeader(req: HttpRequest<unknown>, tenantId: string | null): HttpRequest<unknown> {
  if (!tenantId) {
    return req;
  }
  const path = req.url.split('?')[0] ?? '';
  if (
    path.includes('/auth/login') ||
    path.includes('/auth/refresh') ||
    path.includes('/public/')
  ) {
    return req;
  }
  return req.clone({
    headers: req.headers.set('X-Tenant-Id', tenantId),
  });
}

export const apiInterceptor: HttpInterceptorFn = (req, next) => {
  const platformId = inject(PLATFORM_ID);
  const authService = inject(AuthService);
  const workspaceContext = inject(WorkspaceContextService);
  const router = inject(Router);

  const isApiRequest = req.url.startsWith(environment.apiBaseUrl);
  if (!isApiRequest) {
    return next(req);
  }

  const isBrowser = isPlatformBrowser(platformId);
  const needsCsrf = isBrowser && STATE_CHANGING_METHODS.has(req.method.toUpperCase());
  const existingCsrf = needsCsrf
    ? (authService.csrfToken() ?? readBrowserCookie(CSRF_COOKIE_NAME))
    : null;
  const activeTenantId =
    isBrowser && authService.user()?.role === 'platform_admin'
      ? workspaceContext.activeTenantId()
      : null;

  let baseReq = req.clone({
    withCredentials: true,
  });
  baseReq = withTenantHeader(baseReq, activeTenantId);

  const dispatchRequest = (readyReq: HttpRequest<unknown>): Observable<HttpEvent<unknown>> =>
    next(readyReq).pipe(
      catchError((err: unknown) => {
        if (
          err instanceof HttpErrorResponse &&
          err.status === 401 &&
          shouldAttemptRefresh(readyReq.url) &&
          !readyReq.headers.has('X-Auth-Retried')
        ) {
          return authService.refreshSession().pipe(
            switchMap((refreshedUser) => {
              if (!refreshedUser) {
                if (isBrowser) {
                  void router.navigate(['/login']);
                }
                return throwError(() => err);
              }

              let retryReq = readyReq.clone({
                headers: readyReq.headers.set('X-Auth-Retried', '1'),
              });
              if (needsCsrf) {
                const freshCsrf = authService.csrfToken() ?? readBrowserCookie(CSRF_COOKIE_NAME);
                retryReq = withCsrfHeader(retryReq, freshCsrf);
              }
              return next(retryReq);
            }),
          );
        }

        return throwError(() => err);
      }),
    );

  if (needsCsrf && !existingCsrf && !isCsrfExemptPath(baseReq.url)) {
    return authService
      .ensureCsrfToken()
      .pipe(switchMap((fetchedToken) => dispatchRequest(withCsrfHeader(baseReq, fetchedToken))));
  }

  return dispatchRequest(withCsrfHeader(baseReq, existingCsrf));
};

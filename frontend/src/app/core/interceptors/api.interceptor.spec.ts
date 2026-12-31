import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../environments/environment';
import type { AuthUser } from '../models/cms.models';
import { AuthService } from '../services/auth.service';
import { WorkspaceContextService } from '../services/workspace-context.service';
import { apiInterceptor } from './api.interceptor';

const mockUser: AuthUser = {
  id: '11111111-1111-4111-8111-111111111111',
  tenantId: '22222222-2222-4222-8222-222222222222',
  email: 'owner@demo.local',
  role: 'owner',
  isActive: true,
  totpEnabled: false,
  lastLoginAt: null,
};

describe('apiInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let authService: AuthService;
  let router: Router;

  beforeEach(() => {
    document.cookie = 'cms_csrf_token=csrf-abc-123; path=/';
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([apiInterceptor])),
        provideHttpClientTesting(),
        { provide: PLATFORM_ID, useValue: 'browser' },
      ],
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    authService = TestBed.inject(AuthService);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('adds withCredentials and X-CSRF-Token on state-changing API requests', () => {
    http.post(`${environment.apiBaseUrl}/sites`, { title: 'Test', slug: 'test' }).subscribe();

    const req = httpMock.expectOne(`${environment.apiBaseUrl}/sites`);
    expect(req.request.withCredentials).toBe(true);
    expect(req.request.headers.get('X-CSRF-Token')).toBe('csrf-abc-123');
    req.flush({ data: { site: {} } });
  });

  it('fetches CSRF token via /auth/csrf-token when cookie is unreadable cross-origin', () => {
    document.cookie = 'cms_csrf_token=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';

    http.post(`${environment.apiBaseUrl}/sites`, { title: 'Cross', slug: 'cross' }).subscribe();

    const csrfReq = httpMock.expectOne(`${environment.apiBaseUrl}/auth/csrf-token`);
    expect(csrfReq.request.method).toBe('GET');
    expect(csrfReq.request.withCredentials).toBe(true);
    csrfReq.flush({ data: { csrfToken: 'csrf-fetched-123' } });

    const siteReq = httpMock.expectOne(`${environment.apiBaseUrl}/sites`);
    expect(siteReq.request.headers.get('X-CSRF-Token')).toBe('csrf-fetched-123');
    siteReq.flush({ data: { site: {} } });
  });

  it('refreshes session on 401 and retries original API request once', () => {
    let responseBody: unknown;
    http.get(`${environment.apiBaseUrl}/sites`).subscribe((res) => {
      responseBody = res;
    });

    const firstReq = httpMock.expectOne(`${environment.apiBaseUrl}/sites`);
    firstReq.flush({ error: { code: 'UNAUTHORIZED', message: 'Expired' } }, { status: 401, statusText: 'Unauthorized' });

    const refreshReq = httpMock.expectOne(`${environment.apiBaseUrl}/auth/refresh`);
    expect(refreshReq.request.method).toBe('POST');
    refreshReq.flush({ data: { user: mockUser } });

    const retriedReq = httpMock.expectOne(`${environment.apiBaseUrl}/sites`);
    expect(retriedReq.request.headers.get('X-Auth-Retried')).toBe('1');
    retriedReq.flush({ data: { items: [] } });

    expect(responseBody).toEqual({ data: { items: [] } });
    expect(authService.user()).toEqual(mockUser);
  });

  it('attaches X-Tenant-Id header only for platform_admin when workspace is selected', () => {
    const workspaceContext = TestBed.inject(WorkspaceContextService);
    workspaceContext.setActiveTenantId('33333333-3333-4333-8333-333333333333');

    // Non-admin user must NOT send X-Tenant-Id
    authService.login({ email: 'owner@demo.local', password: 'x' }).subscribe();
    const ownerLoginReq = httpMock.expectOne(`${environment.apiBaseUrl}/auth/login`);
    ownerLoginReq.flush({ data: { user: mockUser, csrfToken: 'csrf-abc-123' } });

    http.get(`${environment.apiBaseUrl}/sites`).subscribe();
    const ownerSiteReq = httpMock.expectOne(`${environment.apiBaseUrl}/sites`);
    expect(ownerSiteReq.request.headers.get('X-Tenant-Id')).toBeNull();
    ownerSiteReq.flush({ data: { items: [] } });

    // System admin user sends X-Tenant-Id when workspace is active
    authService.login({ email: 'admin@platform.local', password: 'x' }).subscribe();
    const adminLoginReq = httpMock.expectOne(`${environment.apiBaseUrl}/auth/login`);
    adminLoginReq.flush({
      data: { user: { ...mockUser, role: 'platform_admin' }, csrfToken: 'csrf-abc-123' },
    });

    http.get(`${environment.apiBaseUrl}/sites`).subscribe();
    const adminSiteReq = httpMock.expectOne(`${environment.apiBaseUrl}/sites`);
    expect(adminSiteReq.request.headers.get('X-Tenant-Id')).toBe(
      '33333333-3333-4333-8333-333333333333',
    );
    adminSiteReq.flush({ data: { items: [] } });
  });

  it('clears session and navigates to /login when refresh fails after 401', () => {
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    let errored = false;
    http.get(`${environment.apiBaseUrl}/sites`).subscribe({
      error: () => {
        errored = true;
      },
    });

    const firstReq = httpMock.expectOne(`${environment.apiBaseUrl}/sites`);
    firstReq.flush({}, { status: 401, statusText: 'Unauthorized' });

    const refreshReq = httpMock.expectOne(`${environment.apiBaseUrl}/auth/refresh`);
    refreshReq.flush({}, { status: 401, statusText: 'Unauthorized' });

    expect(errored).toBe(true);
    expect(navigateSpy).toHaveBeenCalledWith(['/login']);
  });
});

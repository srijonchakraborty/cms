import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import type { AuthUser } from '../models/cms.models';
import { AuthService } from './auth.service';

const mockUser: AuthUser = {
  id: '11111111-1111-4111-8111-111111111111',
  tenantId: '22222222-2222-4222-8222-222222222222',
  email: 'owner@demo.local',
  role: 'owner',
  isActive: true,
  totpEnabled: false,
  lastLoginAt: null,
};

describe('AuthService', () => {
  let service: AuthService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AuthService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('loads session from /auth/me and sets authenticated signal without touching localStorage', () => {
    let loaded: AuthUser | null | undefined;
    service.loadSession().subscribe((u) => {
      loaded = u;
    });

    const req = httpMock.expectOne(`${environment.apiBaseUrl}/auth/me`);
    expect(req.request.method).toBe('GET');
    req.flush({ data: { user: mockUser, csrfToken: 'csrf-from-me' } });

    expect(loaded).toEqual(mockUser);
    expect(service.isAuthenticated()).toBe(true);
    expect(service.csrfToken()).toBe('csrf-from-me');
    expect(localStorage.length).toBe(0);
  });

  it('returns null when /auth/me responds with 401', () => {
    let loaded: AuthUser | null | undefined;
    service.loadSession().subscribe((u) => {
      loaded = u;
    });

    const req = httpMock.expectOne(`${environment.apiBaseUrl}/auth/me`);
    req.flush({ error: { code: 'UNAUTHORIZED', message: 'No session' } }, { status: 401, statusText: 'Unauthorized' });

    expect(loaded).toBeNull();
    expect(service.isAuthenticated()).toBe(false);
    expect(service.sessionLoaded()).toBe(true);
  });

  it('logs in, stores csrfToken in memory, and clears session on logout', () => {
    service.login({ email: 'owner@demo.local', password: 'StrongPass!123' }).subscribe();
    const loginReq = httpMock.expectOne(`${environment.apiBaseUrl}/auth/login`);
    expect(loginReq.request.method).toBe('POST');
    loginReq.flush({ data: { user: mockUser, csrfToken: 'csrf-from-login' } });
    expect(service.user()?.email).toBe('owner@demo.local');
    expect(service.csrfToken()).toBe('csrf-from-login');

    service.logout().subscribe();
    const logoutReq = httpMock.expectOne(`${environment.apiBaseUrl}/auth/logout`);
    expect(logoutReq.request.method).toBe('POST');
    logoutReq.flush({ data: { success: true } });
    expect(service.user()).toBeNull();
    expect(service.csrfToken()).toBeNull();
  });
});

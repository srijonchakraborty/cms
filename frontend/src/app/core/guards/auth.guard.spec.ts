import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  GuardResult,
  MaybeAsync,
  Router,
  RouterStateSnapshot,
  UrlTree,
  provideRouter,
} from '@angular/router';
import { firstValueFrom, isObservable, of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import type { AuthUser } from '../models/cms.models';
import { AuthService } from '../services/auth.service';
import { authGuard, roleGuard, sanitizeReturnUrl } from './auth.guard';

const mockOwner: AuthUser = {
  id: '11111111-1111-4111-8111-111111111111',
  tenantId: '22222222-2222-4222-8222-222222222222',
  email: 'owner@demo.local',
  role: 'owner',
  isActive: true,
  totpEnabled: false,
  lastLoginAt: null,
};

async function resolveGuard(result: MaybeAsync<GuardResult>) {
  if (isObservable(result)) {
    return firstValueFrom(result);
  }
  return result;
}

describe('Auth & Role guards', () => {
  it('redirects logged-out users to /login with sanitized returnUrl', async () => {
    const loadSession = vi.fn(() => of(null));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: AuthService, useValue: { loadSession, user: () => null } },
      ],
    });

    const result = await TestBed.runInInjectionContext(() =>
      resolveGuard(
        authGuard(
          {} as ActivatedRouteSnapshot,
          { url: '/admin/sites/123' } as RouterStateSnapshot,
        ),
      ),
    );

    const router = TestBed.inject(Router);
    expect(result instanceof UrlTree).toBe(true);
    expect(router.serializeUrl(result as UrlTree)).toBe('/login?returnUrl=%2Fadmin%2Fsites%2F123');
  });

  it('allows authenticated users through authGuard and restricts roles via roleGuard', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: PLATFORM_ID, useValue: 'browser' },
        {
          provide: AuthService,
          useValue: {
            loadSession: () => of({ ...mockOwner, role: 'viewer' }),
            user: () => ({ ...mockOwner, role: 'viewer' }),
          },
        },
      ],
    });

    const authResult = await TestBed.runInInjectionContext(() =>
      resolveGuard(
        authGuard({} as ActivatedRouteSnapshot, { url: '/admin' } as RouterStateSnapshot),
      ),
    );
    expect(authResult).toBe(true);

    const ownerOnlyGuard = roleGuard('owner');
    const roleResult = await TestBed.runInInjectionContext(() =>
      resolveGuard(
        ownerOnlyGuard({} as ActivatedRouteSnapshot, { url: '/admin/team' } as RouterStateSnapshot),
      ),
    );
    const router = TestBed.inject(Router);
    expect(roleResult instanceof UrlTree).toBe(true);
    expect(router.serializeUrl(roleResult as UrlTree)).toBe('/admin');
  });

  it('always allows platform_admin via roleGuard and skips roleGuard during SSR', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: PLATFORM_ID, useValue: 'browser' },
        {
          provide: AuthService,
          useValue: {
            loadSession: () => of({ ...mockOwner, role: 'platform_admin' }),
            user: () => ({ ...mockOwner, role: 'platform_admin' }),
          },
        },
      ],
    });

    const ownerOnlyGuard = roleGuard('owner');
    const adminAllowed = await TestBed.runInInjectionContext(() =>
      resolveGuard(
        ownerOnlyGuard({} as ActivatedRouteSnapshot, { url: '/admin/team' } as RouterStateSnapshot),
      ),
    );
    expect(adminAllowed).toBe(true);

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: PLATFORM_ID, useValue: 'server' },
        { provide: AuthService, useValue: { loadSession: () => of(null), user: () => null } },
      ],
    });
    const ssrResult = await TestBed.runInInjectionContext(() =>
      resolveGuard(
        ownerOnlyGuard({} as ActivatedRouteSnapshot, { url: '/admin/team' } as RouterStateSnapshot),
      ),
    );
    expect(ssrResult).toBe(true);
  });

  it('blocks open-redirect protocol-relative or external returnUrls', () => {
    expect(sanitizeReturnUrl('https://evil.com')).toBe('/admin');
    expect(sanitizeReturnUrl('//evil.com')).toBe('/admin');
    expect(sanitizeReturnUrl('/admin/trash')).toBe('/admin/trash');
  });
});

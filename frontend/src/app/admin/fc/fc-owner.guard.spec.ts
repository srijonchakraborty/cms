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
import { describe, expect, it } from 'vitest';
import type { AuthUser } from '../../core/models/cms.models';
import { AuthService } from '../../core/services/auth.service';
import { fcMenuAccessGuard, fcOwnerGuard } from './fc-owner.guard';

const baseUser: AuthUser = {
  id: '11111111-1111-4111-8111-111111111111',
  tenantId: '22222222-2222-4222-8222-222222222222',
  email: 'user@demo.local',
  role: 'owner',
  isActive: true,
  totpEnabled: false,
  lastLoginAt: null,
};

async function resolveGuard(result: MaybeAsync<GuardResult>) {
  return isObservable(result) ? firstValueFrom(result) : result;
}

describe('fcOwnerGuard', () => {
  it('allows owner and platform_admin into F-Commerce owner routes', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: AuthService, useValue: { loadSession: () => of(baseUser) } },
      ],
    });

    const result = await TestBed.runInInjectionContext(() =>
      resolveGuard(fcOwnerGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot)),
    );
    expect(result).toBe(true);
  });

  it('redirects editors/moderators back to /admin/fc', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: PLATFORM_ID, useValue: 'browser' },
        {
          provide: AuthService,
          useValue: { loadSession: () => of({ ...baseUser, role: 'editor' }) },
        },
      ],
    });

    const result = await TestBed.runInInjectionContext(() =>
      resolveGuard(fcOwnerGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot)),
    );
    const router = TestBed.inject(Router);
    expect(result instanceof UrlTree).toBe(true);
    expect(router.serializeUrl(result as UrlTree)).toBe('/admin/fc');
  });

  it('fcMenuAccessGuard hides /admin/fc unless platform_admin or fcMenuEnabled is true', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: PLATFORM_ID, useValue: 'browser' },
        {
          provide: AuthService,
          useValue: { loadSession: () => of({ ...baseUser, fcMenuEnabled: false }) },
        },
      ],
    });
    const denied = await TestBed.runInInjectionContext(() =>
      resolveGuard(fcMenuAccessGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot)),
    );
    const router = TestBed.inject(Router);
    expect(denied instanceof UrlTree).toBe(true);
    expect(router.serializeUrl(denied as UrlTree)).toBe('/admin');

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: PLATFORM_ID, useValue: 'browser' },
        {
          provide: AuthService,
          useValue: { loadSession: () => of({ ...baseUser, fcMenuEnabled: true }) },
        },
      ],
    });
    const allowed = await TestBed.runInInjectionContext(() =>
      resolveGuard(fcMenuAccessGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot)),
    );
    expect(allowed).toBe(true);
  });
});

import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../core/services/auth.service';
import { LoginComponent } from './login.component';

describe('LoginComponent', () => {
  it('shows validation error when submitted empty', () => {
    TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { login: vi.fn() } },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: { get: () => null } } },
        },
      ],
    });

    const fixture = TestBed.createComponent(LoginComponent);
    const component = fixture.componentInstance;
    component.submit();

    expect(component.errorMessage()).toContain('valid email');
  });

  it('reveals 2FA input when server responds with TOTP_REQUIRED and navigates after login', () => {
    const loginMock = vi
      .fn()
      .mockReturnValueOnce(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 401,
              error: { error: { code: 'TOTP_REQUIRED', message: 'Code required' } },
            }),
        ),
      )
      .mockReturnValueOnce(
        of({
          id: '1',
          tenantId: '2',
          email: 'owner@demo.local',
          role: 'owner',
          isActive: true,
          totpEnabled: true,
          lastLoginAt: null,
        }),
      );

    TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { login: loginMock } },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: { get: () => '/admin' } } },
        },
      ],
    });

    const router = TestBed.inject(Router);
    const navSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    const fixture = TestBed.createComponent(LoginComponent);
    const component = fixture.componentInstance;
    component.form.setValue({ email: 'owner@demo.local', password: 'StrongPassword!1', totpCode: '' });
    component.submit();

    expect(component.totpRequired()).toBe(true);

    component.form.patchValue({ totpCode: '123456' });
    component.submit();

    expect(loginMock).toHaveBeenCalledTimes(2);
    expect(navSpy).toHaveBeenCalledWith('/admin');
  });

  it('allows admin shorthand username in the login form', () => {
    const loginMock = vi.fn().mockReturnValue(
      of({
        id: '0',
        tenantId: '2',
        email: 'admin@platform.local',
        role: 'platform_admin',
        isActive: true,
        totpEnabled: false,
        lastLoginAt: null,
      }),
    );

    TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { login: loginMock } },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: { get: () => '/admin' } } },
        },
      ],
    });

    const router = TestBed.inject(Router);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    const fixture = TestBed.createComponent(LoginComponent);
    const component = fixture.componentInstance;
    component.form.setValue({ email: 'admin', password: 'SystemAdmin!ChangeMe2026', totpCode: '' });
    component.submit();

    expect(loginMock).toHaveBeenCalledWith({
      email: 'admin',
      password: 'SystemAdmin!ChangeMe2026',
    });
  });
});

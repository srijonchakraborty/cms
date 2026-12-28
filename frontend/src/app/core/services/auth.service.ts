import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, catchError, finalize, map, of, shareReplay, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { ApiResponse, AuthUser } from '../models/cms.models';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiBaseUrl;

  private readonly userSignal = signal<AuthUser | null>(null);
  private readonly sessionLoadedSignal = signal(false);
  private refreshInFlight$: Observable<AuthUser | null> | null = null;

  readonly user = this.userSignal.asReadonly();
  readonly sessionLoaded = this.sessionLoadedSignal.asReadonly();
  readonly isAuthenticated = computed(() => this.userSignal() !== null);

  loadSession(): Observable<AuthUser | null> {
    if (this.sessionLoadedSignal()) {
      return of(this.userSignal());
    }
    return this.http.get<ApiResponse<{ user: AuthUser }>>(`${this.baseUrl}/auth/me`).pipe(
      map((res) => res.data.user),
      tap((user) => {
        this.userSignal.set(user);
        this.sessionLoadedSignal.set(true);
      }),
      catchError(() => {
        this.userSignal.set(null);
        this.sessionLoadedSignal.set(true);
        return of(null);
      }),
    );
  }

  login(payload: { email: string; password: string; totpCode?: string }): Observable<AuthUser> {
    return this.http
      .post<ApiResponse<{ user: AuthUser }>>(`${this.baseUrl}/auth/login`, payload)
      .pipe(
        map((res) => res.data.user),
        tap((user) => {
          this.userSignal.set(user);
          this.sessionLoadedSignal.set(true);
        }),
      );
  }

  acceptInvite(payload: { token: string; password: string }): Observable<AuthUser> {
    return this.http
      .post<ApiResponse<{ user: AuthUser }>>(`${this.baseUrl}/auth/accept-invite`, payload)
      .pipe(
        map((res) => res.data.user),
        tap((user) => {
          this.userSignal.set(user);
          this.sessionLoadedSignal.set(true);
        }),
      );
  }

  forgotPassword(email: string): Observable<{ message: string }> {
    return this.http
      .post<ApiResponse<{ message: string }>>(`${this.baseUrl}/auth/forgot-password`, { email })
      .pipe(map((res) => res.data));
  }

  resetPassword(payload: { token: string; newPassword: string }): Observable<{ success: boolean }> {
    return this.http
      .post<ApiResponse<{ success: boolean }>>(`${this.baseUrl}/auth/reset-password`, payload)
      .pipe(map((res) => res.data));
  }

  refreshSession(): Observable<AuthUser | null> {
    if (this.refreshInFlight$) {
      return this.refreshInFlight$;
    }

    this.refreshInFlight$ = this.http
      .post<ApiResponse<{ user: AuthUser }>>(`${this.baseUrl}/auth/refresh`, {})
      .pipe(
        map((res) => res.data.user),
        tap((user) => {
          this.userSignal.set(user);
          this.sessionLoadedSignal.set(true);
        }),
        catchError(() => {
          this.clearSession();
          return of(null);
        }),
        finalize(() => {
          this.refreshInFlight$ = null;
        }),
        shareReplay(1),
      );

    return this.refreshInFlight$;
  }

  logout(): Observable<void> {
    return this.http.post<void>(`${this.baseUrl}/auth/logout`, {}).pipe(
      catchError(() => of(undefined)),
      tap(() => this.clearSession()),
    );
  }

  clearSession(): void {
    this.userSignal.set(null);
    this.sessionLoadedSignal.set(true);
  }
}

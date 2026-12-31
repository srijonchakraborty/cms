import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, catchError, finalize, map, of, shareReplay, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { ApiResponse, AuthUser } from '../models/cms.models';
import { WorkspaceContextService } from './workspace-context.service';

interface AuthSessionData {
  user: AuthUser;
  csrfToken?: string;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly workspaceContext = inject(WorkspaceContextService);
  private readonly baseUrl = environment.apiBaseUrl;

  private readonly userSignal = signal<AuthUser | null>(null);
  private readonly csrfTokenSignal = signal<string | null>(null);
  private readonly sessionLoadedSignal = signal(false);
  private refreshInFlight$: Observable<AuthUser | null> | null = null;
  private csrfInFlight$: Observable<string | null> | null = null;

  readonly user = this.userSignal.asReadonly();
  readonly csrfToken = this.csrfTokenSignal.asReadonly();
  readonly sessionLoaded = this.sessionLoadedSignal.asReadonly();
  readonly isAuthenticated = computed(() => this.userSignal() !== null);

  loadSession(): Observable<AuthUser | null> {
    if (this.sessionLoadedSignal()) {
      return of(this.userSignal());
    }
    return this.http.get<ApiResponse<AuthSessionData>>(`${this.baseUrl}/auth/me`).pipe(
      tap((res) => this.applySessionData(res.data)),
      map((res) => res.data.user),
      catchError(() => {
        this.userSignal.set(null);
        this.csrfTokenSignal.set(null);
        this.sessionLoadedSignal.set(true);
        return of(null);
      }),
    );
  }

  login(payload: { email: string; password: string; totpCode?: string }): Observable<AuthUser> {
    return this.http
      .post<ApiResponse<AuthSessionData>>(`${this.baseUrl}/auth/login`, payload)
      .pipe(
        tap((res) => this.applySessionData(res.data)),
        map((res) => res.data.user),
      );
  }

  acceptInvite(payload: { token: string; password: string }): Observable<AuthUser> {
    return this.http
      .post<ApiResponse<AuthSessionData>>(`${this.baseUrl}/auth/accept-invite`, payload)
      .pipe(
        tap((res) => this.applySessionData(res.data)),
        map((res) => res.data.user),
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

  ensureCsrfToken(): Observable<string | null> {
    const existing = this.csrfTokenSignal();
    if (existing) {
      return of(existing);
    }
    if (this.csrfInFlight$) {
      return this.csrfInFlight$;
    }

    this.csrfInFlight$ = this.http
      .get<ApiResponse<{ csrfToken: string }>>(`${this.baseUrl}/auth/csrf-token`, {
        withCredentials: true,
      })
      .pipe(
        map((res) => res.data.csrfToken),
        tap((token) => {
          this.csrfTokenSignal.set(token);
        }),
        catchError(() => of(null)),
        finalize(() => {
          this.csrfInFlight$ = null;
        }),
        shareReplay(1),
      );

    return this.csrfInFlight$;
  }

  refreshSession(): Observable<AuthUser | null> {
    if (this.refreshInFlight$) {
      return this.refreshInFlight$;
    }

    this.refreshInFlight$ = this.http
      .post<ApiResponse<AuthSessionData>>(`${this.baseUrl}/auth/refresh`, {})
      .pipe(
        tap((res) => this.applySessionData(res.data)),
        map((res) => res.data.user),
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
    this.csrfTokenSignal.set(null);
    this.sessionLoadedSignal.set(true);
    this.workspaceContext.clear();
  }

  updateMe(payload: {
    email?: string;
    currentPassword?: string;
    newPassword?: string;
  }): Observable<{ user: AuthUser; passwordChanged: boolean }> {
    return this.http
      .patch<ApiResponse<{ user: AuthUser; passwordChanged: boolean }>>(
        `${this.baseUrl}/auth/me`,
        payload,
      )
      .pipe(
        map((res) => res.data),
        tap((data) => {
          if (data.passwordChanged) {
            this.clearSession();
          } else {
            this.userSignal.set(data.user);
          }
        }),
      );
  }

  applyUpdatedSelfUser(user: AuthUser): void {
    const current = this.userSignal();
    if (current && current.id === user.id) {
      this.userSignal.set(user);
    }
  }

  private applySessionData(data: AuthSessionData): void {
    this.userSignal.set(data.user);
    if (data.csrfToken) {
      this.csrfTokenSignal.set(data.csrfToken);
    }
    this.sessionLoadedSignal.set(true);
  }
}

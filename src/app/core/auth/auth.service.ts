import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, map, Observable, of, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  AuthSessionResponse,
  ChangePasswordRequest,
  ChangePasswordResponse,
  LoginProfileKey,
  LoginRequest,
  RecoverPasswordRequest,
  RecoverPasswordResponse,
  UserProfile,
  UserRole,
} from '../models/domain.models';
import { OfflineCacheService } from '../offline/offline-cache.service';
import { OfflineConnectivityService } from '../offline/offline-connectivity.service';

const TOKEN_KEY = 'credi_access_token';
const USER_KEY = 'credi_user_profile';

/**
 * Manages JWT session storage, reactive user signals, login, password updates, and offline hydration.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly offlineCache = inject(OfflineCacheService);
  private readonly connectivity = inject(OfflineConnectivityService);

  private readonly _token = signal<string | null>(this.readStoredToken());
  private readonly _user = signal<UserProfile | null>(this.readStoredUser());
  private readonly _sessionExpired = signal(false);

  /** Current JWT bearer token signal, or null when unauthenticated. */
  public readonly token = this._token.asReadonly();

  /** Current authenticated user profile signal. */
  public readonly user = this._user.asReadonly();

  /** Whether an active authenticated session exists. */
  public readonly isAuthenticated = computed(() => Boolean(this._token() && this._user()));

  /** Active user role derived from the current session. */
  public readonly role = computed(() => this._user()?.role ?? null);

  /** Whether the authenticated user must replace a temporary password before continuing. */
  public readonly mustChangePassword = computed(() => Boolean(this._user()?.mustChangePassword));

  /** Whether the previous session was terminated due to token expiry or invalidity. */
  public readonly sessionExpired = this._sessionExpired.asReadonly();

  /**
   * Authenticates a user against POST /api/auth/login and persists session tokens.
   *
   * @param payload Login credentials, profile selector ('TIENDA'|'CLIENTE'|'ADMIN'), and rememberMe flag.
   * @returns Observable emitting the mapped UserProfile.
   */
  public login(payload: LoginRequest): Observable<UserProfile> {
    return this.http.post<AuthSessionResponse>(`${environment.apiUrl}/auth/login`, payload).pipe(
      map((res) => {
        const profile = this.toUserProfile(res);
        this._sessionExpired.set(false);
        this.persistSession(res.token, profile, payload.rememberMe);
        return profile;
      }),
    );
  }

  /**
   * Refreshes the authenticated user profile from GET /api/auth/me.
   *
   * @returns Observable emitting the up-to-date UserProfile.
   */
  public loadCurrentUser(): Observable<UserProfile> {
    return this.http.get<AuthSessionResponse>(`${environment.apiUrl}/auth/me`).pipe(
      map((res) => this.toUserProfile(res)),
      tap((profile) => {
        this._sessionExpired.set(false);
        this._user.set(profile);
        const serialized = JSON.stringify(profile);
        const activeToken = this._token();
        if (sessionStorage.getItem(TOKEN_KEY) || !localStorage.getItem(TOKEN_KEY)) {
          sessionStorage.setItem(USER_KEY, serialized);
        }
        if (
          localStorage.getItem(TOKEN_KEY) &&
          (!activeToken || localStorage.getItem(TOKEN_KEY) === activeToken)
        ) {
          localStorage.setItem(USER_KEY, serialized);
        }
      }),
    );
  }

  /**
   * Ensures stored token sessions hydrate cleanly before protected route activation.
   *
   * @returns Observable emitting true if authenticated, false otherwise.
   */
  public ensureSessionHydrated(): Observable<boolean> {
    const token = this._token();
    if (!token) {
      return of(false);
    }
    const existingUser = this._user();
    if (existingUser) {
      if (!sessionStorage.getItem(TOKEN_KEY)) {
        sessionStorage.setItem(TOKEN_KEY, token);
        sessionStorage.setItem(USER_KEY, JSON.stringify(existingUser));
      }
      return of(true);
    }
    if (!this.connectivity.refreshFromNavigator()) {
      return of(false);
    }
    return this.loadCurrentUser().pipe(
      map(() => {
        this.connectivity.reportNetworkState(true);
        return true;
      }),
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 0) {
          this.connectivity.reportNetworkState(false);
          return of(Boolean(this._token() && this._user()));
        }
        this.clearStorage();
        this._sessionExpired.set(true);
        void this.router.navigate(['/login'], { queryParams: { reason: 'session_expired' } });
        return of(false);
      }),
    );
  }

  /**
   * Changes the authenticated user's password via POST /api/auth/change-password.
   *
   * @param payload Current and new passwords.
   * @returns Observable with Spanish confirmation message.
   */
  public changePassword(payload: ChangePasswordRequest): Observable<ChangePasswordResponse> {
    return this.http
      .post<ChangePasswordResponse>(`${environment.apiUrl}/auth/change-password`, payload)
      .pipe(
        tap(() => {
          const current = this._user();
          if (current) {
            const updated: UserProfile = { ...current, mustChangePassword: false };
            this._user.set(updated);
            const serialized = JSON.stringify(updated);
            const activeToken = this._token();
            if (sessionStorage.getItem(TOKEN_KEY)) {
              sessionStorage.setItem(USER_KEY, serialized);
            }
            if (
              localStorage.getItem(TOKEN_KEY) &&
              (!activeToken || localStorage.getItem(TOKEN_KEY) === activeToken)
            ) {
              localStorage.setItem(USER_KEY, serialized);
            }
          }
        }),
      );
  }

  /**
   * Submits a password recovery guidance request to POST /api/auth/recover-request.
   *
   * @param payload Account identifier requesting assistance.
   * @returns Observable with server recovery instructions.
   */
  public requestPasswordRecovery(
    payload: RecoverPasswordRequest,
  ): Observable<RecoverPasswordResponse> {
    return this.http.post<RecoverPasswordResponse>(
      `${environment.apiUrl}/auth/recover-request`,
      payload,
    );
  }

  /**
   * Clears stored credentials, purges scoped offline caches, and optionally redirects to login.
   *
   * @param redirectToLogin Whether to navigate to /login after clearing state.
   * @param reason Optional expiration reason to include in login query parameters.
   */
  public logout(redirectToLogin = true, reason?: 'session_expired'): void {
    this.offlineCache.clearAll();
    this.clearStorage();
    this._sessionExpired.set(reason === 'session_expired');
    if (redirectToLogin) {
      if (reason === 'session_expired') {
        void this.router.navigate(['/login'], { queryParams: { reason: 'session_expired' } });
      } else {
        void this.router.navigate(['/login']);
      }
    }
  }

  /**
   * Resolves the landing route for an authenticated user role.
   *
   * @param role User role assigned in JWT/profile.
   * @returns Absolute Angular route path.
   */
  public getDefaultRouteForRole(role: UserRole): string {
    switch (role) {
      case 'ADMIN_SISTEMA':
        return '/admin/stores';
      case 'ADMIN_NEGOCIO':
        return '/store/clients';
      case 'CLIENTE':
        return '/client/account';
    }
  }

  /**
   * Maps a UserRole enum to the login API profile key expected by POST /api/auth/login.
   *
   * @param role Internal UserRole value.
   * @returns Backend profile key ('TIENDA', 'CLIENTE', or 'ADMIN').
   */
  public toLoginProfileKey(role: UserRole): LoginProfileKey {
    switch (role) {
      case 'ADMIN_NEGOCIO':
        return 'TIENDA';
      case 'CLIENTE':
        return 'CLIENTE';
      case 'ADMIN_SISTEMA':
        return 'ADMIN';
    }
  }

  private toUserProfile(res: AuthSessionResponse): UserProfile {
    return {
      id: res.userId,
      role: res.role,
      storeId: res.storeId,
      storeName: res.storeName,
      clientId: res.clientId,
      clientCode: res.clientCode,
      email: res.email,
      fullName: res.displayName,
      mustChangePassword: Boolean(res.mustChangePassword),
    };
  }

  private persistSession(token: string, user: UserProfile, rememberMe: boolean): void {
    const serializedUser = JSON.stringify(user);
    sessionStorage.setItem(TOKEN_KEY, token);
    sessionStorage.setItem(USER_KEY, serializedUser);
    if (rememberMe) {
      localStorage.setItem(TOKEN_KEY, token);
      localStorage.setItem(USER_KEY, serializedUser);
    } else {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
    }
    this._token.set(token);
    this._user.set(user);
  }

  private clearStorage(): void {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
    this._token.set(null);
    this._user.set(null);
  }

  private readStoredToken(): string | null {
    return sessionStorage.getItem(TOKEN_KEY) ?? localStorage.getItem(TOKEN_KEY);
  }

  private readStoredUser(): UserProfile | null {
    const raw = sessionStorage.getItem(TOKEN_KEY)
      ? sessionStorage.getItem(USER_KEY)
      : (sessionStorage.getItem(USER_KEY) ?? localStorage.getItem(USER_KEY));
    if (!raw) {
      return null;
    }
    try {
      return JSON.parse(raw) as UserProfile;
    } catch {
      return null;
    }
  }
}

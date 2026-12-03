/**
 * Unit test suite for AuthService covering JWT session persistence, hydration, recovery, and role routing.
 * Verifies localStorage/sessionStorage isolation, /auth/me error cleanup, and multi-role route resolution.
 */
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { environment } from '../../../environments/environment';
import { AuthSessionResponse } from '../models/domain.models';
import { OfflineCacheService } from '../offline/offline-cache.service';
import { OfflineConnectivityService } from '../offline/offline-connectivity.service';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let service: AuthService;
  let httpMock: HttpTestingController;
  let routerSpy: jasmine.SpyObj<Router>;

  const sampleAuthResponse: AuthSessionResponse = {
    token: 'jwt-token-123',
    userId: '10',
    role: 'ADMIN_NEGOCIO',
    storeId: '3',
    storeName: 'Bodega Don Jose',
    clientId: null,
    clientCode: null,
    email: 'tienda@credi.pe',
    displayName: 'Don Jose',
  };

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    routerSpy = jasmine.createSpyObj<Router>('Router', ['navigate']);

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Router, useValue: routerSpy },
      ],
    });

    service = TestBed.inject(AuthService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
    sessionStorage.clear();
  });

  describe('GoodPathTests', () => {
    it('should login, map UserProfile, and persist session in localStorage when rememberMe is true', () => {
      // Arrange
      const payload = {
        profile: 'TIENDA' as const,
        identifier: 'tienda@credi.pe',
        password: 'secret',
        rememberMe: true,
      };
      let resultRole: string | undefined;

      // Act
      service.login(payload).subscribe((profile) => {
        resultRole = profile.role;
      });
      const req = httpMock.expectOne(`${environment.apiUrl}/auth/login`);
      expect(req.request.method).toBe('POST');
      req.flush(sampleAuthResponse);

      // Assert
      expect(resultRole).toBe('ADMIN_NEGOCIO');
      expect(service.isAuthenticated()).toBeTrue();
      expect(service.token()).toBe('jwt-token-123');
      expect(localStorage.getItem('credi_access_token')).toBe('jwt-token-123');
      expect(sessionStorage.getItem('credi_access_token')).toBe('jwt-token-123');
      expect(sessionStorage.getItem('credi_user_profile')).toContain('tienda@credi.pe');
    });

    it('should isolate tab identity by reading sessionStorage before localStorage and not clobbering localStorage when tab token differs', () => {
      // Arrange: another tab remembered Maria in localStorage, while this tab holds Tienda in sessionStorage
      localStorage.setItem('credi_access_token', 'maria-jwt');
      localStorage.setItem(
        'credi_user_profile',
        JSON.stringify({
          id: 'cli-1',
          role: 'CLIENTE',
          storeId: '3',
          storeName: 'Bodega Don Jose',
          clientId: 'cli-1',
          clientCode: 'CLI-001',
          email: 'maria.mendoza@credi.pe',
          fullName: 'Maria Mendoza',
        }),
      );
      sessionStorage.setItem('credi_access_token', 'tienda-jwt');
      sessionStorage.setItem(
        'credi_user_profile',
        JSON.stringify({
          id: '10',
          role: 'ADMIN_NEGOCIO',
          storeId: '3',
          storeName: 'Bodega Don Jose',
          clientId: null,
          clientCode: null,
          email: 'tienda@credi.pe',
          fullName: 'Don Jose',
        }),
      );

      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          { provide: Router, useValue: routerSpy },
        ],
      });
      const tabAService = TestBed.inject(AuthService);
      const tabAHttp = TestBed.inject(HttpTestingController);

      // Act: refresh /auth/me on Tab A
      tabAService.loadCurrentUser().subscribe();
      const meReq = tabAHttp.expectOne(`${environment.apiUrl}/auth/me`);
      meReq.flush(sampleAuthResponse);

      // Assert: Tab A keeps Tienda and leaves Maria intact in localStorage
      expect(tabAService.token()).toBe('tienda-jwt');
      expect(tabAService.role()).toBe('ADMIN_NEGOCIO');
      expect(tabAService.user()?.email).toBe('tienda@credi.pe');
      expect(localStorage.getItem('credi_access_token')).toBe('maria-jwt');
      expect(localStorage.getItem('credi_user_profile')).toContain('maria.mendoza@credi.pe');
      tabAHttp.verify();
    });

    it('should persist session in sessionStorage when rememberMe is false and submit password recovery', () => {
      // Arrange
      const loginPayload = {
        profile: 'CLIENTE' as const,
        identifier: 'maria.mendoza',
        password: 'secret',
        rememberMe: false,
      };
      let recoveryMsg: string | undefined;

      // Act
      service.login(loginPayload).subscribe();
      const loginReq = httpMock.expectOne(`${environment.apiUrl}/auth/login`);
      loginReq.flush({ ...sampleAuthResponse, role: 'CLIENTE', clientId: 'cli-1', clientCode: 'CLI-001' });

      service.requestPasswordRecovery({ identifier: 'maria.mendoza' }).subscribe((res) => {
        recoveryMsg = res.message;
      });
      const recReq = httpMock.expectOne(`${environment.apiUrl}/auth/recover-request`);
      recReq.flush({ message: 'Solicita una clave temporal al administrador.' });

      // Assert
      expect(sessionStorage.getItem('credi_access_token')).toBe('jwt-token-123');
      expect(localStorage.getItem('credi_access_token')).toBeNull();
      expect(recoveryMsg).toBe('Solicita una clave temporal al administrador.');
    });

    it('should resolve default routes and login profile keys for all 3 roles', () => {
      // Arrange
      const roles = ['ADMIN_SISTEMA', 'ADMIN_NEGOCIO', 'CLIENTE'] as const;

      // Act
      const routes = roles.map((r) => service.getDefaultRouteForRole(r));
      const profileKeys = roles.map((r) => service.toLoginProfileKey(r));

      // Assert
      expect(routes).toEqual(['/admin/stores', '/store/clients', '/client/account']);
      expect(profileKeys).toEqual(['ADMIN', 'TIENDA', 'CLIENTE']);
    });

    it('should hydrate immediately without HTTP call when both token and cached profile exist', () => {
      // Arrange
      localStorage.setItem('credi_access_token', 'cached-jwt');
      localStorage.setItem(
        'credi_user_profile',
        JSON.stringify({
          id: '10',
          role: 'ADMIN_SISTEMA',
          storeId: null,
          storeName: null,
          clientId: null,
          clientCode: null,
          email: 'admin@credi.pe',
          fullName: 'Admin',
        }),
      );
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          { provide: Router, useValue: routerSpy },
        ],
      });
      const hydratedService = TestBed.inject(AuthService);
      const freshHttpMock = TestBed.inject(HttpTestingController);
      let hydrated: boolean | undefined;

      // Act
      hydratedService.ensureSessionHydrated().subscribe((val) => {
        hydrated = val;
      });

      // Assert
      expect(hydrated).toBeTrue();
      expect(hydratedService.role()).toBe('ADMIN_SISTEMA');
      freshHttpMock.expectNone(`${environment.apiUrl}/auth/me`);
      freshHttpMock.verify();
    });

    it('should submit changePassword and update sessionStorage when loadCurrentUser refreshes non-remembered session', () => {
      // Arrange
      sessionStorage.setItem('credi_access_token', 'session-jwt');
      let changeMessage = '';
      let loadedEmail = '';

      // Act
      service.changePassword({ currentPassword: 'Old1!', newPassword: 'New2!' }).subscribe((res) => {
        changeMessage = res.message;
      });
      const pwdReq = httpMock.expectOne(`${environment.apiUrl}/auth/change-password`);
      expect(pwdReq.request.method).toBe('POST');
      expect(pwdReq.request.body).toEqual({ currentPassword: 'Old1!', newPassword: 'New2!' });
      pwdReq.flush({ message: 'Contrasena actualizada correctamente.' });

      service.loadCurrentUser().subscribe((profile) => {
        loadedEmail = profile.email;
      });
      const meReq = httpMock.expectOne(`${environment.apiUrl}/auth/me`);
      meReq.flush(sampleAuthResponse);

      // Assert
      expect(changeMessage).toBe('Contrasena actualizada correctamente.');
      expect(loadedEmail).toBe('tienda@credi.pe');
      expect(sessionStorage.getItem('credi_user_profile')).toContain('tienda@credi.pe');
      expect(localStorage.getItem('credi_user_profile')).toBeNull();
    });

    it('should map mustChangePassword on login and clear it when changePassword succeeds', () => {
      // Arrange
      let profileFlag: boolean | undefined;

      // Act
      service
        .login({
          profile: 'TIENDA',
          identifier: 'tienda@credi.pe',
          password: 'TempPassword1!',
          rememberMe: false,
        })
        .subscribe((profile) => {
          profileFlag = profile.mustChangePassword;
        });
      httpMock
        .expectOne(`${environment.apiUrl}/auth/login`)
        .flush({ ...sampleAuthResponse, mustChangePassword: true });

      const beforeChange = service.mustChangePassword();
      service.changePassword({ currentPassword: 'TempPassword1!', newPassword: 'NewPassword2@' }).subscribe();
      httpMock
        .expectOne(`${environment.apiUrl}/auth/change-password`)
        .flush({ message: 'Actualizada' });

      // Assert
      expect(profileFlag).toBeTrue();
      expect(beforeChange).toBeTrue();
      expect(service.mustChangePassword()).toBeFalse();
      expect(sessionStorage.getItem('credi_user_profile')).toContain('"mustChangePassword":false');
    });
  });

  describe('BadPathTests', () => {
    it('should return false from ensureSessionHydrated when no token is stored', () => {
      // Arrange
      let hydrated: boolean | undefined;

      // Act
      service.ensureSessionHydrated().subscribe((val) => {
        hydrated = val;
      });

      // Assert
      expect(hydrated).toBeFalse();
      expect(service.isAuthenticated()).toBeFalse();
    });

    it('should clear storage and return false when /auth/me fails with 401 during hydration', () => {
      // Arrange
      sessionStorage.setItem('credi_access_token', 'expired-token');
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          { provide: Router, useValue: routerSpy },
        ],
      });
      const freshService = TestBed.inject(AuthService);
      const freshHttpMock = TestBed.inject(HttpTestingController);
      let hydrated: boolean | undefined;

      // Act
      freshService.ensureSessionHydrated().subscribe((val) => {
        hydrated = val;
      });
      const req = freshHttpMock.expectOne(`${environment.apiUrl}/auth/me`);
      req.flush({ message: 'Unauthorized' }, { status: 401, statusText: 'Unauthorized' });

      // Assert
      expect(hydrated).toBeFalse();
      expect(freshService.token()).toBeNull();
      expect(freshService.sessionExpired()).toBeTrue();
      expect(routerSpy.navigate).toHaveBeenCalledWith(['/login'], {
        queryParams: { reason: 'session_expired' },
      });
      expect(sessionStorage.getItem('credi_access_token')).toBeNull();
      freshHttpMock.verify();
    });

    it('should preserve stored session token and flag connectivity offline on HTTP status 0 during hydration', () => {
      // Arrange
      localStorage.setItem('credi_access_token', 'offline-preserved-jwt');
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          { provide: Router, useValue: routerSpy },
        ],
      });
      const freshService = TestBed.inject(AuthService);
      const connectivity = TestBed.inject(OfflineConnectivityService);
      const freshHttpMock = TestBed.inject(HttpTestingController);
      spyOn(connectivity, 'refreshFromNavigator').and.returnValue(true);
      let hydrated: boolean | undefined;

      // Act
      freshService.ensureSessionHydrated().subscribe((val) => {
        hydrated = val;
      });
      const req = freshHttpMock.expectOne(`${environment.apiUrl}/auth/me`);
      req.error(new ProgressEvent('error'), { status: 0, statusText: 'Unknown Error' });

      // Assert
      expect(hydrated).toBeFalse();
      expect(connectivity.isOnline()).toBeFalse();
      expect(freshService.token()).toBe('offline-preserved-jwt');
      expect(localStorage.getItem('credi_access_token')).toBe('offline-preserved-jwt');
      freshHttpMock.verify();
    });

    it('should propagate backend error when changePassword fails validation', () => {
      // Arrange
      let errorStatus = 0;

      // Act
      service.changePassword({ currentPassword: 'Wrong', newPassword: 'ValidPassword1!' }).subscribe({
        error: (err) => {
          errorStatus = err.status;
        },
      });
      const req = httpMock.expectOne(`${environment.apiUrl}/auth/change-password`);
      req.flush({ message: 'Contrasena actual incorrecta.' }, { status: 400, statusText: 'Bad Request' });

      // Assert
      expect(errorStatus).toBe(400);
    });

    it('should recover cleanly when stored user JSON is malformed and hydrate via /auth/me', () => {
      // Arrange
      localStorage.setItem('credi_access_token', 'valid-token');
      localStorage.setItem('credi_user_profile', '{invalid-json');
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          { provide: Router, useValue: routerSpy },
        ],
      });
      const freshService = TestBed.inject(AuthService);
      const freshHttpMock = TestBed.inject(HttpTestingController);
      let hydrated: boolean | undefined;

      // Act
      freshService.ensureSessionHydrated().subscribe((val) => {
        hydrated = val;
      });
      const req = freshHttpMock.expectOne(`${environment.apiUrl}/auth/me`);
      req.flush(sampleAuthResponse);

      // Assert
      expect(hydrated).toBeTrue();
      expect(freshService.user()?.email).toBe('tienda@credi.pe');
      freshHttpMock.verify();
    });
  });

  describe('NeutralPathTests', () => {
    it('should keep cached authenticated session offline without calling /auth/me', () => {
      // Arrange
      localStorage.setItem('credi_access_token', 'cached-jwt');
      localStorage.setItem(
        'credi_user_profile',
        JSON.stringify({
          id: '10',
          role: 'ADMIN_NEGOCIO',
          storeId: '3',
          storeName: 'Bodega Don Jose',
          clientId: null,
          clientCode: null,
          email: 'tienda@credi.pe',
          fullName: 'Don Jose',
        }),
      );
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          { provide: Router, useValue: routerSpy },
        ],
      });
      const cachedOfflineService = TestBed.inject(AuthService);
      const connectivity = TestBed.inject(OfflineConnectivityService);
      spyOn(connectivity, 'refreshFromNavigator').and.returnValue(false);
      let cachedOfflineHydrated: boolean | undefined;

      // Act
      cachedOfflineService.ensureSessionHydrated().subscribe((val) => {
        cachedOfflineHydrated = val;
      });

      // Assert
      expect(cachedOfflineHydrated).toBeTrue();
      expect(cachedOfflineService.isAuthenticated()).toBeTrue();
    });

    it('should preserve token without calling /auth/me when user profile is absent offline', () => {
      // Arrange
      localStorage.setItem('credi_access_token', 'token-only-jwt');
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          { provide: Router, useValue: routerSpy },
        ],
      });
      const tokenOnlyService = TestBed.inject(AuthService);
      const tokenOnlyConn = TestBed.inject(OfflineConnectivityService);
      const tokenOnlyHttp = TestBed.inject(HttpTestingController);
      spyOn(tokenOnlyConn, 'refreshFromNavigator').and.returnValue(false);
      let tokenOnlyHydrated: boolean | undefined;

      // Act
      tokenOnlyService.ensureSessionHydrated().subscribe((val) => {
        tokenOnlyHydrated = val;
      });

      // Assert
      expect(tokenOnlyHydrated).toBeFalse();
      expect(localStorage.getItem('credi_access_token')).toBe('token-only-jwt');
      tokenOnlyHttp.expectNone(`${environment.apiUrl}/auth/me`);
      tokenOnlyHttp.verify();
    });

    it('should clear storage, purge offline cache, and navigate to /login on logout(true)', () => {
      // Arrange
      localStorage.setItem('credi_access_token', 'abc');
      const cache = TestBed.inject(OfflineCacheService);
      cache.set('store-3', 'catalog', [{ id: '1' }]);

      // Act
      service.logout(true);

      // Assert
      expect(service.token()).toBeNull();
      expect(localStorage.getItem('credi_access_token')).toBeNull();
      expect(cache.get('store-3', 'catalog')).toBeNull();
      expect(routerSpy.navigate).toHaveBeenCalledWith(['/login']);
    });

    it('should navigate to /login?reason=session_expired when logout is called with session_expired', () => {
      // Arrange
      sessionStorage.setItem('credi_access_token', 'expired');

      // Act
      service.logout(true, 'session_expired');

      // Assert
      expect(service.sessionExpired()).toBeTrue();
      expect(routerSpy.navigate).toHaveBeenCalledWith(['/login'], {
        queryParams: { reason: 'session_expired' },
      });
    });

    it('should clear storage without navigating on logout(false)', () => {
      // Arrange
      sessionStorage.setItem('credi_access_token', 'abc');

      // Act
      service.logout(false);

      // Assert
      expect(sessionStorage.getItem('credi_access_token')).toBeNull();
      expect(routerSpy.navigate).not.toHaveBeenCalled();
    });
  });
});

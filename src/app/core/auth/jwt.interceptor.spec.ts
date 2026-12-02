/**
 * Unit test suite for jwtInterceptor verifying Bearer token attachment and 401 session revocation.
 * Ensures public authentication endpoints skip Authorization headers and protected API errors redirect safely.
 */
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';
import { jwtInterceptor } from './jwt.interceptor';

describe('jwtInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let authServiceSpy: jasmine.SpyObj<AuthService>;
  let routerSpy: jasmine.SpyObj<Router>;

  beforeEach(() => {
    authServiceSpy = jasmine.createSpyObj<AuthService>('AuthService', ['token', 'logout']);
    routerSpy = jasmine.createSpyObj<Router>('Router', ['navigate']);
    routerSpy.navigate.and.returnValue(Promise.resolve(true));

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([jwtInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: authServiceSpy },
        { provide: Router, useValue: routerSpy },
      ],
    });

    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  describe('GoodPathTests', () => {
    it('should attach Authorization Bearer header on protected API calls when token exists', () => {
      // Arrange
      authServiceSpy.token.and.returnValue('my-jwt-token');

      // Act
      http.get(`${environment.apiUrl}/store/clients`).subscribe();
      const req = httpMock.expectOne(`${environment.apiUrl}/store/clients`);

      // Assert
      expect(req.request.headers.get('Authorization')).toBe('Bearer my-jwt-token');
      req.flush([]);
    });

    it('should attach Bearer token on authenticated /api/auth/change-password endpoint', () => {
      // Arrange
      authServiceSpy.token.and.returnValue('active-jwt-token');

      // Act
      http.post(`${environment.apiUrl}/auth/change-password`, { currentPassword: 'a', newPassword: 'b' }).subscribe();
      const req = httpMock.expectOne(`${environment.apiUrl}/auth/change-password`);

      // Assert
      expect(req.request.headers.get('Authorization')).toBe('Bearer active-jwt-token');
      req.flush({ message: 'Clave actualizada' });
    });
  });

  describe('BadPathTests', () => {
    it('should call authService.logout(true, "session_expired") on 401 response for protected API calls', () => {
      // Arrange
      authServiceSpy.token.and.returnValue('expired-jwt');
      let errorStatus = 0;

      // Act
      http.get(`${environment.apiUrl}/admin/stores`).subscribe({
        error: (err) => {
          errorStatus = err.status;
        },
      });
      const req = httpMock.expectOne(`${environment.apiUrl}/admin/stores`);
      req.flush({ message: 'Expired' }, { status: 401, statusText: 'Unauthorized' });

      // Assert
      expect(errorStatus).toBe(401);
      expect(authServiceSpy.logout).toHaveBeenCalledWith(true, 'session_expired');
    });

    it('should redirect to /cambiar-clave on 403 PASSWORD_CHANGE_REQUIRED error', () => {
      // Arrange
      authServiceSpy.token.and.returnValue('temp-jwt');
      let errorStatus = 0;

      // Act
      http.get(`${environment.apiUrl}/store/clients`).subscribe({
        error: (err) => {
          errorStatus = err.status;
        },
      });
      const req = httpMock.expectOne(`${environment.apiUrl}/store/clients`);
      req.flush(
        { errorCode: 'PASSWORD_CHANGE_REQUIRED', message: 'Cambio de clave requerido' },
        { status: 403, statusText: 'Forbidden' },
      );

      // Assert
      expect(errorStatus).toBe(403);
      expect(routerSpy.navigate).toHaveBeenCalledWith(['/cambiar-clave']);
    });

    it('should not call authService.logout on 401 response for public /api/auth/login or /api/auth/recover-request calls', () => {
      // Arrange
      authServiceSpy.token.and.returnValue(null);
      let loginErrorStatus = 0;
      let recoverErrorStatus = 0;

      // Act
      http.post(`${environment.apiUrl}/auth/login`, {}).subscribe({
        error: (err) => {
          loginErrorStatus = err.status;
        },
      });
      const req = httpMock.expectOne(`${environment.apiUrl}/auth/login`);
      req.flush({ message: 'Bad credentials' }, { status: 401, statusText: 'Unauthorized' });

      http.post(`${environment.apiUrl}/auth/recover-request`, {}).subscribe({
        error: (err) => {
          recoverErrorStatus = err.status;
        },
      });
      const recReq = httpMock.expectOne(`${environment.apiUrl}/auth/recover-request`);
      recReq.flush({ message: 'Rejected' }, { status: 401, statusText: 'Unauthorized' });

      // Assert
      expect(loginErrorStatus).toBe(401);
      expect(recoverErrorStatus).toBe(401);
      expect(authServiceSpy.logout).not.toHaveBeenCalled();
    });

    it('should not logout when a protected API call fails with offline status 0 or 500 error', () => {
      // Arrange
      authServiceSpy.token.and.returnValue('valid-jwt');
      let offlineStatus = -1;
      let serverStatus = 0;

      // Act
      http.get(`${environment.apiUrl}/store/products`).subscribe({
        error: (err) => {
          offlineStatus = err.status;
        },
      });
      const offlineReq = httpMock.expectOne(`${environment.apiUrl}/store/products`);
      offlineReq.error(new ProgressEvent('error'), { status: 0, statusText: 'Unknown Error' });

      http.get(`${environment.apiUrl}/store/products`).subscribe({
        error: (err) => {
          serverStatus = err.status;
        },
      });
      const serverReq = httpMock.expectOne(`${environment.apiUrl}/store/products`);
      serverReq.flush({ message: 'Server error' }, { status: 500, statusText: 'Internal Server Error' });

      // Assert
      expect(offlineStatus).toBe(0);
      expect(serverStatus).toBe(500);
      expect(authServiceSpy.logout).not.toHaveBeenCalled();
    });

    it('should not call authService.logout on 401 response for /api/public/ endpoints', () => {
      // Arrange
      authServiceSpy.token.and.returnValue('expired-jwt');
      let publicErrorStatus = 0;

      // Act
      http.get(`${environment.apiUrl}/public/affiliations/AFI-2026-0001`).subscribe({
        error: (err) => {
          publicErrorStatus = err.status;
        },
      });
      const req = httpMock.expectOne(`${environment.apiUrl}/public/affiliations/AFI-2026-0001`);
      req.flush({ message: 'Unauthorized' }, { status: 401, statusText: 'Unauthorized' });

      // Assert
      expect(publicErrorStatus).toBe(401);
      expect(authServiceSpy.logout).not.toHaveBeenCalled();
    });
  });

  describe('DemoEndpointTests', () => {
    it('should not attach Bearer header on /api/demo/ endpoints even when token exists', () => {
      // Arrange
      authServiceSpy.token.and.returnValue('my-jwt-token');

      // Act
      http.get(`${environment.apiUrl}/demo/status`).subscribe();
      const req = httpMock.expectOne(`${environment.apiUrl}/demo/status`);

      // Assert
      expect(req.request.headers.has('Authorization')).toBeFalse();
      req.flush({});
    });

    it('should not attach Bearer header nor logout on 401 for the public health probe', () => {
      // Arrange
      authServiceSpy.token.and.returnValue('expired-jwt');
      let status = 0;

      // Act
      http.get(`${environment.apiUrl}/health`).subscribe({
        error: (err) => {
          status = err.status;
        },
      });
      const req = httpMock.expectOne(`${environment.apiUrl}/health`);
      const hasAuthorization = req.request.headers.has('Authorization');
      req.flush({ message: 'Unauthorized' }, { status: 401, statusText: 'Unauthorized' });

      // Assert
      expect(hasAuthorization).toBeFalse();
      expect(status).toBe(401);
      expect(authServiceSpy.logout).not.toHaveBeenCalled();
    });

    it('should not call authService.logout on 401 from /api/demo/ endpoints', () => {
      // Arrange
      authServiceSpy.token.and.returnValue('expired-jwt');
      let status = 0;

      // Act
      http.post(`${environment.apiUrl}/demo/reset`, null).subscribe({
        error: (err) => {
          status = err.status;
        },
      });
      const req = httpMock.expectOne(`${environment.apiUrl}/demo/reset`);
      req.flush({ message: 'Unauthorized' }, { status: 401, statusText: 'Unauthorized' });

      // Assert
      expect(status).toBe(401);
      expect(authServiceSpy.logout).not.toHaveBeenCalled();
    });
  });

  describe('NeutralPathTests', () => {
    it('should pass through /api/public/ endpoints without Authorization header even when token exists', () => {
      // Arrange
      authServiceSpy.token.and.returnValue('my-jwt-token');

      // Act
      http.post(`${environment.apiUrl}/public/affiliations`, { ruc: '20601234567' }).subscribe();
      const postPublicReq = httpMock.expectOne(`${environment.apiUrl}/public/affiliations`);

      http.get(`${environment.apiUrl}/public/account-requests/SOL-2026-0001`).subscribe();
      const getPublicReq = httpMock.expectOne(
        `${environment.apiUrl}/public/account-requests/SOL-2026-0001`,
      );

      // Assert
      expect(postPublicReq.request.headers.has('Authorization')).toBeFalse();
      expect(getPublicReq.request.headers.has('Authorization')).toBeFalse();
      postPublicReq.flush({});
      getPublicReq.flush({});
    });

    it('should not attach Bearer header on public auth endpoints, non-API URLs, or when token is null', () => {
      // Arrange
      authServiceSpy.token.and.returnValue('my-jwt-token');

      // Act
      http.post(`${environment.apiUrl}/auth/login`, {}).subscribe();
      const loginReq = httpMock.expectOne(`${environment.apiUrl}/auth/login`);

      http.post(`${environment.apiUrl}/auth/recover-request`, {}).subscribe();
      const recoverReq = httpMock.expectOne(`${environment.apiUrl}/auth/recover-request`);

      http.get('https://assets.example.org/item.jpg').subscribe();
      const externalReq = httpMock.expectOne('https://assets.example.org/item.jpg');

      authServiceSpy.token.and.returnValue(null);
      http.get('/api/store/catalog').subscribe();
      const noTokenReq = httpMock.expectOne('/api/store/catalog');

      // Assert
      expect(loginReq.request.headers.has('Authorization')).toBeFalse();
      expect(recoverReq.request.headers.has('Authorization')).toBeFalse();
      expect(externalReq.request.headers.has('Authorization')).toBeFalse();
      expect(noTokenReq.request.headers.has('Authorization')).toBeFalse();
      loginReq.flush({});
      recoverReq.flush({});
      externalReq.flush({});
      noTokenReq.flush([]);
    });
  });
});

/**
 * Unit test suite for functional route guards (authGuard, roleGuard, guestOnlyGuard).
 * Verifies role-based access control across ADMIN_SISTEMA, ADMIN_NEGOCIO, and CLIENTE profiles.
 */
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { Observable, of } from 'rxjs';
import { UserRole } from '../models/domain.models';
import { AuthService } from './auth.service';
import { authGuard, guestOnlyGuard, roleGuard } from './role.guard';

describe('role.guard', () => {
  let authServiceSpy: jasmine.SpyObj<AuthService>;
  let routerSpy: jasmine.SpyObj<Router>;
  const dummyRoute = {} as ActivatedRouteSnapshot;
  const dummyState = { url: '/store/clients' } as RouterStateSnapshot;

  beforeEach(() => {
    authServiceSpy = jasmine.createSpyObj<AuthService>('AuthService', [
      'ensureSessionHydrated',
      'role',
      'getDefaultRouteForRole',
      'mustChangePassword',
      'sessionExpired',
    ]);
    authServiceSpy.mustChangePassword.and.returnValue(false);
    authServiceSpy.sessionExpired.and.returnValue(false);
    routerSpy = jasmine.createSpyObj<Router>('Router', ['createUrlTree']);
    routerSpy.createUrlTree.and.callFake((commands: unknown[]) => ({ commands } as unknown as UrlTree));

    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: authServiceSpy },
        { provide: Router, useValue: routerSpy },
      ],
    });
  });

  describe('GoodPathTests', () => {
    it('should allow ADMIN_SISTEMA, ADMIN_NEGOCIO, and CLIENTE on their matching roleGuard', () => {
      // Arrange
      const roles: UserRole[] = ['ADMIN_SISTEMA', 'ADMIN_NEGOCIO', 'CLIENTE'];
      authServiceSpy.ensureSessionHydrated.and.returnValue(of(true));
      const results: Array<boolean | UrlTree | undefined> = [];

      // Act
      for (const role of roles) {
        authServiceSpy.role.and.returnValue(role);
        const guard = roleGuard([role]);
        TestBed.runInInjectionContext(() => {
          (guard(dummyRoute, dummyState) as Observable<boolean | UrlTree>).subscribe((res) => {
            results.push(res);
          });
        });
      }

      // Assert
      expect(results).toEqual([true, true, true]);
    });

    it('should allow authenticated user through authGuard', () => {
      // Arrange
      authServiceSpy.ensureSessionHydrated.and.returnValue(of(true));
      let result: boolean | UrlTree | undefined;

      // Act
      TestBed.runInInjectionContext(() => {
        (authGuard(dummyRoute, dummyState) as Observable<boolean | UrlTree>).subscribe((res) => {
          result = res;
        });
      });

      // Assert
      expect(result).toBeTrue();
    });

    it('should allow any role listed in a multi-role roleGuard array', () => {
      // Arrange
      authServiceSpy.ensureSessionHydrated.and.returnValue(of(true));
      authServiceSpy.role.and.returnValue('ADMIN_NEGOCIO');
      const guard = roleGuard(['ADMIN_SISTEMA', 'ADMIN_NEGOCIO']);
      let result: boolean | UrlTree | undefined;

      // Act
      TestBed.runInInjectionContext(() => {
        (guard(dummyRoute, dummyState) as Observable<boolean | UrlTree>).subscribe((res) => {
          result = res;
        });
      });

      // Assert
      expect(result).toBeTrue();
    });
  });

  describe('BadPathTests', () => {
    it('should redirect unauthenticated user to /login in authGuard and roleGuard', () => {
      // Arrange
      authServiceSpy.ensureSessionHydrated.and.returnValue(of(false));
      const guard = roleGuard(['ADMIN_NEGOCIO']);
      let authRes: boolean | UrlTree | undefined;
      let roleRes: boolean | UrlTree | undefined;

      // Act
      TestBed.runInInjectionContext(() => {
        (authGuard(dummyRoute, dummyState) as Observable<boolean | UrlTree>).subscribe((res) => {
          authRes = res;
        });
        (guard(dummyRoute, dummyState) as Observable<boolean | UrlTree>).subscribe((res) => {
          roleRes = res;
        });
      });

      // Assert
      expect(routerSpy.createUrlTree).toHaveBeenCalledWith(['/login']);
      expect(authRes).toBeDefined();
      expect(roleRes).toBeDefined();
    });

    it('should redirect CLIENTE away from ADMIN_SISTEMA route to /client/account', () => {
      // Arrange
      authServiceSpy.ensureSessionHydrated.and.returnValue(of(true));
      authServiceSpy.role.and.returnValue('CLIENTE');
      authServiceSpy.getDefaultRouteForRole.and.returnValue('/client/account');
      const guard = roleGuard(['ADMIN_SISTEMA']);

      // Act
      TestBed.runInInjectionContext(() => {
        (guard(dummyRoute, dummyState) as Observable<boolean | UrlTree>).subscribe();
      });

      // Assert
      expect(routerSpy.createUrlTree).toHaveBeenCalledWith(['/client/account']);
    });

    it('should redirect ADMIN_NEGOCIO away from ADMIN_SISTEMA and ADMIN_SISTEMA away from CLIENTE routes', () => {
      // Arrange
      authServiceSpy.ensureSessionHydrated.and.returnValue(of(true));
      const adminGuard = roleGuard(['ADMIN_SISTEMA']);
      const clientGuard = roleGuard(['CLIENTE']);

      // Act
      authServiceSpy.role.and.returnValue('ADMIN_NEGOCIO');
      authServiceSpy.getDefaultRouteForRole.and.returnValue('/store/clients');
      TestBed.runInInjectionContext(() => {
        (adminGuard(dummyRoute, dummyState) as Observable<boolean | UrlTree>).subscribe();
      });

      authServiceSpy.role.and.returnValue('ADMIN_SISTEMA');
      authServiceSpy.getDefaultRouteForRole.and.returnValue('/admin/stores');
      TestBed.runInInjectionContext(() => {
        (clientGuard(dummyRoute, dummyState) as Observable<boolean | UrlTree>).subscribe();
      });

      // Assert
      expect(routerSpy.createUrlTree).toHaveBeenCalledWith(['/store/clients']);
      expect(routerSpy.createUrlTree).toHaveBeenCalledWith(['/admin/stores']);
    });

    it('should redirect to /login in roleGuard when hydrated session has null role', () => {
      // Arrange
      authServiceSpy.ensureSessionHydrated.and.returnValue(of(true));
      authServiceSpy.role.and.returnValue(null);
      const guard = roleGuard(['CLIENTE']);

      // Act
      TestBed.runInInjectionContext(() => {
        (guard(dummyRoute, dummyState) as Observable<boolean | UrlTree>).subscribe();
      });

      // Assert
      expect(routerSpy.createUrlTree).toHaveBeenCalledWith(['/login']);
    });

    it('should redirect to /cambiar-clave when mustChangePassword is true on protected routes and allow /cambiar-clave itself', () => {
      // Arrange
      authServiceSpy.ensureSessionHydrated.and.returnValue(of(true));
      authServiceSpy.role.and.returnValue('ADMIN_NEGOCIO');
      authServiceSpy.mustChangePassword.and.returnValue(true);
      const storeGuard = roleGuard(['ADMIN_NEGOCIO']);
      const forcePwdState = { url: '/cambiar-clave' } as RouterStateSnapshot;
      let forcePwdRes: boolean | UrlTree | undefined;

      // Act
      TestBed.runInInjectionContext(() => {
        (storeGuard(dummyRoute, dummyState) as Observable<boolean | UrlTree>).subscribe();
        (storeGuard(dummyRoute, forcePwdState) as Observable<boolean | UrlTree>).subscribe((res) => {
          forcePwdRes = res;
        });
      });

      // Assert
      expect(routerSpy.createUrlTree).toHaveBeenCalledWith(['/cambiar-clave']);
      expect(forcePwdRes).toBeTrue();
    });

    it('should redirect to /login?reason=session_expired when sessionExpired is true', () => {
      // Arrange
      authServiceSpy.ensureSessionHydrated.and.returnValue(of(false));
      authServiceSpy.sessionExpired.and.returnValue(true);
      const guard = roleGuard(['CLIENTE']);

      // Act
      TestBed.runInInjectionContext(() => {
        (guard(dummyRoute, dummyState) as Observable<boolean | UrlTree>).subscribe();
      });

      // Assert
      expect(routerSpy.createUrlTree).toHaveBeenCalledWith(['/login'], {
        queryParams: { reason: 'session_expired' },
      });
    });
  });

  describe('NeutralPathTests', () => {
    it('should allow unauthenticated visitor or null-role session through guestOnlyGuard', () => {
      // Arrange
      authServiceSpy.ensureSessionHydrated.and.returnValue(of(false));
      let unauthRes: boolean | UrlTree | undefined;
      let nullRoleRes: boolean | UrlTree | undefined;

      // Act
      TestBed.runInInjectionContext(() => {
        (guestOnlyGuard(dummyRoute, dummyState) as Observable<boolean | UrlTree>).subscribe((res) => {
          unauthRes = res;
        });
      });

      authServiceSpy.ensureSessionHydrated.and.returnValue(of(true));
      authServiceSpy.role.and.returnValue(null);
      TestBed.runInInjectionContext(() => {
        (guestOnlyGuard(dummyRoute, dummyState) as Observable<boolean | UrlTree>).subscribe((res) => {
          nullRoleRes = res;
        });
      });

      // Assert
      expect(unauthRes).toBeTrue();
      expect(nullRoleRes).toBeTrue();
    });

    it('should redirect authenticated user in guestOnlyGuard to their role default route', () => {
      // Arrange
      authServiceSpy.ensureSessionHydrated.and.returnValue(of(true));
      authServiceSpy.role.and.returnValue('ADMIN_NEGOCIO');
      authServiceSpy.getDefaultRouteForRole.and.returnValue('/store/clients');

      // Act
      TestBed.runInInjectionContext(() => {
        (guestOnlyGuard(dummyRoute, dummyState) as Observable<boolean | UrlTree>).subscribe();
      });

      // Assert
      expect(routerSpy.createUrlTree).toHaveBeenCalledWith(['/store/clients']);
    });

    it('should redirect to /cambiar-clave in guestOnlyGuard when mustChangePassword is true', () => {
      // Arrange
      authServiceSpy.ensureSessionHydrated.and.returnValue(of(true));
      authServiceSpy.role.and.returnValue('CLIENTE');
      authServiceSpy.mustChangePassword.and.returnValue(true);

      // Act
      TestBed.runInInjectionContext(() => {
        (guestOnlyGuard(dummyRoute, dummyState) as Observable<boolean | UrlTree>).subscribe();
      });

      // Assert
      expect(routerSpy.createUrlTree).toHaveBeenCalledWith(['/cambiar-clave']);
    });
  });
});

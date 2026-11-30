import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { UserRole } from '../models/domain.models';
import { AuthService } from './auth.service';

/**
 * Route guard ensuring the user holds an authenticated session before accessing app pages.
 *
 * @returns Boolean or UrlTree redirecting unauthenticated visitors to /login.
 */
export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  return auth.ensureSessionHydrated().pipe(
    map((valid) => {
      if (valid) {
        return true;
      }
      return auth.sessionExpired?.()
        ? router.createUrlTree(['/login'], { queryParams: { reason: 'session_expired' } })
        : router.createUrlTree(['/login']);
    }),
  );
};

/**
 * Factory creating a route guard restricted to specific Credi user roles.
 *
 * @param allowedRoles Permitted roles for the target route subtree.
 * @returns CanActivateFn checking role authorization.
 */
export function roleGuard(allowedRoles: UserRole[]): CanActivateFn {
  return (_route, state) => {
    const auth = inject(AuthService);
    const router = inject(Router);

    return auth.ensureSessionHydrated().pipe(
      map((valid) => {
        if (!valid) {
          return auth.sessionExpired?.()
            ? router.createUrlTree(['/login'], { queryParams: { reason: 'session_expired' } })
            : router.createUrlTree(['/login']);
        }
        const currentRole = auth.role();
        if (currentRole && allowedRoles.includes(currentRole)) {
          const isForcePwdRoute = state?.url?.startsWith('/cambiar-clave') ?? false;
          if (auth.mustChangePassword?.() && !isForcePwdRoute) {
            return router.createUrlTree(['/cambiar-clave']);
          }
          return true;
        }
        if (currentRole) {
          if (auth.mustChangePassword?.()) {
            return router.createUrlTree(['/cambiar-clave']);
          }
          return router.createUrlTree([auth.getDefaultRouteForRole(currentRole)]);
        }
        return router.createUrlTree(['/login']);
      }),
    );
  };
}

/**
 * Guard redirecting already-authenticated users away from /login to their role home.
 *
 * @returns Boolean or UrlTree targeting the role default route.
 */
export const guestOnlyGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  return auth.ensureSessionHydrated().pipe(
    map((valid) => {
      if (!valid) {
        return true;
      }
      if (auth.mustChangePassword?.()) {
        return router.createUrlTree(['/cambiar-clave']);
      }
      const role = auth.role();
      return role ? router.createUrlTree([auth.getDefaultRouteForRole(role)]) : true;
    }),
  );
};

import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';

/**
 * Functional HTTP interceptor attaching the Bearer JWT on API calls and handling 401 expiry.
 *
 * @param req Outgoing HTTP request.
 * @param next Next handler in the Angular HTTP chain.
 * @returns Observable HTTP event stream.
 */
export const jwtInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const router = inject(Router);
  const isApiCall = req.url.startsWith(environment.apiUrl) || req.url.startsWith('/api');
  const isPublicAuth =
    req.url.includes('/api/auth/login') ||
    req.url.includes('/api/auth/recover-request') ||
    req.url.includes('/api/public/') ||
    req.url.includes('/api/demo/') ||
    req.url.endsWith('/api/health');

  const token = authService.token();
  const authReq =
    isApiCall && !isPublicAuth && token
      ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
      : req;

  return next(authReq).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && !isPublicAuth) {
        if (error.status === 401) {
          authService.logout(true, 'session_expired');
        } else if (
          error.status === 403 &&
          typeof error.error === 'object' &&
          error.error !== null &&
          (error.error as { errorCode?: string }).errorCode === 'PASSWORD_CHANGE_REQUIRED'
        ) {
          void router.navigate(['/cambiar-clave']);
        }
      }
      return throwError(() => error);
    }),
  );
};

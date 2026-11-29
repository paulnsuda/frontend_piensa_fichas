import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../guards/auth.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const token = authService.getToken();

  const request = token
    ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
    : req;

  return next(request).pipe(
    catchError((error: unknown) => {
      // Token inválido o expirado: cerrar sesión.
      // Se excluye el login con Google, donde un 401 significa credencial rechazada.
      if (error instanceof HttpErrorResponse && error.status === 401 && !req.url.includes('/auth/google')) {
        authService.logout();
      }
      return throwError(() => error);
    })
  );
};

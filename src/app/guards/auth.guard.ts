// src/app/guards/auth.guard.ts
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { AuthService } from './auth.service';

/** Exige un JWT vigente y que /auth/me haya respondido. */
export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (!auth.isLoggedIn()) {
    return router.parseUrl('/login');
  }

  return auth.asegurarUsuario().pipe(
    map(usuario => {
      if (usuario) { return true; }
      auth.limpiarSesion();
      return router.parseUrl('/login');
    }),
  );
};

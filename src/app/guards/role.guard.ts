// src/app/guards/role.guard.ts
import { CanActivateFn, Router } from '@angular/router';
import { inject } from '@angular/core';
import { map } from 'rxjs';
import { AuthService, Rol } from './auth.service';

/** Permite el paso solo a los roles indicados (leídos del usuario de /auth/me). */
export function roleGuard(...roles: Rol[]): CanActivateFn {
  return () => {
    const auth = inject(AuthService);
    const router = inject(Router);

    if (!auth.isLoggedIn()) {
      return router.parseUrl('/login');
    }

    return auth.asegurarUsuario().pipe(
      map(usuario => {
        if (!usuario) { return router.parseUrl('/login'); }
        return roles.includes(usuario.rol) ? true : router.parseUrl('/unauthorized');
      }),
    );
  };
}

// src/app/guards/curso.guard.ts
import { inject } from '@angular/core';
import { CanActivateChildFn, CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { AuthService } from './auth.service';

/**
 * Un estudiante sin curso no puede usar la app: se le envía a /elegir-curso.
 * Se aplica como canActivateChild del layout, así corre en cada navegación protegida.
 */
export const cursoGuard: CanActivateFn & CanActivateChildFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  return auth.asegurarUsuario().pipe(
    map(usuario => {
      if (!usuario) { return router.parseUrl('/login'); }
      if (usuario.rol === 'estudiante' && !usuario.curso) {
        return router.parseUrl('/elegir-curso');
      }
      return true;
    }),
  );
};

/** /elegir-curso solo tiene sentido para estudiantes sin curso. */
export const sinCursoGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  return auth.asegurarUsuario().pipe(
    map(usuario => {
      if (!usuario) { return router.parseUrl('/login'); }
      return usuario.rol === 'estudiante' && !usuario.curso ? true : router.parseUrl('/home');
    }),
  );
};

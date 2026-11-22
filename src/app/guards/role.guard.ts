// src/app/guards/role.guard.ts
import { CanActivateFn, Router } from '@angular/router';
import { inject } from '@angular/core';
import { AuthService } from './auth.service';

export function roleGuard(expectedRole: string): CanActivateFn {
  return () => {
    const auth = inject(AuthService);
    const router = inject(Router);

    if (!auth.isLoggedIn()) {
      return router.parseUrl('/login');
    }

    const role = auth.getUserRole()?.toLowerCase();
    if (role === expectedRole.toLowerCase()) {
      return true;
    }

    return router.parseUrl('/unauthorized');
  };
}

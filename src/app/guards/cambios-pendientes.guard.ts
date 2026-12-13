import { CanDeactivateFn } from '@angular/router';

/** Componente que puede tener cambios sin guardar (decide si se puede salir). */
export interface ConCambiosPendientes {
  puedeSalir(): boolean | Promise<boolean>;
}

/** Pregunta antes de salir de una página con cambios sin guardar. */
export const cambiosPendientesGuard: CanDeactivateFn<ConCambiosPendientes> =
  componente => componente?.puedeSalir ? componente.puedeSalir() : true;

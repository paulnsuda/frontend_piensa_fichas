import { Rol } from '../guards/auth.service';

export const ROLES: Rol[] = ['admin', 'profesor', 'estudiante'];

export const ROL_LABEL: Record<Rol, string> = {
  admin: 'Admin',
  profesor: 'Profesor',
  estudiante: 'Estudiante',
};

/** Clases Tailwind del badge de cada rol. */
export const ROL_BADGE: Record<Rol, string> = {
  admin: 'bg-amber-100 text-amber-800 border-amber-200',
  profesor: 'bg-indigo-100 text-indigo-700 border-indigo-200',
  estudiante: 'bg-emerald-100 text-emerald-700 border-emerald-200',
};

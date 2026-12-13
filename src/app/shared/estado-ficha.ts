import { EstadoFicha } from '../services/fichas.service';
import { redondear } from './costeo';

/** Lo mínimo para el badge: miFicha de las prácticas o elemento de /fichas/mias. */
export interface EstadoFichaInfo {
  estado: EstadoFicha;
  atrasada: boolean;
  calificacion: number | null;
}

export interface BadgeEstado {
  texto: string;
  clases: string;
}

/** Sin empezar (gris), Borrador (azul), Entregada (verde), Atrasada (ámbar), Revisada (morado, con la nota). */
export function badgeEstadoFicha(f: EstadoFichaInfo | null | undefined): BadgeEstado {
  if (!f) {
    return { texto: 'Sin empezar', clases: 'bg-slate-100 text-slate-600 border-slate-200' };
  }
  switch (f.estado) {
    case 'borrador':
      return { texto: 'Borrador', clases: 'bg-blue-50 text-blue-700 border-blue-200' };
    case 'revisada': {
      const nota = f.calificacion !== null ? ` · ${redondear(f.calificacion, 2)}/10` : '';
      return { texto: `Revisada${nota}`, clases: 'bg-purple-50 text-purple-700 border-purple-200' };
    }
    default:
      return f.atrasada
        ? { texto: 'Atrasada', clases: 'bg-amber-50 text-amber-700 border-amber-200' }
        : { texto: 'Entregada', clases: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
  }
}

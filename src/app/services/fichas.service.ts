import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { GrupoIngrediente, UnidadMedida } from '../shared/catalogo';
import { TipoPlato } from '../shared/tipos-plato';

/*
 * Respuestas de backend src/fichas (ficha-detalle.ts y fichas.service.ts).
 * Números sin redondear: se redondea solo al mostrar.
 */

export type EstadoFicha = 'borrador' | 'entregada' | 'revisada';

/** Ficha principal del estudiante en una práctica (miFicha de GET /practicas/mi-curso). */
export interface MiFicha {
  id: number;
  estado: EstadoFicha;
  atrasada: boolean;
  calificacion: number | null;
}

export interface TecnicaCorte {
  ingrediente: string;
  tecnica: string;
}

export interface Proceso {
  ingrediente: string;
  tecnica: string;
  /** Texto libre: "10 minutos". */
  tiempo: string;
  /** Texto libre: "92 °C". */
  temperatura: string;
}

export interface TotalesFicha {
  costoReceta: number | null;
  pesoTotal: number | null;
  numPorciones: number | null;
  costoPorcion: number | null;
  pvp: number | null;
  costoKgElaboracion: number | null;
  completa: boolean;
  lineasIncompletas: number;
}

export interface PruebaDeLinea {
  /** En una ficha entregada puede ser null (la prueba se borró después). */
  id: number | null;
  presentacionCompra: string | null;
  proveedor: string | null;
  precioKg: number | null;
  createdAt: string | null;
}

export interface LineaFicha {
  id: number;
  orden: number;
  tipo: 'ingrediente' | 'subficha';
  ingrediente?: {
    id: number;
    nombre: string;
    grupo: GrupoIngrediente;
    unidad: UnidadMedida;
    activo: boolean;
  };
  subficha?: { fichaId: number; nombre: string };
  cantidadKg: number | null;
  /** true = el estudiante fijó una prueba; false = se usa la "En uso". */
  pruebaFijada: boolean;
  prueba: PruebaDeLinea | null;
  presentacion: string | null;
  unidad: string | null;
  costoKgFinal: number | null;
  factorCorreccion: number | null;
  subtotal: number | null;
  gramajeBrutoComprar: number | null;
  faltantes: string[];
}

/** Datos que edita el estudiante (principal o subficha). */
export interface DatosEditablesFicha {
  nombre: string;
  tipoPlato: TipoPlato | null;
  tamanoPorcionKg: number | null;
  multiplicadorPvp: number;
  tecnicasCorte: TecnicaCorte[];
  procesos: Proceso[];
  equiposUtensilios: string | null;
  pasos: string[];
  observaciones: string | null;
}

export interface FichaCosteada extends DatosEditablesFicha {
  id: number;
  lineas: LineaFicha[];
  totales: TotalesFicha;
}

export interface SubfichaDeFicha extends FichaCosteada {
  subfichaPlantillaId: number | null;
}

export interface PracticaDeFicha {
  id: number;
  nombre: string;
  /** ISO en UTC. */
  fechaLimite: string;
  vencida: boolean;
}

/** GET /fichas/:id, POST /fichas/practica/:id, PATCH /fichas/:id(/lineas). */
export interface FichaDetalle extends FichaCosteada {
  estado: EstadoFicha;
  atrasada: boolean;
  entregadaEn: string | null;
  calificacion: number | null;
  observacionProfesor: string | null;
  revisadaEn: string | null;
  practica: PracticaDeFicha;
  subfichas: SubfichaDeFicha[];
}

/** Elemento de GET /fichas/mias. */
export interface FichaResumen {
  id: number;
  estado: EstadoFicha;
  atrasada: boolean;
  entregadaEn: string | null;
  calificacion: number | null;
  practica: PracticaDeFicha;
  totales: Pick<TotalesFicha, 'costoReceta' | 'pvp' | 'completa'>;
}

/** PATCH /fichas/:id — todo opcional. */
export type FichaUpdatePayload = Partial<DatosEditablesFicha>;

export interface LineaPatch {
  id: number;
  /** null = borrar la cantidad. */
  cantidadKg?: number | null;
  /** null = usar la prueba "En uso" (la más reciente). */
  pruebaId?: number | null;
}

@Injectable({ providedIn: 'root' })
export class FichasService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/fichas`;

  /** Crea la ficha de la práctica o retoma la existente. */
  iniciar(practicaId: number): Observable<FichaDetalle> {
    return this.http.post<FichaDetalle>(`${this.apiUrl}/practica/${practicaId}`, {});
  }

  mias(): Observable<FichaResumen[]> {
    return this.http.get<FichaResumen[]>(`${this.apiUrl}/mias`);
  }

  obtener(id: number): Observable<FichaDetalle> {
    return this.http.get<FichaDetalle>(`${this.apiUrl}/${id}`);
  }

  /** `id` puede ser la principal o una subficha; devuelve el detalle de la principal. */
  actualizar(id: number, dto: FichaUpdatePayload): Observable<FichaDetalle> {
    return this.http.patch<FichaDetalle>(`${this.apiUrl}/${id}`, dto);
  }

  actualizarLineas(id: number, lineas: LineaPatch[]): Observable<FichaDetalle> {
    return this.http.patch<FichaDetalle>(`${this.apiUrl}/${id}/lineas`, { lineas });
  }

  /** Descarta el borrador (solo la principal; borra también sus subfichas). */
  descartar(id: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`);
  }
}

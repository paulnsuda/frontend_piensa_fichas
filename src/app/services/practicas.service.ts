import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { CursoResumen } from '../guards/auth.service';
import { IngredienteResumen } from '../shared/catalogo';
import { TipoPlato } from '../shared/tipos-plato';
import { MiFicha } from './fichas.service';

interface PracticaBase {
  id: number;
  nombre: string;
  descripcion: string | null;
  /** ISO en UTC. */
  fechaLimite: string;
  vencida: boolean;
  curso: CursoResumen | null;
  createdAt: string;
  updatedAt: string;
}

/** Elemento de GET /practicas (profesor). */
export interface PracticaResumen extends PracticaBase {
  totalIngredientes: number;
  totalSubfichas: number;
}

export interface SubfichaDePractica {
  id: number;
  nombre: string;
  tipoPlato: TipoPlato;
  ingredientes: IngredienteResumen[];
}

/** GET /practicas/:id y respuestas de POST/PATCH (profesor). */
export interface PracticaDetalle extends PracticaBase {
  ingredientes: IngredienteResumen[];
  subfichas: SubfichaDePractica[];
}

/** GET /practicas/mi-curso y /practicas/mi-curso/:id (estudiante). */
export interface PracticaEstudiante extends PracticaDetalle {
  profesor: { id: number; nombre: string } | null;
  /** Ficha principal del estudiante en esta práctica; null = aún no la empieza. */
  miFicha: MiFicha | null;
}

export interface PracticaPayload {
  cursoId: number;
  nombre: string;
  descripcion: string | null;
  /** ISO 8601 con zona (toISOString). */
  fechaLimite: string;
  ingredienteIds: number[];
  subfichaIds: number[];
}

/** El curso de una práctica no se cambia. */
export type PracticaUpdatePayload = Partial<Omit<PracticaPayload, 'cursoId'>>;

@Injectable({ providedIn: 'root' })
export class PracticasService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/practicas`;

  // --- Profesor ---
  listar(cursoId?: number | null): Observable<PracticaResumen[]> {
    let params = new HttpParams();
    if (cursoId) { params = params.set('cursoId', String(cursoId)); }
    return this.http.get<PracticaResumen[]>(this.apiUrl, { params });
  }

  obtener(id: number): Observable<PracticaDetalle> {
    return this.http.get<PracticaDetalle>(`${this.apiUrl}/${id}`);
  }

  crear(dto: PracticaPayload): Observable<PracticaDetalle> {
    return this.http.post<PracticaDetalle>(this.apiUrl, dto);
  }

  actualizar(id: number, dto: PracticaUpdatePayload): Observable<PracticaDetalle> {
    return this.http.patch<PracticaDetalle>(`${this.apiUrl}/${id}`, dto);
  }

  eliminar(id: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`);
  }

  // --- Estudiante ---
  miCurso(): Observable<PracticaEstudiante[]> {
    return this.http.get<PracticaEstudiante[]>(`${this.apiUrl}/mi-curso`);
  }

  miCursoDetalle(id: number): Observable<PracticaEstudiante> {
    return this.http.get<PracticaEstudiante>(`${this.apiUrl}/mi-curso/${id}`);
  }
}

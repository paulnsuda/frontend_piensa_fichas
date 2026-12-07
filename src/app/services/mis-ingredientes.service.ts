import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { GrupoIngrediente, UnidadMedida } from '../shared/catalogo';
import { CalculoPrueba } from '../shared/costeo';

export interface IngredientePrueba {
  id: number;
  nombre: string;
  grupo: GrupoIngrediente;
  unidad: UnidadMedida;
  activo: boolean;
}

/** Respuesta de /mis-ingredientes: datos guardados + calculados por el backend. */
export interface PruebaRendimiento extends CalculoPrueba {
  id: number;
  estudianteId: number;
  ingrediente: IngredientePrueba | null;
  presentacionCompra: string;
  proveedor: string;
  precioKg: number;
  pesoBruto: number;
  pesoNeto: number;
  pesoDesperdicio: number;
  pesoSubproducto: number;
  observaciones: string | null;
  /** Es la prueba más reciente de su ingrediente (la que usan las fichas por defecto). */
  enUso: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PruebaPayload {
  ingredienteId: number;
  presentacionCompra: string;
  proveedor: string;
  precioKg: number;
  pesoBruto: number;
  pesoNeto: number;
  pesoDesperdicio: number;
  pesoSubproducto: number;
  observaciones: string | null;
}

/** El ingrediente de una prueba no se cambia: se registra una prueba nueva. */
export type PruebaUpdatePayload = Partial<Omit<PruebaPayload, 'ingredienteId'>>;

export interface FiltrosMisIngredientes {
  buscar?: string;
  grupo?: GrupoIngrediente | null;
  soloRecientes?: boolean;
}

@Injectable({ providedIn: 'root' })
export class MisIngredientesService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/mis-ingredientes`;

  listar(filtros: FiltrosMisIngredientes = {}): Observable<PruebaRendimiento[]> {
    let params = new HttpParams();
    const buscar = filtros.buscar?.trim();
    if (buscar) { params = params.set('buscar', buscar); }
    if (filtros.grupo) { params = params.set('grupo', filtros.grupo); }
    if (filtros.soloRecientes) { params = params.set('soloRecientes', 'true'); }
    return this.http.get<PruebaRendimiento[]>(this.apiUrl, { params });
  }

  proveedores(): Observable<string[]> {
    return this.http.get<string[]>(`${this.apiUrl}/proveedores`);
  }

  obtener(id: number): Observable<PruebaRendimiento> {
    return this.http.get<PruebaRendimiento>(`${this.apiUrl}/${id}`);
  }

  crear(dto: PruebaPayload): Observable<PruebaRendimiento> {
    return this.http.post<PruebaRendimiento>(this.apiUrl, dto);
  }

  actualizar(id: number, dto: PruebaUpdatePayload): Observable<PruebaRendimiento> {
    return this.http.patch<PruebaRendimiento>(`${this.apiUrl}/${id}`, dto);
  }

  eliminar(id: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`);
  }
}

import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { GrupoIngrediente, UnidadMedida } from '../shared/catalogo';

export interface IngredienteCatalogo {
  id: number;
  nombre: string;
  grupo: GrupoIngrediente;
  unidad: UnidadMedida;
  activo: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface IngredienteCatalogoPayload {
  nombre: string;
  grupo: GrupoIngrediente;
  unidad: UnidadMedida;
}

export interface FiltrosCatalogo {
  buscar?: string;
  grupo?: GrupoIngrediente | null;
  incluirInactivos?: boolean;
}

export type ModoImportacion = 'previsualizar' | 'confirmar';

export interface ResultadoImportacion {
  modo: ModoImportacion;
  totalFilasLeidas: number;
  nuevos: { fila: number; nombre: string; grupo: GrupoIngrediente; unidad: UnidadMedida }[];
  actualizados: { fila: number; nombre: string; cambios: string[] }[];
  sinCambios: number;
  errores: { fila: number; motivo: string }[];
  avisos: string[];
}

@Injectable({ providedIn: 'root' })
export class CatalogoService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/catalogo`;

  listar(filtros: FiltrosCatalogo = {}): Observable<IngredienteCatalogo[]> {
    let params = new HttpParams();
    const buscar = filtros.buscar?.trim();
    if (buscar) { params = params.set('buscar', buscar); }
    if (filtros.grupo) { params = params.set('grupo', filtros.grupo); }
    if (filtros.incluirInactivos) { params = params.set('incluirInactivos', 'true'); }
    return this.http.get<IngredienteCatalogo[]>(this.apiUrl, { params });
  }

  crear(dto: IngredienteCatalogoPayload): Observable<IngredienteCatalogo> {
    return this.http.post<IngredienteCatalogo>(this.apiUrl, dto);
  }

  actualizar(id: number, dto: Partial<IngredienteCatalogoPayload>): Observable<IngredienteCatalogo> {
    return this.http.patch<IngredienteCatalogo>(`${this.apiUrl}/${id}`, dto);
  }

  cambiarActivo(id: number, activo: boolean): Observable<IngredienteCatalogo> {
    return this.http.patch<IngredienteCatalogo>(`${this.apiUrl}/${id}/activo`, { activo });
  }

  importar(archivo: File, modo: ModoImportacion): Observable<ResultadoImportacion> {
    const form = new FormData();
    form.append('archivo', archivo, archivo.name);
    const params = new HttpParams().set('modo', modo);
    return this.http.post<ResultadoImportacion>(`${this.apiUrl}/importar`, form, { params });
  }
}

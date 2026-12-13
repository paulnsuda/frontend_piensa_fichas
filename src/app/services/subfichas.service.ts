import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { IngredienteResumen } from '../shared/catalogo';
import { TipoPlato } from '../shared/tipos-plato';

export interface SubfichaPlantilla {
  id: number;
  nombre: string;
  tipoPlato: TipoPlato;
  ingredientes: IngredienteResumen[];
  /** Nº de prácticas que la usan: si es > 0 no se pueden cambiar sus ingredientes ni eliminarla. */
  usadaEnPracticas: number;
  createdAt: string;
  updatedAt: string;
}

export interface SubfichaPayload {
  nombre: string;
  tipoPlato: TipoPlato;
  ingredienteIds: number[];
}

@Injectable({ providedIn: 'root' })
export class SubfichasService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/subfichas`;

  listar(buscar?: string): Observable<SubfichaPlantilla[]> {
    let params = new HttpParams();
    const b = buscar?.trim();
    if (b) { params = params.set('buscar', b); }
    return this.http.get<SubfichaPlantilla[]>(this.apiUrl, { params });
  }

  obtener(id: number): Observable<SubfichaPlantilla> {
    return this.http.get<SubfichaPlantilla>(`${this.apiUrl}/${id}`);
  }

  crear(dto: SubfichaPayload): Observable<SubfichaPlantilla> {
    return this.http.post<SubfichaPlantilla>(this.apiUrl, dto);
  }

  actualizar(id: number, dto: Partial<SubfichaPayload>): Observable<SubfichaPlantilla> {
    return this.http.patch<SubfichaPlantilla>(`${this.apiUrl}/${id}`, dto);
  }

  /** 409 si la usa alguna práctica. */
  eliminar(id: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`);
  }

  /** Sin nombre, el backend genera "<nombre> (copia)". Solo copia los ingredientes activos. */
  duplicar(id: number, nombre?: string): Observable<SubfichaPlantilla> {
    return this.http.post<SubfichaPlantilla>(`${this.apiUrl}/${id}/duplicar`, nombre ? { nombre } : {});
  }
}

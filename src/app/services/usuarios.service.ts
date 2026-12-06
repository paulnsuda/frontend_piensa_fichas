import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { CursoResumen, Rol } from '../guards/auth.service';

export interface Usuario {
  id: number;
  email: string;
  nombre: string;
  fotoUrl: string | null;
  rol: Rol;
  createdAt: string;
  cursoId?: number | null;
  curso?: CursoResumen | null;
}

@Injectable({ providedIn: 'root' })
export class UsuariosService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/usuarios`;

  /** GET /usuarios?rol=&q= (solo admin). */
  listar(filtro: { rol?: Rol | ''; q?: string } = {}): Observable<Usuario[]> {
    let params = new HttpParams();
    if (filtro.rol) { params = params.set('rol', filtro.rol); }
    if (filtro.q?.trim()) { params = params.set('q', filtro.q.trim()); }
    return this.http.get<Usuario[]>(this.apiUrl, { params });
  }

  /** PATCH /usuarios/:id/rol (solo admin). */
  cambiarRol(id: number, rol: Rol): Observable<Usuario> {
    return this.http.patch<Usuario>(`${this.apiUrl}/${id}/rol`, { rol });
  }

  /** PATCH /usuarios/:id/curso (solo admin). null quita el curso. */
  cambiarCurso(id: number, cursoId: number | null): Observable<Usuario> {
    return this.http.patch<Usuario>(`${this.apiUrl}/${id}/curso`, { cursoId });
  }
}

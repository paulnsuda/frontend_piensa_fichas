import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { CursoResumen } from '../guards/auth.service';

export interface Curso extends CursoResumen {
  activo: boolean;
  profesor: { id: number; nombre: string; email: string } | null;
  totalEstudiantes: number;
}

export interface CursoDisponible extends CursoResumen {
  profesor: { nombre: string | null };
}

export interface CursoPayload {
  nombre: string;
  paralelo: string;
  periodo: string;
  profesorId: number;
  activo: boolean;
}

export interface EliminarCursoResponse {
  eliminado: boolean;
  desactivado: boolean;
  mensaje: string;
}

export interface EstudianteCurso {
  id: number;
  nombre: string;
  email: string;
  fotoUrl: string | null;
}

@Injectable({ providedIn: 'root' })
export class CursosService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/cursos`;

  // --- Admin ---
  listar(): Observable<Curso[]> {
    return this.http.get<Curso[]>(this.apiUrl);
  }

  crear(dto: CursoPayload): Observable<Curso> {
    return this.http.post<Curso>(this.apiUrl, dto);
  }

  actualizar(id: number, dto: Partial<CursoPayload>): Observable<Curso> {
    return this.http.patch<Curso>(`${this.apiUrl}/${id}`, dto);
  }

  /** Si el curso tiene estudiantes, el backend lo desactiva en lugar de borrarlo. */
  eliminar(id: number): Observable<EliminarCursoResponse> {
    return this.http.delete<EliminarCursoResponse>(`${this.apiUrl}/${id}`);
  }

  // --- Estudiante ---
  disponibles(): Observable<CursoDisponible[]> {
    return this.http.get<CursoDisponible[]>(`${this.apiUrl}/disponibles`);
  }

  inscribirme(id: number): Observable<CursoResumen> {
    return this.http.post<CursoResumen>(`${this.apiUrl}/${id}/inscribirme`, {});
  }

  // --- Profesor (y admin) ---
  mios(): Observable<Curso[]> {
    return this.http.get<Curso[]>(`${this.apiUrl}/mios`);
  }

  estudiantes(id: number): Observable<EstudianteCurso[]> {
    return this.http.get<EstudianteCurso[]>(`${this.apiUrl}/${id}/estudiantes`);
  }
}

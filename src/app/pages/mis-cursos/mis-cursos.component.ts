import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { CursosService, Curso, EstudianteCurso } from '../../services/cursos.service';

/** /mis-cursos (tarjetas) y /mis-cursos/:id (estudiantes del curso). */
@Component({
  selector: 'app-mis-cursos',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './mis-cursos.component.html',
})
export class MisCursosComponent implements OnInit {
  private cursosService = inject(CursosService);
  private route = inject(ActivatedRoute);
  private destroyRef = inject(DestroyRef);

  cursos: Curso[] = [];
  cargandoCursos = true;
  errorCursos = '';

  cursoId: number | null = null;
  estudiantes: EstudianteCurso[] = [];
  cargandoEstudiantes = false;
  errorEstudiantes = '';

  get cursoActual(): Curso | null {
    return this.cursos.find(c => c.id === this.cursoId) ?? null;
  }

  ngOnInit(): void {
    this.cursosService.mios().subscribe({
      next: lista => { this.cursos = lista; this.cargandoCursos = false; },
      error: () => { this.cargandoCursos = false; this.errorCursos = 'No se pudieron cargar tus cursos.'; },
    });

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const id = params.get('id');
      this.cursoId = id ? Number(id) : null;
      this.estudiantes = [];
      this.errorEstudiantes = '';
      if (this.cursoId) { this.cargarEstudiantes(this.cursoId); }
    });
  }

  private cargarEstudiantes(id: number): void {
    this.cargandoEstudiantes = true;
    this.cursosService.estudiantes(id).subscribe({
      next: lista => {
        if (id !== this.cursoId) { return; }
        this.estudiantes = lista;
        this.cargandoEstudiantes = false;
      },
      error: (err) => {
        if (id !== this.cursoId) { return; }
        this.cargandoEstudiantes = false;
        this.errorEstudiantes = err?.status === 403
          ? 'No tienes acceso a este curso.'
          : err?.status === 404 ? 'El curso no existe.' : 'No se pudo cargar la lista de estudiantes.';
      },
    });
  }

  iniciales(nombre: string): string {
    return (nombre || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase();
  }
}

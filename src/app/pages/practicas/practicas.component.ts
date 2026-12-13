import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';

import { PracticaResumen, PracticasService } from '../../services/practicas.service';
import { Curso, CursosService } from '../../services/cursos.service';
import { ConfirmDialogComponent } from '../../shared/confirm-dialog/confirm-dialog.component';
import { ToastService } from '../../shared/toast/toast.service';
import { formatearFechaLimite, tiempoRestante } from '../../shared/fecha';

/** /practicas — prácticas de los cursos del profesor. */
@Component({
  selector: 'app-practicas',
  standalone: true,
  imports: [CommonModule, RouterModule, ConfirmDialogComponent],
  templateUrl: './practicas.component.html',
})
export class PracticasComponent implements OnInit {
  private service = inject(PracticasService);
  private cursosService = inject(CursosService);
  private toast = inject(ToastService);

  readonly formatearFecha = formatearFechaLimite;
  readonly tiempoRestante = tiempoRestante;

  readonly cursos = signal<Curso[]>([]);
  readonly cursoFiltro = signal<number | null>(null);
  readonly practicas = signal<PracticaResumen[]>([]);
  readonly cargando = signal(false);
  readonly errorCarga = signal('');

  readonly aEliminar = signal<PracticaResumen | null>(null);
  readonly eliminando = signal(false);

  ngOnInit(): void {
    this.cursosService.mios().subscribe({
      next: lista => this.cursos.set(lista),
      error: () => this.toast.error('No se pudieron cargar tus cursos.'),
    });
    this.cargar();
  }

  cargar(): void {
    this.cargando.set(true);
    this.errorCarga.set('');
    this.service.listar(this.cursoFiltro()).subscribe({
      next: lista => { this.practicas.set(lista); this.cargando.set(false); },
      error: () => {
        this.practicas.set([]);
        this.cargando.set(false);
        this.errorCarga.set('No se pudieron cargar las prácticas.');
      },
    });
  }

  onCurso(valor: string): void {
    this.cursoFiltro.set(valor ? Number(valor) : null);
    this.cargar();
  }

  vencida(p: PracticaResumen): boolean {
    return new Date(p.fechaLimite).getTime() <= Date.now();
  }

  pedirEliminar(p: PracticaResumen): void {
    this.aEliminar.set(p);
  }

  cancelarEliminar(): void {
    if (!this.eliminando()) { this.aEliminar.set(null); }
  }

  confirmarEliminar(): void {
    const p = this.aEliminar();
    if (!p || this.eliminando()) { return; }
    this.eliminando.set(true);
    this.service.eliminar(p.id).subscribe({
      next: () => {
        this.eliminando.set(false);
        this.aEliminar.set(null);
        this.toast.ok(`Práctica "${p.nombre}" eliminada.`);
        this.cargar();
      },
      error: err => {
        this.eliminando.set(false);
        this.aEliminar.set(null);
        this.toast.errorHttp(err, 'No se pudo eliminar la práctica.');
      },
    });
  }
}

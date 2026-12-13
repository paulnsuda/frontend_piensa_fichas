import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';

import { PracticaEstudiante, PracticasService } from '../../services/practicas.service';
import { URGENCIA_CLASES, formatearFechaLimite, tiempoRestante, urgencia } from '../../shared/fecha';
import { badgeEstadoFicha } from '../../shared/estado-ficha';

/** /mis-practicas — prácticas del curso del estudiante. */
@Component({
  selector: 'app-mis-practicas',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './mis-practicas.component.html',
})
export class MisPracticasComponent implements OnInit {
  private service = inject(PracticasService);

  readonly formatearFecha = formatearFechaLimite;
  readonly tiempoRestante = tiempoRestante;
  readonly badge = badgeEstadoFicha;

  readonly practicas = signal<PracticaEstudiante[]>([]);
  readonly cargando = signal(true);
  readonly errorCarga = signal('');

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.cargando.set(true);
    this.errorCarga.set('');
    this.service.miCurso().subscribe({
      next: lista => {
        this.practicas.set(
          [...lista].sort((a, b) => new Date(a.fechaLimite).getTime() - new Date(b.fechaLimite).getTime()),
        );
        this.cargando.set(false);
      },
      error: () => {
        this.cargando.set(false);
        this.errorCarga.set('No se pudieron cargar las prácticas.');
      },
    });
  }

  claseUrgencia(iso: string): string {
    return URGENCIA_CLASES[urgencia(iso)];
  }
}

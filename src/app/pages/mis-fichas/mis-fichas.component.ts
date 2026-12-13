import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';

import { FichaResumen, FichasService } from '../../services/fichas.service';
import { URGENCIA_CLASES, formatearFechaLimite, tiempoRestante, urgencia } from '../../shared/fecha';
import { badgeEstadoFicha } from '../../shared/estado-ficha';
import { redondear } from '../../shared/costeo';

/** /mis-fichas — fichas principales del estudiante. */
@Component({
  selector: 'app-mis-fichas',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './mis-fichas.component.html',
})
export class MisFichasComponent implements OnInit {
  private service = inject(FichasService);

  readonly formatearFecha = formatearFechaLimite;
  readonly tiempoRestante = tiempoRestante;
  readonly badge = badgeEstadoFicha;

  readonly fichas = signal<FichaResumen[]>([]);
  readonly cargando = signal(true);
  readonly errorCarga = signal('');

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.cargando.set(true);
    this.errorCarga.set('');
    this.service.mias().subscribe({
      next: lista => {
        this.fichas.set(lista);
        this.cargando.set(false);
      },
      error: () => {
        this.cargando.set(false);
        this.errorCarga.set('No se pudieron cargar tus fichas.');
      },
    });
  }

  claseUrgencia(f: FichaResumen): string {
    // Solo importa la fecha mientras la ficha sigue en borrador
    return f.estado === 'borrador'
      ? URGENCIA_CLASES[urgencia(f.practica.fechaLimite)]
      : 'bg-slate-50 text-slate-500 border-slate-200';
  }

  dinero(v: number | null): string {
    return v === null ? '—' : `$${redondear(v, 2).toFixed(2)}`;
  }
}

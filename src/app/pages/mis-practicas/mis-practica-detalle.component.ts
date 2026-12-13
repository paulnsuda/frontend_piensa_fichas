import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { catchError, forkJoin, of } from 'rxjs';

import { PracticaEstudiante, PracticasService } from '../../services/practicas.service';
import { MisIngredientesService } from '../../services/mis-ingredientes.service';
import { IngredienteResumen, agruparPorGrupo } from '../../shared/catalogo';
import { TIPO_PLATO_LABEL } from '../../shared/tipos-plato';
import { URGENCIA_CLASES, formatearFechaLimite, tiempoRestante, urgencia } from '../../shared/fecha';
import { ToastService } from '../../shared/toast/toast.service';
import { FichasService } from '../../services/fichas.service';
import { badgeEstadoFicha } from '../../shared/estado-ficha';

/** /mis-practicas/:id — detalle de una práctica para el estudiante. */
@Component({
  selector: 'app-mis-practica-detalle',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './mis-practica-detalle.component.html',
})
export class MisPracticaDetalleComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private service = inject(PracticasService);
  private misIngredientes = inject(MisIngredientesService);
  private toast = inject(ToastService);
  private fichas = inject(FichasService);

  readonly tipoLabel = TIPO_PLATO_LABEL;
  readonly formatearFecha = formatearFechaLimite;
  readonly tiempoRestante = tiempoRestante;
  readonly badge = badgeEstadoFicha;

  readonly practica = signal<PracticaEstudiante | null>(null);
  readonly cargando = signal(true);
  readonly iniciando = signal(false);
  /** Ingredientes con una prueba de rendimiento "En uso". null = no se pudo consultar. */
  readonly conPrueba = signal<Set<number> | null>(null);

  readonly gruposIngredientes = computed(() => agruparPorGrupo(this.practica()?.ingredientes ?? []));

  /** Ingredientes distintos (práctica + subfichas) sin prueba de rendimiento. */
  readonly faltantes = computed(() => {
    const p = this.practica();
    const ok = this.conPrueba();
    if (!p || !ok) { return 0; }
    const ids = new Set<number>([
      ...p.ingredientes.map(i => i.id),
      ...p.subfichas.flatMap(s => s.ingredientes.map(i => i.id)),
    ]);
    return [...ids].filter(id => !ok.has(id)).length;
  });

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
      this.router.navigate(['/mis-practicas']);
      return;
    }

    forkJoin({
      practica: this.service.miCursoDetalle(id),
      pruebas: this.misIngredientes.listar({ soloRecientes: true }).pipe(catchError(() => of(null))),
    }).subscribe({
      next: ({ practica, pruebas }) => {
        this.practica.set(practica);
        if (pruebas) {
          this.conPrueba.set(new Set(
            pruebas.filter(p => p.enUso && p.ingrediente).map(p => p.ingrediente!.id),
          ));
        } else {
          this.toast.error('No se pudieron consultar tus pruebas de rendimiento.');
        }
        this.cargando.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.cargando.set(false);
        this.toast.errorHttp(err, err.status === 404 ? 'Práctica no encontrada.' : 'No se pudo cargar la práctica.');
        this.router.navigate(['/mis-practicas']);
      },
    });
  }

  /** Crea (o retoma) la ficha de la práctica y abre el editor. */
  llenarFicha(practicaId: number): void {
    if (this.iniciando()) { return; }
    this.iniciando.set(true);
    this.fichas.iniciar(practicaId).subscribe({
      next: ficha => {
        this.iniciando.set(false);
        this.router.navigate(['/mis-fichas', ficha.id]);
      },
      error: (err: HttpErrorResponse) => {
        this.iniciando.set(false);
        this.toast.errorHttp(err, 'No se pudo crear la ficha.');
      },
    });
  }

  tienePrueba(i: IngredienteResumen): boolean {
    return this.conPrueba()?.has(i.id) ?? false;
  }

  claseUrgencia(iso: string): string {
    return URGENCIA_CLASES[urgencia(iso)];
  }
}

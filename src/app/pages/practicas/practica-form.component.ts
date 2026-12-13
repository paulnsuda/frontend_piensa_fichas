import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { forkJoin, of } from 'rxjs';

import {
  PracticaDetalle,
  PracticaPayload,
  PracticaUpdatePayload,
  PracticasService,
} from '../../services/practicas.service';
import { CursosService } from '../../services/cursos.service';
import { SubfichasService } from '../../services/subfichas.service';
import { CursoResumen } from '../../guards/auth.service';
import { GRUPO_LABEL, IngredienteResumen } from '../../shared/catalogo';
import { TIPO_PLATO_LABEL, TipoPlato } from '../../shared/tipos-plato';
import { aInputLocal, desdeInputLocal, formatearFechaLimite, tiempoRestante } from '../../shared/fecha';
import { SelectorIngredientesComponent } from '../../shared/selector-ingredientes/selector-ingredientes.component';
import { ToastService } from '../../shared/toast/toast.service';

interface OpcionSubficha {
  id: number;
  nombre: string;
  tipoPlato: TipoPlato;
  ingredientes: IngredienteResumen[];
}

/** /practicas/nueva y /practicas/:id/editar. */
@Component({
  selector: 'app-practica-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule, SelectorIngredientesComponent],
  templateUrl: './practica-form.component.html',
})
export class PracticaFormComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private fb = inject(FormBuilder);
  private service = inject(PracticasService);
  private cursosService = inject(CursosService);
  private subfichasService = inject(SubfichasService);
  private toast = inject(ToastService);

  readonly tipoLabel = TIPO_PLATO_LABEL;
  readonly grupoLabel = GRUPO_LABEL;

  readonly practicaId = signal<number | null>(null);
  readonly editando = computed(() => this.practicaId() !== null);

  readonly cargando = signal(true);
  readonly guardando = signal(false);
  readonly intentoGuardar = signal(false);
  readonly erroresServidor = signal<string[]>([]);

  readonly cursos = signal<CursoResumen[]>([]);
  readonly ingredientesSel = signal<IngredienteResumen[]>([]);
  readonly subfichas = signal<OpcionSubficha[]>([]);
  readonly subfichasSel = signal<Set<number>>(new Set());
  readonly expandidas = signal<Set<number>>(new Set());
  readonly recargandoSubfichas = signal(false);

  /** Valor del datetime-local al abrir la práctica: si no cambia, no se exige que sea futura. */
  private fechaOriginal = '';

  readonly form = this.fb.nonNullable.group({
    cursoId: this.fb.control<number | null>(null, Validators.required),
    nombre: ['', [Validators.required, Validators.maxLength(150)]],
    descripcion: ['', Validators.maxLength(2000)],
    fechaLimite: ['', [Validators.required, (c: AbstractControl) => this.validarFechaFutura(c)]],
  });

  readonly vacia = computed(() => this.ingredientesSel().length === 0 && this.subfichasSel().size === 0);

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    const practicaId = id ? Number(id) : null;
    if (id && !Number.isInteger(practicaId)) {
      this.router.navigate(['/practicas']);
      return;
    }
    this.practicaId.set(practicaId);

    forkJoin({
      cursos: this.cursosService.mios(),
      subfichas: this.subfichasService.listar(),
      practica: practicaId ? this.service.obtener(practicaId) : of(null),
    }).subscribe({
      next: ({ cursos, subfichas, practica }) => {
        this.subfichas.set(subfichas);
        if (practica) {
          this.cargarPractica(practica);
        } else {
          const activos = cursos.filter(c => c.activo);
          this.cursos.set(activos);
          if (activos.length === 1) { this.form.controls.cursoId.setValue(activos[0].id); }
        }
        this.cargando.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.cargando.set(false);
        this.toast.errorHttp(err, err.status === 404 ? 'Práctica no encontrada.' : 'No se pudo cargar la práctica.');
        this.router.navigate(['/practicas']);
      },
    });
  }

  private cargarPractica(p: PracticaDetalle): void {
    this.cursos.set(p.curso ? [p.curso] : []);
    this.fechaOriginal = aInputLocal(p.fechaLimite);
    this.form.reset({
      cursoId: p.curso?.id ?? null,
      nombre: p.nombre,
      descripcion: p.descripcion ?? '',
      fechaLimite: this.fechaOriginal,
    });
    this.form.controls.cursoId.disable();
    this.ingredientesSel.set([...p.ingredientes]);
    this.subfichasSel.set(new Set(p.subfichas.map(s => s.id)));
    this.unirSubfichasAsignadas(p);
  }

  /** Conserva en la lista las subfichas ya asignadas aunque no estén entre las propias. */
  private unirSubfichasAsignadas(p: PracticaDetalle): void {
    const propias = new Set(this.subfichas().map(s => s.id));
    const extra = p.subfichas.filter(s => !propias.has(s.id));
    if (extra.length) { this.subfichas.update(l => [...l, ...extra]); }
  }

  recargarSubfichas(): void {
    this.recargandoSubfichas.set(true);
    this.subfichasService.listar().subscribe({
      next: lista => {
        const ids = new Set(lista.map(s => s.id));
        // Mantiene las seleccionadas que no vengan en la lista (asignadas de antes).
        const conservar = this.subfichas().filter(s => !ids.has(s.id) && this.subfichasSel().has(s.id));
        this.subfichas.set([...lista, ...conservar]);
        this.recargandoSubfichas.set(false);
      },
      error: err => {
        this.recargandoSubfichas.set(false);
        this.toast.errorHttp(err, 'No se pudieron cargar tus subfichas.');
      },
    });
  }

  toggleSubficha(id: number): void {
    this.subfichasSel.update(s => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  }

  toggleExpandida(id: number): void {
    this.expandidas.update(s => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  }

  // --- Fecha ---

  private validarFechaFutura(c: AbstractControl): ValidationErrors | null {
    const v = c.value as string;
    if (!v) { return null; }
    if (this.fechaOriginal && v === this.fechaOriginal) { return null; }
    const t = new Date(v).getTime();
    if (Number.isNaN(t)) { return { fechaInvalida: true }; }
    return t > Date.now() ? null : { fechaPasada: true };
  }

  fechaTexto(): string {
    const v = this.form.controls.fechaLimite.value;
    return v ? formatearFechaLimite(new Date(v)) : '';
  }

  fechaRestante(): string {
    const v = this.form.controls.fechaLimite.value;
    return v ? tiempoRestante(new Date(v)) : '';
  }

  // --- Guardar ---

  guardar(): void {
    this.intentoGuardar.set(true);
    const nombre = this.form.controls.nombre.value.trim();
    if (!nombre) { this.form.controls.nombre.setValue(''); }
    this.form.controls.fechaLimite.updateValueAndValidity();
    if (this.form.invalid || this.vacia()) {
      this.form.markAllAsTouched();
      return;
    }

    const v = this.form.getRawValue();
    const descripcion = v.descripcion.trim() || null;
    const ingredienteIds = this.ingredientesSel().map(i => i.id);
    const subfichaIds = [...this.subfichasSel()];
    const id = this.practicaId();

    this.guardando.set(true);
    this.erroresServidor.set([]);

    let peticion;
    if (id !== null) {
      const dto: PracticaUpdatePayload = { nombre, descripcion, ingredienteIds, subfichaIds };
      if (v.fechaLimite !== this.fechaOriginal) { dto.fechaLimite = desdeInputLocal(v.fechaLimite); }
      peticion = this.service.actualizar(id, dto);
    } else {
      const dto: PracticaPayload = {
        cursoId: Number(v.cursoId),
        nombre,
        descripcion,
        fechaLimite: desdeInputLocal(v.fechaLimite),
        ingredienteIds,
        subfichaIds,
      };
      peticion = this.service.crear(dto);
    }

    peticion.subscribe({
      next: p => {
        this.guardando.set(false);
        this.toast.ok(id !== null ? `Práctica "${p.nombre}" actualizada.` : `Práctica "${p.nombre}" creada.`);
        this.router.navigate(['/practicas']);
      },
      error: (err: HttpErrorResponse) => {
        this.guardando.set(false);
        if (err.status === 400) {
          const msg = err.error?.message;
          const lista = Array.isArray(msg) ? msg : [msg || 'Revisa los datos de la práctica.'];
          this.erroresServidor.set(lista.map(String));
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
        this.toast.errorHttp(err, 'No se pudo guardar la práctica.');
      },
    });
  }
}

import { Component, DestroyRef, HostListener, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject, debounceTime, distinctUntilChanged, map, switchMap, of, catchError } from 'rxjs';

import {
  MisIngredientesService,
  PruebaPayload,
  PruebaRendimiento,
  IngredientePrueba,
} from '../../services/mis-ingredientes.service';
import { CatalogoService, IngredienteCatalogo } from '../../services/catalogo.service';
import { GRUPOS_INGREDIENTE, GRUPO_LABEL, GrupoIngrediente, UnidadMedida } from '../../shared/catalogo';
import { TOLERANCIA_PESOS_KG, calcularPrueba, redondear, validarPesos } from '../../shared/costeo';
import { ConfirmDialogComponent } from '../../shared/confirm-dialog/confirm-dialog.component';
import { ToastService } from '../../shared/toast/toast.service';
import { DecimalInputDirective } from '../../shared/decimal-input.directive';

const MAX_NUMERIC = 99_999_999; // numeric(12,4) del backend
const MAX_SUGERENCIAS = 30;

/** Igual que IsNumber({ maxDecimalPlaces: 4 }) del backend. */
function maxCuatroDecimales(control: AbstractControl): ValidationErrors | null {
  const v = control.value;
  if (v === null || v === undefined || v === '') { return null; }
  const escalado = Number(v) * 1e4;
  return Math.abs(escalado - Math.round(escalado)) > 1e-6 ? { decimales: true } : null;
}

interface GrupoPruebas {
  ingrediente: IngredientePrueba | null;
  pruebas: PruebaRendimiento[];
}

@Component({
  selector: 'app-mis-ingredientes',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, ConfirmDialogComponent, DecimalInputDirective],
  templateUrl: './mis-ingredientes.component.html',
})
export class MisIngredientesComponent implements OnInit {
  private service = inject(MisIngredientesService);
  private catalogo = inject(CatalogoService);
  private toast = inject(ToastService);
  private fb = inject(FormBuilder);
  private destroyRef = inject(DestroyRef);

  readonly grupos = GRUPOS_INGREDIENTE;
  readonly grupoLabel = GRUPO_LABEL;
  readonly tolerancia = TOLERANCIA_PESOS_KG;
  readonly msgDecimal = 'Número no válido (usa coma o punto, hasta 4 decimales)';

  // --- Listado y filtros ---
  readonly pruebas = signal<PruebaRendimiento[]>([]);
  readonly cargando = signal(false);
  readonly errorCarga = signal('');
  readonly buscar = signal('');
  readonly grupoFiltro = signal<GrupoIngrediente | null>(null);
  readonly soloRecientes = signal(false);
  private buscar$ = new Subject<string>();

  readonly hayFiltros = computed(() => !!this.buscar().trim() || !!this.grupoFiltro() || this.soloRecientes());

  /** Agrupa por ingrediente respetando el orden del backend (nombre; pruebas de la más reciente a la más antigua). */
  readonly agrupadas = computed<GrupoPruebas[]>(() => {
    const mapa = new Map<number, GrupoPruebas>();
    for (const p of this.pruebas()) {
      const clave = p.ingrediente?.id ?? 0;
      let g = mapa.get(clave);
      if (!g) { g = { ingrediente: p.ingrediente, pruebas: [] }; mapa.set(clave, g); }
      g.pruebas.push(p);
    }
    return [...mapa.values()];
  });

  // --- Modal registrar / editar ---
  readonly modalAbierto = signal(false);
  readonly editando = signal<PruebaRendimiento | null>(null);
  readonly guardando = signal(false);
  readonly erroresServidor = signal<string[]>([]);
  readonly proveedores = signal<string[]>([]);

  readonly form = this.fb.group({
    ingredienteId: this.fb.control<number | null>(null, Validators.required),
    presentacionCompra: this.fb.nonNullable.control('', [Validators.required, Validators.maxLength(100)]),
    proveedor: this.fb.nonNullable.control('', [Validators.required, Validators.maxLength(100)]),
    precioKg: this.fb.control<number | null>(null, [Validators.required, Validators.min(0), Validators.max(MAX_NUMERIC), maxCuatroDecimales]),
    pesoBruto: this.fb.control<number | null>(1, [Validators.required, Validators.min(0.0001), Validators.max(MAX_NUMERIC), maxCuatroDecimales]),
    pesoNeto: this.fb.control<number | null>(null, [Validators.required, Validators.min(0.0001), Validators.max(MAX_NUMERIC), maxCuatroDecimales]),
    pesoDesperdicio: this.fb.control<number | null>(0, [Validators.required, Validators.min(0), Validators.max(MAX_NUMERIC), maxCuatroDecimales]),
    pesoSubproducto: this.fb.control<number | null>(0, [Validators.required, Validators.min(0), Validators.max(MAX_NUMERIC), maxCuatroDecimales]),
    observaciones: this.fb.nonNullable.control('', Validators.maxLength(500)),
  });

  /** Valores del formulario como signal (para la vista previa en vivo). */
  private readonly valores = toSignal(
    this.form.valueChanges.pipe(map(() => this.form.getRawValue())),
    { initialValue: this.form.getRawValue() },
  );
  private readonly estadoForm = toSignal(
    this.form.statusChanges.pipe(map(() => this.form.status)),
    { initialValue: this.form.status },
  );

  readonly pesos = computed(() => {
    const v = this.valores();
    return {
      precioKg: this.num(v.precioKg),
      pesoBruto: this.num(v.pesoBruto),
      pesoNeto: this.num(v.pesoNeto),
      pesoDesperdicio: this.num(v.pesoDesperdicio),
      pesoSubproducto: this.num(v.pesoSubproducto),
    };
  });

  readonly vistaPrevia = computed(() => calcularPrueba(this.pesos()));
  readonly sumaPesos = computed(() => {
    const p = this.pesos();
    return p.pesoNeto + p.pesoDesperdicio + p.pesoSubproducto;
  });
  readonly erroresPesos = computed(() => validarPesos(this.pesos()));
  readonly cuadra = computed(() => Math.abs(this.sumaPesos() - this.pesos().pesoBruto) <= TOLERANCIA_PESOS_KG);
  readonly puedeGuardar = computed(() =>
    this.estadoForm() === 'VALID' && this.erroresPesos().length === 0 && !this.guardando(),
  );
  /** Subproducto que completaría la suma; null si daría negativo. */
  readonly subproductoSugerido = computed(() => {
    const p = this.pesos();
    const s: number | null = redondear(p.pesoBruto - p.pesoNeto - p.pesoDesperdicio, 4);
    return s !== null && s >= 0 ? s : null;
  });

  // --- Autocompletado de ingrediente ---
  readonly ingredienteSel = signal<IngredientePrueba | IngredienteCatalogo | null>(null);
  readonly textoIngrediente = signal('');
  readonly sugerencias = signal<IngredienteCatalogo[]>([]);
  readonly buscandoIngrediente = signal(false);
  readonly listaAbierta = signal(false);
  readonly indiceActivo = signal(-1);
  private ingrediente$ = new Subject<string>();

  readonly unidad = computed<UnidadMedida>(() => this.ingredienteSel()?.unidad ?? 'kg');

  // --- Detalle y eliminar ---
  readonly detalle = signal<PruebaRendimiento | null>(null);
  readonly aEliminar = signal<PruebaRendimiento | null>(null);
  readonly eliminando = signal(false);

  ngOnInit(): void {
    this.buscar$
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.cargar());

    this.ingrediente$
      .pipe(
        debounceTime(300),
        distinctUntilChanged(),
        switchMap(texto => {
          this.buscandoIngrediente.set(true);
          return this.catalogo.listar({ buscar: texto }).pipe(catchError(() => of<IngredienteCatalogo[]>([])));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(lista => {
        this.buscandoIngrediente.set(false);
        this.sugerencias.set(lista.slice(0, MAX_SUGERENCIAS));
        this.indiceActivo.set(lista.length ? 0 : -1);
      });

    this.cargar();
  }

  // ---------------------------------------------------------------
  // Listado
  // ---------------------------------------------------------------

  cargar(): void {
    this.cargando.set(true);
    this.errorCarga.set('');
    this.service.listar({
      buscar: this.buscar(),
      grupo: this.grupoFiltro(),
      soloRecientes: this.soloRecientes(),
    }).subscribe({
      next: lista => { this.pruebas.set(lista); this.cargando.set(false); },
      error: () => {
        this.pruebas.set([]);
        this.cargando.set(false);
        this.errorCarga.set('No se pudieron cargar tus ingredientes.');
      },
    });
  }

  onBuscar(valor: string): void {
    this.buscar.set(valor);
    this.buscar$.next(valor.trim());
  }

  onGrupo(valor: string): void {
    this.grupoFiltro.set((valor || null) as GrupoIngrediente | null);
    this.cargar();
  }

  toggleRecientes(): void {
    this.soloRecientes.update(v => !v);
    this.cargar();
  }

  limpiarFiltros(): void {
    this.buscar.set('');
    this.buscar$.next('');
    this.grupoFiltro.set(null);
    this.soloRecientes.set(false);
    this.cargar();
  }

  // ---------------------------------------------------------------
  // Registrar / editar
  // ---------------------------------------------------------------

  registrar(): void {
    this.editando.set(null);
    this.ingredienteSel.set(null);
    this.form.reset({
      ingredienteId: null,
      presentacionCompra: '',
      proveedor: '',
      precioKg: null,
      pesoBruto: 1,
      pesoNeto: null,
      pesoDesperdicio: 0,
      pesoSubproducto: 0,
      observaciones: '',
    });
    this.abrirModal();
  }

  /** Atajo desde un grupo: nueva prueba del mismo ingrediente (p. ej. cambió el precio). */
  registrarPara(ing: IngredientePrueba): void {
    this.registrar();
    this.seleccionarIngrediente(ing);
  }

  editar(p: PruebaRendimiento): void {
    this.detalle.set(null);
    this.editando.set(p);
    this.ingredienteSel.set(p.ingrediente);
    this.form.reset({
      ingredienteId: p.ingrediente?.id ?? null,
      presentacionCompra: p.presentacionCompra,
      proveedor: p.proveedor,
      precioKg: p.precioKg,
      pesoBruto: p.pesoBruto,
      pesoNeto: p.pesoNeto,
      pesoDesperdicio: p.pesoDesperdicio,
      pesoSubproducto: p.pesoSubproducto,
      observaciones: p.observaciones ?? '',
    });
    this.abrirModal();
  }

  private abrirModal(): void {
    this.erroresServidor.set([]);
    this.textoIngrediente.set('');
    this.sugerencias.set([]);
    this.listaAbierta.set(false);
    this.modalAbierto.set(true);
    this.service.proveedores().subscribe({
      next: lista => this.proveedores.set(lista),
      error: () => this.proveedores.set([]),
    });
  }

  cerrarModal(): void {
    if (this.guardando()) { return; }
    this.modalAbierto.set(false);
  }

  completarSubproducto(): void {
    const s = this.subproductoSugerido();
    if (s === null) { return; }
    this.form.controls.pesoSubproducto.setValue(s);
    this.form.controls.pesoSubproducto.markAsTouched();
  }

  guardar(): void {
    if (this.form.invalid || this.erroresPesos().length > 0) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    const datos = {
      presentacionCompra: v.presentacionCompra.trim(),
      proveedor: v.proveedor.trim(),
      precioKg: Number(v.precioKg),
      pesoBruto: Number(v.pesoBruto),
      pesoNeto: Number(v.pesoNeto),
      pesoDesperdicio: Number(v.pesoDesperdicio ?? 0),
      pesoSubproducto: Number(v.pesoSubproducto ?? 0),
      observaciones: v.observaciones.trim() || null,
    };
    const editando = this.editando();

    this.guardando.set(true);
    this.erroresServidor.set([]);
    const peticion = editando
      ? this.service.actualizar(editando.id, datos)
      : this.service.crear({ ...datos, ingredienteId: Number(v.ingredienteId) } as PruebaPayload);

    peticion.subscribe({
      next: p => {
        this.guardando.set(false);
        this.modalAbierto.set(false);
        const nombre = p.ingrediente?.nombre ?? 'ingrediente';
        this.toast.ok(editando ? `Prueba de "${nombre}" actualizada.` : `Prueba de "${nombre}" registrada.`);
        this.cargar();
      },
      error: (err: HttpErrorResponse) => {
        this.guardando.set(false);
        if (err.status === 400) {
          const msg = err.error?.message;
          const lista = Array.isArray(msg) ? msg : [msg || 'Revisa los datos de la prueba.'];
          this.erroresServidor.set(lista.map(String));
          return;
        }
        this.toast.errorHttp(err, 'No se pudo guardar la prueba.');
      },
    });
  }

  // ---------------------------------------------------------------
  // Autocompletado
  // ---------------------------------------------------------------

  onTextoIngrediente(texto: string): void {
    this.textoIngrediente.set(texto);
    this.listaAbierta.set(true);
    this.ingrediente$.next(texto.trim());
  }

  abrirLista(): void {
    this.listaAbierta.set(true);
    if (this.sugerencias().length === 0) {
      this.ingrediente$.next(this.textoIngrediente().trim());
    }
  }

  cerrarLista(): void {
    // Tras el blur; la selección se hace en mousedown, así que ya ocurrió.
    this.listaAbierta.set(false);
  }

  onTeclaIngrediente(e: KeyboardEvent): void {
    const n = this.sugerencias().length;
    if (e.key === 'ArrowDown' && n) {
      e.preventDefault();
      this.listaAbierta.set(true);
      this.indiceActivo.update(i => (i + 1) % n);
    } else if (e.key === 'ArrowUp' && n) {
      e.preventDefault();
      this.indiceActivo.update(i => (i <= 0 ? n - 1 : i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const s = this.sugerencias()[this.indiceActivo()];
      if (s && this.listaAbierta()) { this.seleccionarIngrediente(s); }
    } else if (e.key === 'Escape' && this.listaAbierta()) {
      e.stopPropagation();
      this.listaAbierta.set(false);
    }
  }

  seleccionarIngrediente(i: IngredientePrueba | IngredienteCatalogo): void {
    this.ingredienteSel.set(i);
    this.form.controls.ingredienteId.setValue(i.id);
    this.form.controls.ingredienteId.markAsTouched();
    this.listaAbierta.set(false);
    this.textoIngrediente.set('');
    this.erroresServidor.set([]);
  }

  cambiarIngrediente(): void {
    if (this.editando()) { return; }
    this.ingredienteSel.set(null);
    this.form.controls.ingredienteId.setValue(null);
    this.sugerencias.set([]);
  }

  // ---------------------------------------------------------------
  // Detalle y eliminar
  // ---------------------------------------------------------------

  verDetalle(p: PruebaRendimiento): void {
    this.detalle.set(p);
  }

  cerrarDetalle(): void {
    this.detalle.set(null);
  }

  pedirEliminar(p: PruebaRendimiento): void {
    this.aEliminar.set(p);
  }

  cancelarEliminar(): void {
    if (!this.eliminando()) { this.aEliminar.set(null); }
  }

  confirmarEliminar(): void {
    const p = this.aEliminar();
    if (!p) { return; }
    this.eliminando.set(true);
    this.service.eliminar(p.id).subscribe({
      next: () => {
        this.eliminando.set(false);
        this.aEliminar.set(null);
        this.toast.ok('Prueba eliminada.');
        this.cargar();
      },
      error: err => {
        this.eliminando.set(false);
        this.aEliminar.set(null);
        this.toast.errorHttp(err, 'No se pudo eliminar la prueba.');
      },
    });
  }

  // ---------------------------------------------------------------
  // Formato (solo para mostrar)
  // ---------------------------------------------------------------

  /** Montos: 2 decimales fijos. */
  monto(v: number | null | undefined): string {
    const r = redondear(v ?? null, 2);
    return r === null ? '—' : r.toFixed(2);
  }

  /** Pesos, equivalentes y factor: hasta 4 decimales, sin ceros sobrantes. */
  peso(v: number | null | undefined): string {
    const r = redondear(v ?? null, 4);
    return r === null ? '—' : r.toFixed(4).replace(/\.?0+$/, '');
  }

  /** Porcentajes: 2 decimales. */
  porcentaje(v: number | null | undefined): string {
    const r = redondear(v ?? null, 2);
    return r === null ? '—' : `${r.toFixed(2)} %`;
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.aEliminar()) { return; } // lo maneja el diálogo de confirmación
    if (this.modalAbierto()) { this.cerrarModal(); }
    else if (this.detalle()) { this.cerrarDetalle(); }
  }

  /** Valor numérico de un input (vacío → NaN para que las validaciones fallen). */
  private num(v: number | null | undefined): number {
    return v === null || v === undefined || (v as unknown) === '' ? NaN : Number(v);
  }
}

import { Component, DestroyRef, HostListener, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';

import {
  CatalogoService,
  IngredienteCatalogo,
  IngredienteCatalogoPayload,
  ResultadoImportacion,
} from '../../services/catalogo.service';
import {
  GRUPOS_INGREDIENTE,
  GRUPO_LABEL,
  GrupoIngrediente,
  UNIDADES,
  UnidadMedida,
} from '../../shared/catalogo';
import { ConfirmDialogComponent } from '../../shared/confirm-dialog/confirm-dialog.component';
import { ToastService } from '../../shared/toast/toast.service';

const MAX_BYTES_EXCEL = 2 * 1024 * 1024; // 2 MB, igual que el backend

interface GrupoTabla {
  grupo: GrupoIngrediente;
  label: string;
  items: IngredienteCatalogo[];
}

type SeccionImport = 'nuevos' | 'actualizados' | 'errores';

@Component({
  selector: 'app-catalogo',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, ConfirmDialogComponent],
  templateUrl: './catalogo.component.html',
})
export class CatalogoComponent implements OnInit {
  private catalogoService = inject(CatalogoService);
  private toast = inject(ToastService);
  private fb = inject(FormBuilder);
  private destroyRef = inject(DestroyRef);

  readonly grupos = GRUPOS_INGREDIENTE;
  readonly grupoLabel = GRUPO_LABEL;
  readonly unidades = UNIDADES;

  // --- Listado y filtros ---
  readonly ingredientes = signal<IngredienteCatalogo[]>([]);
  readonly cargando = signal(false);
  readonly errorCarga = signal('');
  readonly buscar = signal('');
  readonly grupoFiltro = signal<GrupoIngrediente | null>(null);
  readonly mostrarInactivos = signal(false);
  private buscar$ = new Subject<string>();

  readonly hayFiltros = computed(() =>
    !!this.buscar().trim() || !!this.grupoFiltro() || this.mostrarInactivos(),
  );

  /** Ingredientes agrupados en el orden de GRUPOS_INGREDIENTE; omite grupos vacíos. */
  readonly tabla = computed<GrupoTabla[]>(() => {
    const porGrupo = new Map<GrupoIngrediente, IngredienteCatalogo[]>();
    for (const i of this.ingredientes()) {
      const lista = porGrupo.get(i.grupo) ?? [];
      lista.push(i);
      porGrupo.set(i.grupo, lista);
    }
    return this.grupos
      .filter(g => porGrupo.has(g.value))
      .map(g => ({ grupo: g.value, label: g.label, items: porGrupo.get(g.value)! }));
  });

  // --- Modal crear / editar ---
  readonly modalAbierto = signal(false);
  readonly editando = signal<IngredienteCatalogo | null>(null);
  readonly guardando = signal(false);
  readonly errorNombre = signal('');
  readonly form = this.fb.nonNullable.group({
    nombre: ['', [Validators.required, Validators.maxLength(150)]],
    grupo: ['otros' as GrupoIngrediente, Validators.required],
    unidad: ['kg' as UnidadMedida, Validators.required],
  });

  // --- Activar / desactivar ---
  readonly aDesactivar = signal<IngredienteCatalogo | null>(null);
  readonly cambiandoActivo = signal<number | null>(null);

  // --- Importación ---
  readonly importAbierto = signal(false);
  readonly archivo = signal<File | null>(null);
  readonly errorArchivo = signal('');
  readonly revisando = signal(false);
  readonly confirmando = signal(false);
  readonly resultado = signal<ResultadoImportacion | null>(null);
  readonly seccionesAbiertas = signal<Record<SeccionImport, boolean>>({
    nuevos: true, actualizados: true, errores: true,
  });
  readonly puedeConfirmar = computed(() => {
    const r = this.resultado();
    return !!r && (r.nuevos.length > 0 || r.actualizados.length > 0) && !this.confirmando();
  });

  ngOnInit(): void {
    this.buscar$
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.cargar());
    this.cargar();
  }

  // ---------------------------------------------------------------
  // Listado
  // ---------------------------------------------------------------

  cargar(): void {
    this.cargando.set(true);
    this.errorCarga.set('');
    this.catalogoService.listar({
      buscar: this.buscar(),
      grupo: this.grupoFiltro(),
      incluirInactivos: this.mostrarInactivos(),
    }).subscribe({
      next: lista => { this.ingredientes.set(lista); this.cargando.set(false); },
      error: () => {
        this.ingredientes.set([]);
        this.cargando.set(false);
        this.errorCarga.set('No se pudo cargar el catálogo de ingredientes.');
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

  toggleInactivos(): void {
    this.mostrarInactivos.update(v => !v);
    this.cargar();
  }

  limpiarFiltros(): void {
    this.buscar.set('');
    this.buscar$.next('');
    this.grupoFiltro.set(null);
    this.mostrarInactivos.set(false);
    this.cargar();
  }

  // ---------------------------------------------------------------
  // Crear / editar
  // ---------------------------------------------------------------

  nuevo(): void {
    this.editando.set(null);
    this.errorNombre.set('');
    this.form.reset({
      nombre: '',
      grupo: this.grupoFiltro() ?? 'otros',
      unidad: 'kg',
    });
    this.modalAbierto.set(true);
  }

  editar(ing: IngredienteCatalogo): void {
    this.editando.set(ing);
    this.errorNombre.set('');
    this.form.reset({ nombre: ing.nombre, grupo: ing.grupo, unidad: ing.unidad });
    this.modalAbierto.set(true);
  }

  cerrarModal(): void {
    if (this.guardando()) { return; }
    this.modalAbierto.set(false);
  }

  guardar(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    const nombre = v.nombre.trim();
    if (!nombre) {
      this.form.controls.nombre.setValue('');
      this.form.controls.nombre.markAsTouched();
      return;
    }
    const dto: IngredienteCatalogoPayload = { nombre, grupo: v.grupo, unidad: v.unidad };
    const editando = this.editando();

    this.guardando.set(true);
    this.errorNombre.set('');
    const peticion = editando
      ? this.catalogoService.actualizar(editando.id, dto)
      : this.catalogoService.crear(dto);

    peticion.subscribe({
      next: ing => {
        this.guardando.set(false);
        this.modalAbierto.set(false);
        this.toast.ok(editando ? `Ingrediente "${ing.nombre}" actualizado.` : `Ingrediente "${ing.nombre}" creado.`);
        this.cargar();
      },
      error: (err: HttpErrorResponse) => {
        this.guardando.set(false);
        if (err.status === 409) {
          const msg = err.error?.message;
          this.errorNombre.set((Array.isArray(msg) ? msg.join(', ') : msg) || 'Ya existe un ingrediente con ese nombre.');
          return;
        }
        this.toast.errorHttp(err, 'No se pudo guardar el ingrediente.');
      },
    });
  }

  // ---------------------------------------------------------------
  // Activar / desactivar
  // ---------------------------------------------------------------

  pedirDesactivar(ing: IngredienteCatalogo): void {
    this.aDesactivar.set(ing);
  }

  cancelarDesactivar(): void {
    if (this.cambiandoActivo() === null) { this.aDesactivar.set(null); }
  }

  confirmarDesactivar(): void {
    const ing = this.aDesactivar();
    if (ing) { this.cambiarActivo(ing, false); }
  }

  activar(ing: IngredienteCatalogo): void {
    this.cambiarActivo(ing, true);
  }

  private cambiarActivo(ing: IngredienteCatalogo, activo: boolean): void {
    if (this.cambiandoActivo() !== null) { return; }
    this.cambiandoActivo.set(ing.id);
    this.catalogoService.cambiarActivo(ing.id, activo).subscribe({
      next: () => {
        this.cambiandoActivo.set(null);
        this.aDesactivar.set(null);
        this.toast.ok(activo ? `"${ing.nombre}" activado.` : `"${ing.nombre}" desactivado.`);
        this.cargar();
      },
      error: err => {
        this.cambiandoActivo.set(null);
        this.aDesactivar.set(null);
        this.toast.errorHttp(err, 'No se pudo cambiar el estado del ingrediente.');
      },
    });
  }

  // ---------------------------------------------------------------
  // Importación
  // ---------------------------------------------------------------

  abrirImportar(): void {
    this.reiniciarImportacion();
    this.importAbierto.set(true);
  }

  cerrarImportar(): void {
    if (this.revisando() || this.confirmando()) { return; }
    this.importAbierto.set(false);
  }

  reiniciarImportacion(): void {
    this.archivo.set(null);
    this.errorArchivo.set('');
    this.resultado.set(null);
    this.seccionesAbiertas.set({ nuevos: true, actualizados: true, errores: true });
  }

  onArchivo(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    this.archivo.set(null);
    this.errorArchivo.set('');
    if (!file) { return; }

    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      this.errorArchivo.set('Solo se aceptan archivos de Excel con extensión .xlsx.');
      input.value = '';
      return;
    }
    if (file.size > MAX_BYTES_EXCEL) {
      this.errorArchivo.set('El archivo supera el tamaño máximo de 2 MB.');
      input.value = '';
      return;
    }
    this.archivo.set(file);
  }

  revisarArchivo(): void {
    const file = this.archivo();
    if (!file || this.revisando()) { return; }
    this.revisando.set(true);
    this.catalogoService.importar(file, 'previsualizar').subscribe({
      next: res => {
        this.revisando.set(false);
        this.resultado.set(res);
        this.seccionesAbiertas.set({
          nuevos: res.nuevos.length > 0 && res.nuevos.length <= 20,
          actualizados: res.actualizados.length > 0 && res.actualizados.length <= 20,
          errores: res.errores.length > 0,
        });
      },
      error: err => {
        this.revisando.set(false);
        this.toast.errorHttp(err, 'No se pudo revisar el archivo.');
      },
    });
  }

  confirmarImportacion(): void {
    const file = this.archivo();
    if (!file || !this.puedeConfirmar()) { return; }
    this.confirmando.set(true);
    this.catalogoService.importar(file, 'confirmar').subscribe({
      next: res => {
        this.confirmando.set(false);
        this.importAbierto.set(false);
        this.toast.ok(`Importados ${res.nuevos.length} nuevos y ${res.actualizados.length} actualizados`);
        this.reiniciarImportacion();
        this.cargar();
      },
      error: err => {
        this.confirmando.set(false);
        this.toast.errorHttp(err, 'No se pudo completar la importación.');
      },
    });
  }

  toggleSeccion(s: SeccionImport): void {
    this.seccionesAbiertas.update(v => ({ ...v, [s]: !v[s] }));
  }

  tamanoLegible(bytes: number): string {
    return bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(0)} KB` : `${(bytes / 1024 / 1024).toFixed(2)} MB`;
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.modalAbierto()) { this.cerrarModal(); }
    else if (this.importAbierto()) { this.cerrarImportar(); }
  }
}

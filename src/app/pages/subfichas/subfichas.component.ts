import { Component, HostListener, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';

import { SubfichaPayload, SubfichaPlantilla, SubfichasService } from '../../services/subfichas.service';
import { GRUPO_LABEL, IngredienteResumen } from '../../shared/catalogo';
import { TIPOS_PLATO, TIPO_PLATO_LABEL, TipoPlato } from '../../shared/tipos-plato';
import { ConfirmDialogComponent } from '../../shared/confirm-dialog/confirm-dialog.component';
import { SelectorIngredientesComponent } from '../../shared/selector-ingredientes/selector-ingredientes.component';
import { ToastService } from '../../shared/toast/toast.service';

/** /subfichas — plantillas de subficha del profesor. */
@Component({
  selector: 'app-subfichas',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, ConfirmDialogComponent, SelectorIngredientesComponent],
  templateUrl: './subfichas.component.html',
})
export class SubfichasComponent implements OnInit {
  private service = inject(SubfichasService);
  private toast = inject(ToastService);
  private fb = inject(FormBuilder);

  readonly tiposPlato = TIPOS_PLATO;
  readonly tipoLabel = TIPO_PLATO_LABEL;
  readonly grupoLabel = GRUPO_LABEL;

  // --- Listado ---
  readonly subfichas = signal<SubfichaPlantilla[]>([]);
  readonly cargando = signal(false);
  readonly errorCarga = signal('');
  readonly expandidas = signal<Set<number>>(new Set());
  readonly duplicando = signal<number | null>(null);

  // --- Modal crear / editar ---
  readonly modalAbierto = signal(false);
  readonly editando = signal<SubfichaPlantilla | null>(null);
  readonly guardando = signal(false);
  readonly erroresServidor = signal<string[]>([]);
  readonly ingredientesSel = signal<IngredienteResumen[]>([]);
  readonly intentoGuardar = signal(false);
  readonly form = this.fb.nonNullable.group({
    nombre: ['', [Validators.required, Validators.maxLength(150)]],
    tipoPlato: ['salsa' as TipoPlato, Validators.required],
  });

  // --- Eliminar ---
  readonly aEliminar = signal<SubfichaPlantilla | null>(null);
  readonly eliminando = signal(false);

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.cargando.set(true);
    this.errorCarga.set('');
    this.service.listar().subscribe({
      next: lista => { this.subfichas.set(lista); this.cargando.set(false); },
      error: () => {
        this.cargando.set(false);
        this.errorCarga.set('No se pudieron cargar tus subfichas.');
      },
    });
  }

  toggleExpandida(id: number): void {
    this.expandidas.update(s => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  }

  /** La plantilla tiene ingredientes bloqueados (usada en prácticas). */
  bloqueada(): boolean {
    return (this.editando()?.usadaEnPracticas ?? 0) > 0;
  }

  // ---------------------------------------------------------------
  // Crear / editar
  // ---------------------------------------------------------------

  nueva(): void {
    this.editando.set(null);
    this.form.reset({ nombre: '', tipoPlato: 'salsa' });
    this.ingredientesSel.set([]);
    this.erroresServidor.set([]);
    this.intentoGuardar.set(false);
    this.modalAbierto.set(true);
  }

  editar(s: SubfichaPlantilla): void {
    this.editando.set(s);
    this.form.reset({ nombre: s.nombre, tipoPlato: s.tipoPlato });
    this.ingredientesSel.set([...s.ingredientes]);
    this.erroresServidor.set([]);
    this.intentoGuardar.set(false);
    this.modalAbierto.set(true);
  }

  cerrarModal(): void {
    if (this.guardando() || this.duplicando() !== null) { return; }
    this.modalAbierto.set(false);
  }

  guardar(): void {
    this.intentoGuardar.set(true);
    const nombre = this.form.controls.nombre.value.trim();
    if (!nombre) { this.form.controls.nombre.setValue(''); }
    if (this.form.invalid || this.ingredientesSel().length === 0) {
      this.form.markAllAsTouched();
      return;
    }

    const editando = this.editando();
    const dto: Partial<SubfichaPayload> = { nombre, tipoPlato: this.form.controls.tipoPlato.value };
    // Si está usada en prácticas, sus ingredientes no se envían (el backend respondería 409).
    if (!this.bloqueada()) { dto.ingredienteIds = this.ingredientesSel().map(i => i.id); }

    this.guardando.set(true);
    this.erroresServidor.set([]);
    const peticion = editando
      ? this.service.actualizar(editando.id, dto)
      : this.service.crear(dto as SubfichaPayload);

    peticion.subscribe({
      next: s => {
        this.guardando.set(false);
        this.modalAbierto.set(false);
        this.toast.ok(editando ? `Subficha "${s.nombre}" actualizada.` : `Subficha "${s.nombre}" creada.`);
        this.cargar();
      },
      error: (err: HttpErrorResponse) => {
        this.guardando.set(false);
        // 409 (nombre repetido, ingredientes bloqueados) → toast con el mensaje del backend.
        if (err.status === 400) {
          const msg = err.error?.message;
          const lista = Array.isArray(msg) ? msg : [msg || 'Revisa los datos de la subficha.'];
          this.erroresServidor.set(lista.map(String));
          return;
        }
        this.toast.errorHttp(err, 'No se pudo guardar la subficha.');
      },
    });
  }

  // ---------------------------------------------------------------
  // Duplicar
  // ---------------------------------------------------------------

  /** Desde el modal, abre la copia para editarla en seguida. */
  duplicar(s: SubfichaPlantilla, abrirCopia = false): void {
    if (this.duplicando() !== null) { return; }
    this.duplicando.set(s.id);
    this.service.duplicar(s.id).subscribe({
      next: copia => {
        this.duplicando.set(null);
        this.toast.ok(`Se creó "${copia.nombre}".`);
        this.cargar();
        if (abrirCopia) {
          this.editar(copia);
        }
      },
      error: err => {
        this.duplicando.set(null);
        this.toast.errorHttp(err, 'No se pudo duplicar la subficha.');
      },
    });
  }

  // ---------------------------------------------------------------
  // Eliminar
  // ---------------------------------------------------------------

  pedirEliminar(s: SubfichaPlantilla): void {
    this.aEliminar.set(s);
  }

  cancelarEliminar(): void {
    if (!this.eliminando()) { this.aEliminar.set(null); }
  }

  confirmarEliminar(): void {
    const s = this.aEliminar();
    if (!s || this.eliminando()) { return; }
    this.eliminando.set(true);
    this.service.eliminar(s.id).subscribe({
      next: () => {
        this.eliminando.set(false);
        this.aEliminar.set(null);
        this.toast.ok(`Subficha "${s.nombre}" eliminada.`);
        this.cargar();
      },
      error: err => {
        this.eliminando.set(false);
        this.aEliminar.set(null);
        // 409: usada en prácticas → se muestra el mensaje del backend.
        this.toast.errorHttp(err, 'No se pudo eliminar la subficha.');
        if (err?.status === 409) { this.cargar(); }
      },
    });
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.modalAbierto() && !this.aEliminar()) { this.cerrarModal(); }
  }
}

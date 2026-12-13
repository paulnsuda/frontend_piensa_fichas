import { Component, DestroyRef, OnInit, computed, inject, input, model, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { Subject, catchError, debounceTime, distinctUntilChanged, of, startWith, switchMap, tap } from 'rxjs';

import { CatalogoService } from '../../services/catalogo.service';
import { GRUPO_LABEL, IngredienteResumen, agruparPorGrupo } from '../catalogo';

/**
 * Selector de ingredientes del catálogo (subfichas y prácticas).
 * Uso: <app-selector-ingredientes [(seleccionados)]="lista" [bloqueado]="false" />
 * Los seleccionados inactivos se muestran con badge "Inactivo": se pueden quitar,
 * pero no volver a agregar (el buscador solo trae activos).
 */
@Component({
  selector: 'app-selector-ingredientes',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="space-y-3">
      <!-- Selección (chips) -->
      <div class="rounded-xl border border-slate-200 bg-slate-50/60 p-3" [class.opacity-70]="bloqueado()">
        <div class="flex items-center justify-between gap-2 mb-2">
          <span class="text-xs font-bold text-slate-500 uppercase tracking-wide">Seleccionados</span>
          <span class="text-xs font-bold px-2.5 py-1 rounded-full border bg-white text-slate-600 border-slate-200">
            {{ seleccionados().length }} {{ seleccionados().length === 1 ? 'ingrediente' : 'ingredientes' }}
          </span>
        </div>
        @if (seleccionados().length === 0) {
          <p class="text-sm text-slate-400">Aún no eliges ingredientes.</p>
        } @else {
          <div class="flex flex-wrap gap-2">
            @for (i of seleccionadosOrdenados(); track i.id) {
              <span class="inline-flex items-center gap-1.5 pl-3 py-1 rounded-full border text-sm font-medium"
                    [ngClass]="[
                      i.activo ? 'bg-teal-50 text-teal-800 border-teal-200' : 'bg-slate-100 text-slate-500 border-slate-200',
                      bloqueado() ? 'pr-3' : 'pr-1'
                    ]">
                {{ i.nombre }}
                @if (!i.activo) {
                  <span class="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-full bg-slate-300 text-slate-600">Inactivo</span>
                }
                @if (!bloqueado()) {
                  <button type="button" (click)="quitar(i.id)" [attr.aria-label]="'Quitar ' + i.nombre"
                          class="h-5 w-5 inline-flex items-center justify-center rounded-full hover:bg-black/10 transition">×</button>
                }
              </span>
            }
          </div>
        }
      </div>

      <!-- Buscador -->
      @if (!bloqueado()) {
        <div class="rounded-xl border border-slate-200 bg-white">
          <div class="p-3 border-b border-slate-100">
            <div class="relative">
              <svg class="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-4.35-4.35M11 18a7 7 0 100-14 7 7 0 000 14z" />
              </svg>
              <input type="search" [value]="buscar()" (input)="onBuscar($any($event.target).value)"
                     placeholder="Buscar en el catálogo…" aria-label="Buscar ingrediente en el catálogo" maxlength="150"
                     class="block w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-sm text-slate-900 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500 transition" />
            </div>
          </div>

          <div class="max-h-72 overflow-y-auto transition-opacity" [class.opacity-60]="cargando()">
            @if (error()) {
              <div class="px-4 py-6 text-center text-sm text-slate-400">
                {{ error() }}
                <button type="button" (click)="onBuscar(buscar(), true)" class="ml-1 font-bold text-teal-600 hover:text-teal-700">Reintentar</button>
              </div>
            } @else if (cargando() && resultados().length === 0) {
              <div class="px-4 py-6 text-center text-sm text-slate-400">Buscando…</div>
            } @else {
              @for (g of grupos(); track g.grupo) {
                <div class="sticky top-0 bg-slate-50 px-4 py-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400 border-y border-slate-100">
                  {{ g.label }}
                </div>
                @for (i of g.items; track i.id) {
                  <label class="flex items-center gap-3 px-4 py-2 cursor-pointer hover:bg-slate-50 transition">
                    <input type="checkbox" [checked]="idsSeleccionados().has(i.id)" (change)="alternar(i)"
                           class="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500" />
                    <span class="flex-1 text-sm text-slate-800">{{ i.nombre }}</span>
                    <span class="text-xs text-slate-400">{{ i.unidad }}</span>
                  </label>
                }
              } @empty {
                <div class="px-4 py-6 text-center text-sm text-slate-400">
                  {{ buscar().trim() ? 'No hay ingredientes activos con ese nombre.' : 'El catálogo no tiene ingredientes activos.' }}
                </div>
              }
            }
          </div>
        </div>
      }
    </div>
  `,
})
export class SelectorIngredientesComponent implements OnInit {
  private catalogo = inject(CatalogoService);
  private destroyRef = inject(DestroyRef);

  /** Lista seleccionada (two-way: [(seleccionados)]). */
  readonly seleccionados = model<IngredienteResumen[]>([]);
  /** Solo lectura: sin buscador ni botones para quitar. */
  readonly bloqueado = input(false);

  readonly grupoLabel = GRUPO_LABEL;
  readonly buscar = signal('');
  readonly resultados = signal<IngredienteResumen[]>([]);
  readonly cargando = signal(false);
  readonly error = signal('');
  private buscar$ = new Subject<{ texto: string; forzar: boolean }>();

  readonly idsSeleccionados = computed(() => new Set(this.seleccionados().map(i => i.id)));
  readonly seleccionadosOrdenados = computed(() =>
    [...this.seleccionados()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' })),
  );
  readonly grupos = computed(() => agruparPorGrupo(this.resultados()));

  ngOnInit(): void {
    this.buscar$.pipe(
      startWith({ texto: '', forzar: true }),
      debounceTime(300),
      distinctUntilChanged((a, b) => !b.forzar && a.texto === b.texto),
      tap(() => { this.cargando.set(true); this.error.set(''); }),
      switchMap(({ texto }) => this.catalogo.listar({ buscar: texto }).pipe(
        catchError(() => {
          this.error.set('No se pudo cargar el catálogo.');
          return of([]);
        }),
      )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(lista => {
      // GET /catalogo sin incluirInactivos ya trae solo activos; se filtra por si acaso.
      this.resultados.set(lista.filter(i => i.activo));
      this.cargando.set(false);
    });
  }

  onBuscar(valor: string, forzar = false): void {
    this.buscar.set(valor);
    this.buscar$.next({ texto: valor.trim(), forzar });
  }

  alternar(i: IngredienteResumen): void {
    if (this.bloqueado()) { return; }
    if (this.idsSeleccionados().has(i.id)) {
      this.quitar(i.id);
    } else if (i.activo) {
      const { id, nombre, grupo, unidad, activo } = i;
      this.seleccionados.update(lista => [...lista, { id, nombre, grupo, unidad, activo }]);
    }
  }

  quitar(id: number): void {
    if (this.bloqueado()) { return; }
    this.seleccionados.update(lista => lista.filter(i => i.id !== id));
  }
}

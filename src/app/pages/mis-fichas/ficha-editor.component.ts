import { Component, HostListener, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable, catchError, forkJoin, of } from 'rxjs';

import {
  FichaCosteada,
  FichaDetalle,
  FichaUpdatePayload,
  FichasService,
  LineaFicha,
  LineaPatch,
  TotalesFicha,
} from '../../services/fichas.service';
import { MisIngredientesService, PruebaRendimiento } from '../../services/mis-ingredientes.service';
import { ConCambiosPendientes } from '../../guards/cambios-pendientes.guard';
import { ConfirmDialogComponent } from '../../shared/confirm-dialog/confirm-dialog.component';
import { ToastService } from '../../shared/toast/toast.service';
import { calcularFicha, redondear } from '../../shared/costeo';
import { formatearDecimal, parseDecimal } from '../../shared/decimal';
import { DecimalInputDirective } from '../../shared/decimal-input.directive';
import { TIPOS_PLATO, TIPO_PLATO_LABEL, TipoPlato } from '../../shared/tipos-plato';
import { URGENCIA_CLASES, formatearFechaLimite, tiempoRestante, urgencia } from '../../shared/fecha';
import { badgeEstadoFicha } from '../../shared/estado-ficha';

// Mismos textos que backend src/fichas/ficha-detalle.ts
const FALTA_PRUEBA = 'Falta tu prueba de rendimiento';
const FALTA_CANTIDAD = 'Falta la cantidad';
const PRUEBA_SIN_COSTO = 'Tu prueba de rendimiento no tiene un peso neto válido';
const CANTIDAD_INVALIDA = 'Cantidad no válida';
const subfichaIncompleta = (nombre: string) => `Completa la subficha "${nombre}"`;
const subfichaSinCosto = (nombre: string) =>
  `La subficha "${nombre}" aún no tiene costo por kg (faltan cantidades)`;

const DEBOUNCE_LINEAS_MS = 800;
const DEBOUNCE_DATOS_MS = 1000;
const MAX_CANTIDAD = 99_999;
const MAX_PORCION = 1000;
/** Valor del select de la mise en place para escribir un ingrediente a mano. */
export const OTRO = '__otro__';

type EstadoGuardado = 'inicial' | 'guardando' | 'guardado' | 'error';

/** Lo que escribe el estudiante en una línea (texto tal cual, para no pisar el input). */
interface LineaLocal {
  cantidadTexto: string;
  /** null = usar la prueba "En uso". */
  pruebaId: number | null;
}

interface ItemCorte { k: number; ingrediente: string; tecnica: string; otro: boolean; }
interface ItemProceso extends ItemCorte { tiempo: string; temperatura: string; }
interface PasoLocal { k: number; texto: string; }

/** Datos editables de una ficha tal como los está escribiendo el estudiante. */
export interface FichaLocal {
  nombre: string;
  tipoPlato: TipoPlato | '';
  tamanoTexto: string;
  multiplicadorTexto: string;
  tecnicasCorte: ItemCorte[];
  procesos: ItemProceso[];
  equiposUtensilios: string;
  pasos: PasoLocal[];
  observaciones: string;
}

interface OpcionPrueba { id: number; texto: string; }

export interface VistaLinea {
  srv: LineaFicha;
  nombre: string;
  unidad: string;
  cantidadTexto: string;
  cantidad: number | null;
  cantidadInvalida: boolean;
  pruebaElegida: number | null;
  textoEnUso: string;
  opciones: OpcionPrueba[];
  costoKgFinal: number | null;
  factorCorreccion: number | null;
  presentacion: string | null;
  subtotal: number | null;
  gramajeBrutoComprar: number | null;
  faltantes: string[];
}

export interface VistaFicha {
  id: number;
  esPrincipal: boolean;
  nombreTab: string;
  lineas: VistaLinea[];
  totales: TotalesFicha;
  tamanoOk: boolean;
  /** Líneas incompletas + 1 si falta el tamaño de porción. */
  pendientes: number;
  /** Nombres para el select de la mise en place. */
  nombresIngredientes: string[];
}

type CambioLinea = Omit<LineaPatch, 'id'>;
type Tarea =
  | { tipo: 'lineas'; fichaId: number; cambios: Map<number, CambioLinea> }
  | { tipo: 'datos'; fichaId: number };

/**
 * Texto → número (coma o punto como separador). Vacío = null.
 * `valido` = formato correcto con a lo más `decimales` (ver parseDecimal).
 */
function parsear(texto: string, decimales: number): { valor: number | null; valido: boolean } {
  const v = parseDecimal(texto ?? '', decimales);
  return v === undefined ? { valor: null, valido: false } : { valor: v, valido: true };
}

const aTexto = (n: number | null | undefined) => formatearDecimal(n ?? null, 4);

/** /mis-fichas/:id — el estudiante llena su ficha (borrador) con costos en vivo. */
@Component({
  selector: 'app-ficha-editor',
  standalone: true,
  imports: [CommonModule, RouterModule, ConfirmDialogComponent, DecimalInputDirective],
  templateUrl: './ficha-editor.component.html',
})
export class FichaEditorComponent implements OnInit, OnDestroy, ConCambiosPendientes {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private service = inject(FichasService);
  private misIngredientes = inject(MisIngredientesService);
  private toast = inject(ToastService);

  readonly tiposPlato = TIPOS_PLATO;
  readonly tipoLabel = TIPO_PLATO_LABEL;
  readonly formatearFecha = formatearFechaLimite;
  readonly tiempoRestante = tiempoRestante;
  readonly badge = badgeEstadoFicha;
  readonly OTRO = OTRO;

  readonly cInput = 'block w-full px-3 py-2 border border-slate-200 rounded-xl text-sm text-slate-900 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500 transition';
  /** Input con borde rojo si es inválido (sin mezclar dos colores de borde). */
  inputCls(invalido: boolean, extra = ''): string {
    const base = this.cInput.replace('border-slate-200', invalido ? 'border-red-300' : 'border-slate-200');
    return extra ? `${base} ${extra}` : base;
  }

  readonly cLabel ='block text-xs font-bold text-slate-500 uppercase tracking-wide mb-1';

  readonly servidor = signal<FichaDetalle | null>(null);
  /** Todas las pruebas del estudiante. null = no se pudieron cargar. */
  readonly pruebas = signal<PruebaRendimiento[] | null>(null);
  readonly cargando = signal(true);
  readonly actualizando = signal(false);
  readonly tabActiva = signal<number | null>(null);
  readonly estadoGuardado = signal<EstadoGuardado>('inicial');

  readonly confirmarDescartar = signal(false);
  readonly descartando = signal(false);
  readonly confirmarSalida = signal(false);
  private resolverSalida: ((salir: boolean) => void) | null = null;

  /** Se incrementa con cada cambio local: los objetos locales son mutables. */
  private rev = signal(0);
  private locales = new Map<number, FichaLocal>();
  private lineasLocales = new Map<number, LineaLocal>();
  private seq = 0;

  // Guardado: pendientes (con debounce) → cola (una petición a la vez, en orden)
  private pendLineas = new Map<number, Map<number, CambioLinea>>();
  private pendDatos = new Set<number>();
  private timerLineas: ReturnType<typeof setTimeout> | null = null;
  private timerDatos: ReturnType<typeof setTimeout> | null = null;
  private cola: Tarea[] = [];
  private enVuelo = false;
  /** Tras descartar: no preguntar al salir ni guardar nada más. */
  private descartada = false;
  private destruido = false;

  readonly editable = computed(() => this.servidor()?.estado === 'borrador');

  /** Vista previa de cada ficha (principal y subfichas) por id. */
  readonly vistas = computed(() => {
    this.rev();
    const d = this.servidor();
    const res = new Map<number, VistaFicha>();
    if (!d) { return res; }
    const pruebas = this.pruebas();
    const editable = d.estado === 'borrador';
    // Primero las subfichas: su costo por kg es el de su línea en la principal
    for (const s of d.subfichas) {
      res.set(s.id, this.vistaFicha(s, false, editable, pruebas, res));
    }
    res.set(d.id, this.vistaFicha(d, true, editable, pruebas, res));
    return res;
  });

  /** Pestañas: principal + una por subficha. */
  readonly tabs = computed(() => {
    const d = this.servidor();
    const v = this.vistas();
    if (!d) { return []; }
    return [d.id, ...d.subfichas.map(s => s.id)].map(id => v.get(id)!).filter(Boolean);
  });

  readonly vistaActiva = computed(() => {
    const id = this.tabActiva();
    return id === null ? null : this.vistas().get(id) ?? null;
  });

  // ---------------------------------------------------------------
  // CARGA
  // ---------------------------------------------------------------

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
      this.router.navigate(['/mis-fichas']);
      return;
    }

    forkJoin({
      ficha: this.service.obtener(id),
      pruebas: this.misIngredientes.listar().pipe(catchError(() => of(null))),
    }).subscribe({
      next: ({ ficha, pruebas }) => {
        this.pruebas.set(pruebas);
        if (!pruebas) { this.toast.error('No se pudieron cargar tus pruebas de rendimiento.'); }
        this.aplicarServidor(ficha);
        this.cargando.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.cargando.set(false);
        this.toast.errorHttp(err, err.status === 404 ? 'Ficha no encontrada.' : 'No se pudo cargar la ficha.');
        this.router.navigate(['/mis-fichas']);
      },
    });
  }

  ngOnDestroy(): void {
    this.destruido = true;
    if (this.descartada) {
      this.limpiarTimers();
      return;
    }
    // Lo pendiente se manda igual (la cola sigue aunque se salga de la página)
    this.flushTodo();
  }

  /** "Actualizar pruebas": recarga la ficha y las pruebas sin perder lo escrito. */
  actualizarPruebas(): void {
    const d = this.servidor();
    if (!d || this.actualizando()) { return; }
    this.actualizando.set(true);
    forkJoin({
      ficha: this.service.obtener(d.id),
      pruebas: this.misIngredientes.listar(),
    }).subscribe({
      next: ({ ficha, pruebas }) => {
        this.pruebas.set(pruebas);
        this.aplicarServidor(ficha, true);
        this.actualizando.set(false);
        this.toast.ok('Pruebas actualizadas.');
      },
      error: (err: HttpErrorResponse) => {
        this.actualizando.set(false);
        this.toast.errorHttp(err, 'No se pudieron actualizar las pruebas.');
      },
    });
  }

  /**
   * Guarda la respuesta del backend (costos, totales, faltantes, estado) sin tocar
   * lo que el estudiante está escribiendo: los datos locales solo se crean si faltan.
   * `sincronizarPruebas`: las líneas sin cambio de prueba pendiente toman la del backend
   * (p. ej. si se borró una prueba fijada).
   */
  private aplicarServidor(d: FichaDetalle, sincronizarPruebas = false): void {
    if (this.descartada) { return; }
    for (const f of [d as FichaCosteada, ...d.subfichas]) {
      if (!this.locales.has(f.id)) { this.locales.set(f.id, this.localDesde(f)); }
      for (const l of f.lineas) {
        const pruebaSrv = l.pruebaFijada ? (l.prueba?.id ?? null) : null;
        const loc = this.lineasLocales.get(l.id);
        if (!loc) {
          this.lineasLocales.set(l.id, { cantidadTexto: aTexto(l.cantidadKg), pruebaId: pruebaSrv });
        } else if (sincronizarPruebas && !this.pruebaPendiente(l.id)) {
          loc.pruebaId = pruebaSrv;
        }
      }
    }
    this.servidor.set(d);
    const activa = this.tabActiva();
    if (activa === null || (activa !== d.id && !d.subfichas.some(s => s.id === activa))) {
      this.tabActiva.set(d.id);
    }
    this.tocar();
  }

  private localDesde(f: FichaCosteada): FichaLocal {
    const nombres = new Set(f.lineas.map(l => this.nombreLinea(l)));
    return {
      nombre: f.nombre ?? '',
      tipoPlato: f.tipoPlato ?? '',
      tamanoTexto: aTexto(f.tamanoPorcionKg),
      multiplicadorTexto: aTexto(f.multiplicadorPvp ?? 3),
      tecnicasCorte: (f.tecnicasCorte ?? []).map(t => ({
        k: ++this.seq, ingrediente: t.ingrediente, tecnica: t.tecnica,
        otro: !!t.ingrediente && !nombres.has(t.ingrediente),
      })),
      procesos: (f.procesos ?? []).map(p => ({
        k: ++this.seq, ingrediente: p.ingrediente, tecnica: p.tecnica, tiempo: p.tiempo ?? '',
        temperatura: p.temperatura ?? '', otro: !!p.ingrediente && !nombres.has(p.ingrediente),
      })),
      equiposUtensilios: f.equiposUtensilios ?? '',
      pasos: (f.pasos ?? []).map(texto => ({ k: ++this.seq, texto })),
      observaciones: f.observaciones ?? '',
    };
  }

  // ---------------------------------------------------------------
  // VISTA PREVIA (misma lógica que el backend; al guardar manda el backend)
  // ---------------------------------------------------------------

  private vistaFicha(
    f: FichaCosteada,
    esPrincipal: boolean,
    editable: boolean,
    pruebas: PruebaRendimiento[] | null,
    previas: Map<number, VistaFicha>,
  ): VistaFicha {
    const local = this.locales.get(f.id);
    let lineas: VistaLinea[];
    let totales: TotalesFicha;
    let tamano: number | null;

    if (!editable || !local) {
      // Entregada / revisada: valores del backend (snapshot)
      lineas = f.lineas.map(l => ({
        srv: l,
        nombre: this.nombreLinea(l),
        unidad: l.unidad ?? l.ingrediente?.unidad ?? 'kg',
        cantidadTexto: aTexto(l.cantidadKg),
        cantidad: l.cantidadKg,
        cantidadInvalida: false,
        pruebaElegida: l.pruebaFijada ? (l.prueba?.id ?? null) : null,
        textoEnUso: '',
        opciones: [],
        costoKgFinal: l.costoKgFinal,
        factorCorreccion: l.factorCorreccion,
        presentacion: l.presentacion,
        subtotal: l.subtotal,
        gramajeBrutoComprar: l.gramajeBrutoComprar,
        faltantes: l.faltantes,
      }));
      totales = f.totales;
      tamano = f.tamanoPorcionKg;
    } else {
      lineas = f.lineas.map(l => this.vistaLinea(l, pruebas, previas));
      const completas = lineas.filter(x => x.faltantes.length === 0);

      const t = parsear(local.tamanoTexto, 4);
      tamano = t.valido && t.valor !== null && t.valor > 0 && t.valor <= MAX_PORCION ? t.valor : null;
      const m = parsear(local.multiplicadorTexto, 2);
      const multiplicador = this.multiplicadorValido(local) ? (m.valor as number) : f.multiplicadorPvp;

      const calc = calcularFicha({
        lineas: completas.map(x => ({
          cantidadKg: x.cantidad as number,
          costoKgFinal: x.costoKgFinal as number,
          factorCorreccion: x.factorCorreccion as number,
        })),
        tamanoPorcionKg: tamano ?? 0,
        multiplicadorPvp: multiplicador,
      });
      completas.forEach((x, i) => {
        x.subtotal = calc.lineas[i].subtotal;
        x.gramajeBrutoComprar = calc.lineas[i].gramajeBrutoComprar;
      });

      const lineasIncompletas = lineas.length - completas.length;
      totales = {
        costoReceta: calc.costoReceta,
        pesoTotal: calc.pesoTotal,
        numPorciones: calc.numPorciones,
        costoPorcion: calc.costoPorcion,
        pvp: calc.pvp,
        costoKgElaboracion: calc.costoKgElaboracion,
        completa: lineasIncompletas === 0,
        lineasIncompletas,
      };
    }

    const tamanoOk = (tamano ?? 0) > 0;
    const nombre = (local?.nombre.trim() || f.nombre || '').trim();
    return {
      id: f.id,
      esPrincipal,
      nombreTab: esPrincipal ? 'Ficha principal' : nombre || 'Subficha',
      lineas,
      totales,
      tamanoOk,
      pendientes: totales.lineasIncompletas + (tamanoOk ? 0 : 1),
      nombresIngredientes: [...new Set(lineas.map(l => l.nombre).filter(Boolean))],
    };
  }

  private vistaLinea(
    l: LineaFicha,
    pruebas: PruebaRendimiento[] | null,
    previas: Map<number, VistaFicha>,
  ): VistaLinea {
    const loc = this.lineasLocales.get(l.id);
    const cantidadTexto = loc?.cantidadTexto ?? aTexto(l.cantidadKg);
    const p = parsear(cantidadTexto, 4);
    const cantidadValida = p.valido && (p.valor === null || (p.valor >= 0 && p.valor <= MAX_CANTIDAD));
    const cantidad = cantidadValida ? p.valor : null;

    const pruebaSrv = l.pruebaFijada ? (l.prueba?.id ?? null) : null;
    const pruebaElegida = loc ? loc.pruebaId : pruebaSrv;

    let nombre = this.nombreLinea(l);
    let costoKgFinal: number | null = null;
    let factorCorreccion: number | null = null;
    let presentacion: string | null = null;
    let faltantes: string[] = [];
    let textoEnUso = '';
    let opciones: OpcionPrueba[] = [];

    if (l.tipo === 'subficha') {
      const hija = l.subficha ? previas.get(l.subficha.fichaId) : undefined;
      nombre = hija?.nombreTab ?? nombre;
      costoKgFinal = hija?.totales.costoKgElaboracion ?? null;
      factorCorreccion = 1;
      presentacion = nombre;
      if (!hija || !hija.totales.completa) { faltantes.push(subfichaIncompleta(nombre)); }
      else if (costoKgFinal === null) { faltantes.push(subfichaSinCosto(nombre)); }
    } else {
      if (pruebaElegida === pruebaSrv || !pruebas) {
        // Lo que ya calculó el backend con esa prueba
        costoKgFinal = l.costoKgFinal;
        factorCorreccion = l.factorCorreccion;
        presentacion = l.presentacion;
        faltantes = l.faltantes.filter(f => f !== FALTA_CANTIDAD);
      } else {
        // Cambio de prueba aún sin guardar: los valores salen de la lista de pruebas
        const pr = this.pruebaPara(l, pruebaElegida, pruebas);
        if (!pr) {
          faltantes.push(FALTA_PRUEBA);
        } else {
          costoKgFinal = pr.costoKgFinal;
          factorCorreccion = pr.factorCorreccion;
          presentacion = pr.presentacionCompra;
          if (costoKgFinal === null || factorCorreccion === null) { faltantes.push(PRUEBA_SIN_COSTO); }
        }
      }
      ({ textoEnUso, opciones } = this.opcionesPrueba(l, pruebaElegida, pruebas));
    }

    if (!cantidadValida) { faltantes.push(CANTIDAD_INVALIDA); }
    else if (cantidad === null) { faltantes.push(FALTA_CANTIDAD); }

    return {
      srv: l,
      nombre,
      unidad: l.tipo === 'subficha' ? 'kg' : (l.ingrediente?.unidad ?? l.unidad ?? 'kg'),
      cantidadTexto,
      cantidad,
      cantidadInvalida: !cantidadValida,
      pruebaElegida,
      textoEnUso,
      opciones,
      costoKgFinal,
      factorCorreccion,
      presentacion,
      subtotal: null,
      gramajeBrutoComprar: null,
      faltantes,
    };
  }

  private pruebaPara(l: LineaFicha, pruebaId: number | null, pruebas: PruebaRendimiento[]) {
    return pruebaId !== null
      ? pruebas.find(p => p.id === pruebaId)
      : pruebas.find(p => p.enUso && p.ingrediente?.id === l.ingrediente?.id);
  }

  private opcionesPrueba(l: LineaFicha, elegida: number | null, pruebas: PruebaRendimiento[] | null) {
    const ingId = l.ingrediente?.id;
    let textoEnUso: string;
    let opciones: OpcionPrueba[] = [];

    if (pruebas) {
      const delIngrediente = pruebas
        .filter(p => p.ingrediente?.id === ingId)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() || b.id - a.id);
      const enUso = delIngrediente.find(p => p.enUso);
      textoEnUso = enUso
        ? `En uso — ${enUso.proveedor} ${this.dinero(enUso.precioKg)}`
        : 'En uso — sin prueba registrada';
      opciones = delIngrediente.map(p => ({
        id: p.id,
        texto: `${this.fechaCorta(p.createdAt)} — ${p.proveedor} ${this.dinero(p.precioKg)}${p.enUso ? ' (la más reciente)' : ''}`,
      }));
    } else {
      // Sin lista: lo que sabe el backend de la prueba usada
      const pr = !l.pruebaFijada ? l.prueba : null;
      textoEnUso = pr ? `En uso — ${pr.proveedor ?? ''} ${this.dinero(pr.precioKg)}` : 'En uso';
    }

    if (elegida !== null && !opciones.some(o => o.id === elegida) && l.prueba?.id === elegida) {
      opciones.push({
        id: elegida,
        texto: `${this.fechaCorta(l.prueba.createdAt)} — ${l.prueba.proveedor ?? ''} ${this.dinero(l.prueba.precioKg)}`,
      });
    }
    return { textoEnUso, opciones };
  }

  private nombreLinea(l: LineaFicha): string {
    return l.tipo === 'subficha' ? (l.subficha?.nombre ?? '') : (l.ingrediente?.nombre ?? '');
  }

  // ---------------------------------------------------------------
  // EDICIÓN
  // ---------------------------------------------------------------

  local(fichaId: number): FichaLocal {
    return this.locales.get(fichaId)!;
  }

  irATab(fichaId: number): void {
    this.tabActiva.set(fichaId);
  }

  cambiarCantidad(fichaId: number, l: LineaFicha, texto: string): void {
    const loc = this.lineaLocal(l);
    loc.cantidadTexto = texto;
    const p = parsear(texto, 4);
    const valida = p.valido && (p.valor === null || (p.valor >= 0 && p.valor <= MAX_CANTIDAD));
    const cambio = this.cambioPendiente(fichaId, l.id);
    if (valida) { cambio.cantidadKg = p.valor; } else { delete cambio.cantidadKg; }
    this.limpiarCambioVacio(fichaId, l.id);
    this.programarLineas();
  }

  cambiarPrueba(fichaId: number, l: LineaFicha, valor: string): void {
    const loc = this.lineaLocal(l);
    loc.pruebaId = valor === '' ? null : Number(valor);
    this.cambioPendiente(fichaId, l.id).pruebaId = loc.pruebaId;
    this.programarLineas();
  }

  /** Cualquier cambio de datos, mise en place, pasos u observaciones. */
  marcarDatos(fichaId: number): void {
    this.pendDatos.add(fichaId);
    this.estadoGuardado.set('guardando');
    if (this.timerDatos) { clearTimeout(this.timerDatos); }
    this.timerDatos = setTimeout(() => this.flushDatos(), DEBOUNCE_DATOS_MS);
    this.tocar();
  }

  setCampo<K extends 'nombre' | 'tipoPlato' | 'tamanoTexto' | 'multiplicadorTexto' | 'equiposUtensilios' | 'observaciones'>(
    fichaId: number, campo: K, valor: FichaLocal[K],
  ): void {
    this.local(fichaId)[campo] = valor;
    this.marcarDatos(fichaId);
  }

  // Mise en place
  agregarCorte(fichaId: number): void {
    this.local(fichaId).tecnicasCorte.push({ k: ++this.seq, ingrediente: '', tecnica: '', otro: false });
    this.marcarDatos(fichaId);
  }

  agregarProceso(fichaId: number): void {
    this.local(fichaId).procesos.push({ k: ++this.seq, ingrediente: '', tecnica: '', tiempo: '', temperatura: '', otro: false });
    this.marcarDatos(fichaId);
  }

  quitarItem(fichaId: number, lista: 'tecnicasCorte' | 'procesos' | 'pasos', i: number): void {
    this.local(fichaId)[lista].splice(i, 1);
    this.marcarDatos(fichaId);
  }

  elegirIngredienteItem(fichaId: number, item: ItemCorte, valor: string): void {
    item.otro = valor === OTRO;
    item.ingrediente = item.otro ? '' : valor;
    this.marcarDatos(fichaId);
  }

  setItem<T extends object>(fichaId: number, item: T, campo: keyof T, valor: string): void {
    (item as Record<keyof T, unknown>)[campo] = valor;
    this.marcarDatos(fichaId);
  }

  // Pasos
  agregarPaso(fichaId: number): void {
    this.local(fichaId).pasos.push({ k: ++this.seq, texto: '' });
    this.marcarDatos(fichaId);
  }

  moverPaso(fichaId: number, i: number, delta: -1 | 1): void {
    const pasos = this.local(fichaId).pasos;
    const j = i + delta;
    if (j < 0 || j >= pasos.length) { return; }
    [pasos[i], pasos[j]] = [pasos[j], pasos[i]];
    this.marcarDatos(fichaId);
  }

  // Validaciones para mostrar en el formulario
  nombreInvalido(loc: FichaLocal): boolean {
    const n = loc.nombre.trim();
    return n.length === 0 || n.length > 150;
  }

  tamanoInvalido(loc: FichaLocal): boolean {
    const p = parsear(loc.tamanoTexto, 4);
    return !p.valido || (p.valor !== null && !(p.valor > 0 && p.valor <= MAX_PORCION));
  }

  /** Texto que no es un número válido (formato o decimales de más); vacío no cuenta. */
  noEsNumero(texto: string, decimales: number): boolean {
    return !parsear(texto, decimales).valido;
  }

  multiplicadorValido(loc: FichaLocal): boolean {
    const p = parsear(loc.multiplicadorTexto, 2);
    return p.valido && p.valor !== null && p.valor >= 1 && p.valor <= 20;
  }

  tienePasos(loc: FichaLocal): boolean {
    return loc.pasos.some(p => p.texto.trim() !== '');
  }

  // ---------------------------------------------------------------
  // GUARDADO AUTOMÁTICO
  // ---------------------------------------------------------------

  /** Solo lo válido: lo inválido se queda en pantalla con su aviso. */
  private payloadDatos(fichaId: number): FichaUpdatePayload {
    const loc = this.local(fichaId);
    const payload: FichaUpdatePayload = {
      tipoPlato: loc.tipoPlato || null,
      tecnicasCorte: loc.tecnicasCorte
        .map(t => ({ ingrediente: t.ingrediente.trim(), tecnica: t.tecnica.trim() }))
        .filter(t => t.ingrediente && t.tecnica),
      procesos: loc.procesos
        .map(p => ({
          ingrediente: p.ingrediente.trim(), tecnica: p.tecnica.trim(),
          tiempo: p.tiempo.trim(), temperatura: p.temperatura.trim(),
        }))
        .filter(p => p.ingrediente && p.tecnica),
      equiposUtensilios: loc.equiposUtensilios.trim() || null,
      pasos: loc.pasos.map(p => p.texto.trim()).filter(Boolean),
      observaciones: loc.observaciones.trim() || null,
    };
    if (!this.nombreInvalido(loc)) { payload.nombre = loc.nombre.trim(); }
    if (!this.tamanoInvalido(loc)) { payload.tamanoPorcionKg = parsear(loc.tamanoTexto, 4).valor; }
    if (this.multiplicadorValido(loc)) { payload.multiplicadorPvp = parsear(loc.multiplicadorTexto, 2).valor as number; }
    return payload;
  }

  private programarLineas(): void {
    this.estadoGuardado.set('guardando');
    if (this.timerLineas) { clearTimeout(this.timerLineas); }
    this.timerLineas = setTimeout(() => this.flushLineas(), DEBOUNCE_LINEAS_MS);
    this.tocar();
  }

  private flushLineas(): void {
    this.timerLineas = null;
    for (const [fichaId, cambios] of this.pendLineas) {
      if (cambios.size > 0) { this.cola.push({ tipo: 'lineas', fichaId, cambios }); }
    }
    this.pendLineas.clear();
    this.procesar();
  }

  private flushDatos(): void {
    this.timerDatos = null;
    for (const fichaId of this.pendDatos) { this.cola.push({ tipo: 'datos', fichaId }); }
    this.pendDatos.clear();
    this.procesar();
  }

  private flushTodo(): void {
    this.limpiarTimers();
    this.flushLineas();
    this.flushDatos();
  }

  private limpiarTimers(): void {
    if (this.timerLineas) { clearTimeout(this.timerLineas); this.timerLineas = null; }
    if (this.timerDatos) { clearTimeout(this.timerDatos); this.timerDatos = null; }
  }

  /** Una petición a la vez y en orden, para no pisar datos. */
  private procesar(): void {
    if (this.enVuelo || this.descartada) { return; }
    const tarea = this.cola[0];
    if (!tarea) {
      this.actualizarIndicador();
      return;
    }

    const peticion: Observable<FichaDetalle> = tarea.tipo === 'datos'
      ? this.service.actualizar(tarea.fichaId, this.payloadDatos(tarea.fichaId))
      : this.service.actualizarLineas(
          tarea.fichaId,
          [...tarea.cambios].map(([id, c]) => ({ id, ...c })),
        );

    this.enVuelo = true;
    this.estadoGuardado.set('guardando');
    peticion.subscribe({
      next: d => {
        this.enVuelo = false;
        this.cola.shift();
        this.aplicarServidor(d);
        this.procesar();
      },
      error: (err: HttpErrorResponse) => {
        this.enVuelo = false;
        if (this.descartada) { return; }
        // Lo que no se guardó vuelve a pendientes; "Reintentar" lo manda otra vez
        this.devolverAPendientes(this.cola.splice(0));
        this.estadoGuardado.set('error');
        if (!this.destruido && err.status >= 400 && err.status < 500) {
          this.toast.errorHttp(err, 'No se pudo guardar.');
        }
      },
    });
  }

  /** Las tareas fallidas son más viejas que lo pendiente: lo pendiente manda. */
  private devolverAPendientes(tareas: Tarea[]): void {
    const lineas = new Map<number, Map<number, CambioLinea>>();
    for (const t of tareas) {
      if (t.tipo === 'datos') { this.pendDatos.add(t.fichaId); continue; }
      const porFicha = lineas.get(t.fichaId) ?? new Map<number, CambioLinea>();
      for (const [id, c] of t.cambios) { porFicha.set(id, { ...porFicha.get(id), ...c }); }
      lineas.set(t.fichaId, porFicha);
    }
    for (const [fichaId, cambios] of this.pendLineas) {
      const porFicha = lineas.get(fichaId) ?? new Map<number, CambioLinea>();
      for (const [id, c] of cambios) { porFicha.set(id, { ...porFicha.get(id), ...c }); }
      lineas.set(fichaId, porFicha);
    }
    this.pendLineas = lineas;
  }

  reintentar(): void {
    this.estadoGuardado.set('guardando');
    this.flushTodo();
  }

  private actualizarIndicador(): void {
    if (this.estadoGuardado() === 'error') { return; }
    if (!this.hayCambiosSinGuardar()) { this.estadoGuardado.set('guardado'); }
  }

  private hayCambiosSinGuardar(): boolean {
    return this.enVuelo
      || this.cola.length > 0
      || this.pendDatos.size > 0
      || [...this.pendLineas.values()].some(m => m.size > 0)
      || this.timerLineas !== null
      || this.timerDatos !== null;
  }

  private cambioPendiente(fichaId: number, lineaId: number): CambioLinea {
    let porFicha = this.pendLineas.get(fichaId);
    if (!porFicha) { porFicha = new Map(); this.pendLineas.set(fichaId, porFicha); }
    let cambio = porFicha.get(lineaId);
    if (!cambio) { cambio = {}; porFicha.set(lineaId, cambio); }
    return cambio;
  }

  private limpiarCambioVacio(fichaId: number, lineaId: number): void {
    const porFicha = this.pendLineas.get(fichaId);
    if (porFicha && Object.keys(porFicha.get(lineaId) ?? {}).length === 0) { porFicha.delete(lineaId); }
    if (porFicha && porFicha.size === 0) { this.pendLineas.delete(fichaId); }
  }

  /** ¿Hay un cambio de prueba de esta línea aún sin confirmar por el backend? */
  private pruebaPendiente(lineaId: number): boolean {
    const enPend = [...this.pendLineas.values()].some(m => m.get(lineaId)?.pruebaId !== undefined);
    const enCola = this.cola.some(t => t.tipo === 'lineas' && t.cambios.get(lineaId)?.pruebaId !== undefined);
    return enPend || enCola;
  }

  private lineaLocal(l: LineaFicha): LineaLocal {
    let loc = this.lineasLocales.get(l.id);
    if (!loc) {
      loc = { cantidadTexto: aTexto(l.cantidadKg), pruebaId: l.pruebaFijada ? (l.prueba?.id ?? null) : null };
      this.lineasLocales.set(l.id, loc);
    }
    return loc;
  }

  private tocar(): void {
    this.rev.update(v => v + 1);
  }

  // ---------------------------------------------------------------
  // DESCARTAR Y SALIR
  // ---------------------------------------------------------------

  descartar(): void {
    const d = this.servidor();
    if (!d || this.descartando()) { return; }
    this.descartando.set(true);
    this.service.descartar(d.id).subscribe({
      next: () => {
        this.descartada = true;
        this.limpiarTimers();
        this.pendLineas.clear();
        this.pendDatos.clear();
        this.cola = [];
        this.descartando.set(false);
        this.confirmarDescartar.set(false);
        this.toast.ok('Borrador descartado.');
        this.router.navigate(['/mis-practicas', d.practica.id]);
      },
      error: (err: HttpErrorResponse) => {
        this.descartando.set(false);
        this.confirmarDescartar.set(false);
        this.toast.errorHttp(err, 'No se pudo descartar el borrador.');
      },
    });
  }

  /** Guard canDeactivate. */
  puedeSalir(): boolean | Promise<boolean> {
    if (this.descartada || !this.editable() || !this.hayCambiosSinGuardar()) { return true; }
    // Mientras decide, se intenta guardar lo pendiente
    this.flushTodo();
    return new Promise<boolean>(resolve => {
      this.resolverSalida = resolve;
      this.confirmarSalida.set(true);
    });
  }

  responderSalida(salir: boolean): void {
    this.confirmarSalida.set(false);
    this.resolverSalida?.(salir);
    this.resolverSalida = null;
  }

  @HostListener('window:beforeunload', ['$event'])
  antesDeCerrar(e: BeforeUnloadEvent): void {
    if (!this.descartada && this.editable() && this.hayCambiosSinGuardar()) {
      this.flushTodo();
      e.preventDefault();
      e.returnValue = '';
    }
  }

  // ---------------------------------------------------------------
  // FORMATO (solo al mostrar)
  // ---------------------------------------------------------------

  dinero(v: number | null | undefined): string {
    return v === null || v === undefined ? '—' : `$${redondear(v, 2).toFixed(2)}`;
  }

  /** Cantidades, pesos y factor: hasta 4 decimales. */
  num4(v: number | null | undefined): string {
    return v === null || v === undefined ? '—' : String(redondear(v, 4));
  }

  raciones(v: number | null | undefined): string {
    return v === null || v === undefined ? '—' : redondear(v, 2).toFixed(2);
  }

  fechaCorta(iso: string | null | undefined): string {
    if (!iso) { return ''; }
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('es-EC');
  }

  claseUrgencia(iso: string): string {
    return URGENCIA_CLASES[urgencia(iso)];
  }

  esFaltaPrueba(f: string): boolean {
    return f === FALTA_PRUEBA;
  }
}

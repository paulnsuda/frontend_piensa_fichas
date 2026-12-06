import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, debounceTime, distinctUntilChanged, switchMap, tap, catchError, of } from 'rxjs';

import { UsuariosService, Usuario } from '../../../services/usuarios.service';
import { CursosService, Curso } from '../../../services/cursos.service';
import { AuthService, Rol } from '../../../guards/auth.service';
import { ConfirmDialogComponent } from '../../../shared/confirm-dialog/confirm-dialog.component';
import { ToastService } from '../../../shared/toast/toast.service';
import { ROLES, ROL_BADGE, ROL_LABEL } from '../../../shared/roles';

type CambioPendiente =
  | { tipo: 'rol'; usuario: Usuario; nuevoRol: Rol }
  | { tipo: 'curso'; usuario: Usuario; nuevoCurso: Curso | null };

@Component({
  selector: 'app-usuarios',
  standalone: true,
  imports: [CommonModule, FormsModule, ConfirmDialogComponent],
  templateUrl: './usuarios.component.html',
})
export class UsuariosComponent implements OnInit {
  private usuariosService = inject(UsuariosService);
  private cursosService = inject(CursosService);
  private auth = inject(AuthService);
  private toast = inject(ToastService);
  private destroyRef = inject(DestroyRef);

  readonly roles = ROLES;
  readonly rolLabel = ROL_LABEL;
  readonly rolBadge = ROL_BADGE;
  readonly miId = this.auth.getUserId();

  usuarios: Usuario[] = [];
  cursos: Curso[] = [];
  busqueda = '';
  filtroRol: Rol | '' = '';
  cargando = false;
  errorCarga = '';

  pendiente: CambioPendiente | null = null;
  guardando = false;

  private filtros$ = new Subject<{ q: string; rol: Rol | '' }>();

  ngOnInit(): void {
    this.filtros$.pipe(
      debounceTime(300),
      distinctUntilChanged((a, b) => a.q === b.q && a.rol === b.rol),
      tap(() => { this.cargando = true; this.errorCarga = ''; }),
      switchMap(f => this.usuariosService.listar(f).pipe(
        catchError(() => {
          this.errorCarga = 'No se pudo cargar la lista de usuarios.';
          return of([] as Usuario[]);
        }),
      )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(lista => {
      this.usuarios = lista;
      this.cargando = false;
    });

    this.cursosService.listar().subscribe({
      next: lista => this.cursos = lista,
      error: () => this.toast.error('No se pudo cargar la lista de cursos.'),
    });

    this.recargar();
  }

  recargar(): void {
    this.filtros$.next({ q: this.busqueda.trim(), rol: this.filtroRol });
  }

  limpiarFiltros(): void {
    this.busqueda = '';
    this.filtroRol = '';
    this.recargar();
  }

  /** Id del curso del usuario (el listado trae la relación `curso` y/o `cursoId`). */
  cursoIdDe(u: Usuario): number | null {
    return u.curso?.id ?? u.cursoId ?? null;
  }

  /** Cursos que se pueden elegir para un estudiante: activos + el actual (aunque esté inactivo). */
  cursosPara(u: Usuario): Curso[] {
    const actual = this.cursoIdDe(u);
    return this.cursos.filter(c => c.activo || c.id === actual);
  }

  etiquetaCurso(c: { nombre: string; paralelo: string; periodo: string }): string {
    return `${c.nombre} · ${c.paralelo} (${c.periodo})`;
  }

  /** Los select no aplican el cambio de inmediato: se revierten y se pide confirmación. */
  pedirCambioRol(usuario: Usuario, select: HTMLSelectElement): void {
    const nuevoRol = select.value as Rol;
    select.value = usuario.rol;
    if (nuevoRol === usuario.rol) { return; }
    this.pendiente = { tipo: 'rol', usuario, nuevoRol };
  }

  pedirCambioCurso(usuario: Usuario, select: HTMLSelectElement): void {
    const valor = select.value;
    const actual = this.cursoIdDe(usuario);
    select.value = actual === null ? '' : String(actual);
    const nuevoId = valor === '' ? null : Number(valor);
    if (nuevoId === actual) { return; }
    const nuevoCurso = nuevoId === null ? null : this.cursos.find(c => c.id === nuevoId) ?? null;
    this.pendiente = { tipo: 'curso', usuario, nuevoCurso };
  }

  cancelarCambio(): void {
    if (this.guardando) { return; }
    this.pendiente = null;
  }

  confirmarCambio(): void {
    const p = this.pendiente;
    if (!p) { return; }
    this.guardando = true;

    const peticion = p.tipo === 'rol'
      ? this.usuariosService.cambiarRol(p.usuario.id, p.nuevoRol)
      : this.usuariosService.cambiarCurso(p.usuario.id, p.nuevoCurso?.id ?? null);

    peticion.subscribe({
      next: (actualizado) => {
        this.guardando = false;
        this.pendiente = null;
        const u = p.usuario;

        if (p.tipo === 'rol') {
          u.rol = actualizado?.rol ?? p.nuevoRol;
          this.toast.ok(`${u.nombre} ahora es ${this.rolLabel[u.rol]}.`);
          if (u.id === this.miId) { this.auth.cargarUsuario().subscribe(); }
        } else {
          u.curso = actualizado?.curso ?? p.nuevoCurso;
          u.cursoId = u.curso?.id ?? null;
          this.ajustarContadores();
          this.toast.ok(u.curso
            ? `${u.nombre} ahora está en ${this.etiquetaCurso(u.curso)}.`
            : `${u.nombre} quedó sin curso.`);
        }

        // Con filtro por rol activo, el usuario que ya no coincide sale de la lista.
        if (this.filtroRol && u.rol !== this.filtroRol) {
          this.usuarios = this.usuarios.filter(x => x.id !== u.id);
        }
      },
      error: (err) => {
        this.guardando = false;
        this.pendiente = null;
        this.toast.errorHttp(err, p.tipo === 'rol' ? 'No se pudo cambiar el rol.' : 'No se pudo cambiar el curso.');
      },
    });
  }

  contar(rol: Rol): number {
    return this.usuarios.filter(u => u.rol === rol).length;
  }

  iniciales(nombre: string): string {
    return (nombre || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase();
  }

  /** Recarga los cursos para que el n.º de estudiantes quede al día. */
  private ajustarContadores(): void {
    this.cursosService.listar().subscribe({ next: lista => this.cursos = lista, error: () => {} });
  }
}

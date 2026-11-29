import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, debounceTime, distinctUntilChanged, switchMap, tap, catchError, of } from 'rxjs';

import { UsuariosService, Usuario } from '../../../services/usuarios.service';
import { AuthService, Rol } from '../../../guards/auth.service';
import { ConfirmDialogComponent } from '../../../shared/confirm-dialog/confirm-dialog.component';
import { ROLES, ROL_BADGE, ROL_LABEL } from '../../../shared/roles';

interface CambioPendiente {
  usuario: Usuario;
  nuevoRol: Rol;
}

@Component({
  selector: 'app-usuarios',
  standalone: true,
  imports: [CommonModule, FormsModule, ConfirmDialogComponent],
  templateUrl: './usuarios.component.html',
})
export class UsuariosComponent implements OnInit {
  private usuariosService = inject(UsuariosService);
  private auth = inject(AuthService);
  private destroyRef = inject(DestroyRef);

  readonly roles = ROLES;
  readonly rolLabel = ROL_LABEL;
  readonly rolBadge = ROL_BADGE;
  readonly miId = Number(this.auth.getUserId());

  usuarios: Usuario[] = [];
  busqueda = '';
  filtroRol: Rol | '' = '';
  cargando = false;
  errorCarga = '';

  pendiente: CambioPendiente | null = null;
  guardando = false;

  toast: { tipo: 'ok' | 'error'; texto: string } | null = null;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;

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

  /** El select no cambia el rol de inmediato: se revierte y se pide confirmación. */
  pedirCambio(usuario: Usuario, select: HTMLSelectElement): void {
    const nuevoRol = select.value as Rol;
    select.value = usuario.rol;
    if (nuevoRol === usuario.rol) { return; }
    this.pendiente = { usuario, nuevoRol };
  }

  cancelarCambio(): void {
    if (this.guardando) { return; }
    this.pendiente = null;
  }

  confirmarCambio(): void {
    if (!this.pendiente) { return; }
    const { usuario, nuevoRol } = this.pendiente;
    this.guardando = true;

    this.usuariosService.cambiarRol(usuario.id, nuevoRol).subscribe({
      next: (actualizado) => {
        this.guardando = false;
        this.pendiente = null;
        usuario.rol = actualizado?.rol ?? nuevoRol;
        // Con filtro por rol activo, el usuario que ya no coincide sale de la lista.
        if (this.filtroRol && usuario.rol !== this.filtroRol) {
          this.usuarios = this.usuarios.filter(u => u.id !== usuario.id);
        }
        this.mostrarToast('ok', `${usuario.nombre} ahora es ${this.rolLabel[usuario.rol]}.`);
      },
      error: (err: HttpErrorResponse) => {
        this.guardando = false;
        this.pendiente = null;
        const msg = err.error?.message;
        this.mostrarToast('error', (Array.isArray(msg) ? msg.join(', ') : msg) || 'No se pudo cambiar el rol.');
      },
    });
  }

  contar(rol: Rol): number {
    return this.usuarios.filter(u => u.rol === rol).length;
  }

  iniciales(nombre: string): string {
    return (nombre || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase();
  }

  private mostrarToast(tipo: 'ok' | 'error', texto: string): void {
    this.toast = { tipo, texto };
    if (this.toastTimer) { clearTimeout(this.toastTimer); }
    this.toastTimer = setTimeout(() => this.toast = null, 4000);
  }
}

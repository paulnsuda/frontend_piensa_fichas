import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { switchMap } from 'rxjs';

import { AuthService } from '../../guards/auth.service';
import { CursosService, CursoDisponible } from '../../services/cursos.service';
import { ConfirmDialogComponent } from '../../shared/confirm-dialog/confirm-dialog.component';
import { ToastService } from '../../shared/toast/toast.service';

@Component({
  selector: 'app-elegir-curso',
  standalone: true,
  imports: [CommonModule, ConfirmDialogComponent],
  templateUrl: './elegir-curso.component.html',
})
export class ElegirCursoComponent implements OnInit {
  private auth = inject(AuthService);
  private cursosService = inject(CursosService);
  private toast = inject(ToastService);
  private router = inject(Router);

  readonly nombre = this.auth.nombre;

  cursos: CursoDisponible[] = [];
  cargando = true;
  errorCarga = '';

  elegido: CursoDisponible | null = null;
  inscribiendo = false;

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.cargando = true;
    this.errorCarga = '';
    this.cursosService.disponibles().subscribe({
      next: lista => { this.cursos = lista; this.cargando = false; },
      error: () => { this.cargando = false; this.errorCarga = 'No se pudo cargar la lista de cursos.'; },
    });
  }

  elegir(curso: CursoDisponible): void {
    this.elegido = curso;
  }

  cancelar(): void {
    if (!this.inscribiendo) { this.elegido = null; }
  }

  confirmar(): void {
    const curso = this.elegido;
    if (!curso) { return; }
    this.inscribiendo = true;

    this.cursosService.inscribirme(curso.id).pipe(
      switchMap(() => this.auth.cargarUsuario()),
    ).subscribe({
      next: () => {
        this.inscribiendo = false;
        this.elegido = null;
        this.toast.ok(`Te inscribiste en ${curso.nombre} · ${curso.paralelo}.`);
        this.router.navigate(['/home']);
      },
      error: (err: HttpErrorResponse) => {
        this.inscribiendo = false;
        this.elegido = null;
        if (err.status === 409) {
          // Ya tenía curso (p. ej. lo asignó el admin): refrescamos y seguimos.
          this.auth.cargarUsuario().subscribe(() => this.router.navigate(['/home']));
          this.toast.info('Ya tienes un curso asignado.');
          return;
        }
        this.toast.errorHttp(err, 'No se pudo completar la inscripción.');
        if (err.status === 404) { this.cargar(); }
      },
    });
  }

  logout(): void {
    this.auth.logout();
  }
}

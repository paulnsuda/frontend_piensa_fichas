import { Component, HostListener, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, NgForm } from '@angular/forms';

import { CursosService, Curso, CursoPayload } from '../../../services/cursos.service';
import { UsuariosService, Usuario } from '../../../services/usuarios.service';
import { ConfirmDialogComponent } from '../../../shared/confirm-dialog/confirm-dialog.component';
import { ToastService } from '../../../shared/toast/toast.service';

interface FormCurso {
  nombre: string;
  paralelo: string;
  periodo: string;
  profesorId: number | null;
  activo: boolean;
}

@Component({
  selector: 'app-cursos',
  standalone: true,
  imports: [CommonModule, FormsModule, ConfirmDialogComponent],
  templateUrl: './cursos.component.html',
})
export class CursosComponent implements OnInit {
  private cursosService = inject(CursosService);
  private usuariosService = inject(UsuariosService);
  private toast = inject(ToastService);

  /** Formato del backend: AAAA-N (ej. 2026-2). */
  readonly patronPeriodo = '^\\d{4}-\\d{1,2}$';

  cursos: Curso[] = [];
  profesores: Usuario[] = [];
  cargando = false;
  errorCarga = '';

  // Modal crear/editar
  modalAbierto = false;
  editando: Curso | null = null;
  form: FormCurso = this.formVacio();
  guardando = false;

  // Eliminar
  aEliminar: Curso | null = null;
  eliminando = false;

  ngOnInit(): void {
    this.cargar();
    this.usuariosService.listar({ rol: 'profesor' }).subscribe({
      next: lista => this.profesores = lista,
      error: () => this.toast.error('No se pudo cargar la lista de profesores.'),
    });
  }

  cargar(): void {
    this.cargando = true;
    this.errorCarga = '';
    this.cursosService.listar().subscribe({
      next: lista => { this.cursos = lista; this.cargando = false; },
      error: () => { this.cargando = false; this.errorCarga = 'No se pudo cargar la lista de cursos.'; },
    });
  }

  /** Profesores del select; incluye al profesor actual del curso aunque ya no tenga ese rol. */
  get opcionesProfesor(): { id: number; nombre: string; email: string }[] {
    const lista = this.profesores.map(p => ({ id: p.id, nombre: p.nombre, email: p.email }));
    const actual = this.editando?.profesor;
    if (actual && !lista.some(p => p.id === actual.id)) {
      lista.unshift({ ...actual, nombre: `${actual.nombre} (ya no es profesor)` });
    }
    return lista;
  }

  nuevo(): void {
    this.editando = null;
    this.form = this.formVacio();
    this.modalAbierto = true;
  }

  editar(curso: Curso): void {
    this.editando = curso;
    this.form = {
      nombre: curso.nombre,
      paralelo: curso.paralelo,
      periodo: curso.periodo,
      profesorId: curso.profesor?.id ?? null,
      activo: curso.activo,
    };
    this.modalAbierto = true;
  }

  cerrarModal(): void {
    if (this.guardando) { return; }
    this.modalAbierto = false;
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.modalAbierto) { this.cerrarModal(); }
  }

  guardar(f: NgForm): void {
    if (f.invalid || this.form.profesorId === null) {
      f.control.markAllAsTouched();
      return;
    }

    const dto: CursoPayload = {
      nombre: this.form.nombre.trim(),
      paralelo: this.form.paralelo.trim(),
      periodo: this.form.periodo.trim(),
      profesorId: Number(this.form.profesorId),
      activo: this.form.activo,
    };

    this.guardando = true;
    const peticion = this.editando
      ? this.cursosService.actualizar(this.editando.id, dto)
      : this.cursosService.crear(dto);

    peticion.subscribe({
      next: (curso) => {
        this.guardando = false;
        this.modalAbierto = false;
        if (this.editando) {
          this.cursos = this.cursos.map(c => c.id === curso.id ? curso : c);
          this.toast.ok(`Curso "${curso.nombre}" actualizado.`);
        } else {
          this.cursos = [curso, ...this.cursos];
          this.toast.ok(`Curso "${curso.nombre}" creado.`);
        }
        this.editando = null;
      },
      error: (err) => {
        this.guardando = false;
        this.toast.errorHttp(err, 'No se pudo guardar el curso.');
      },
    });
  }

  pedirEliminar(curso: Curso): void {
    this.aEliminar = curso;
  }

  cancelarEliminar(): void {
    if (!this.eliminando) { this.aEliminar = null; }
  }

  confirmarEliminar(): void {
    const curso = this.aEliminar;
    if (!curso) { return; }
    this.eliminando = true;

    this.cursosService.eliminar(curso.id).subscribe({
      next: (res) => {
        this.eliminando = false;
        this.aEliminar = null;
        if (res.eliminado) {
          this.cursos = this.cursos.filter(c => c.id !== curso.id);
          this.toast.ok(res.mensaje || 'Curso eliminado.');
        } else {
          // Con estudiantes inscritos el backend solo lo desactiva.
          curso.activo = false;
          this.toast.info(res.mensaje || 'El curso tiene estudiantes; se marcó como inactivo.');
        }
      },
      error: (err) => {
        this.eliminando = false;
        this.aEliminar = null;
        this.toast.errorHttp(err, 'No se pudo eliminar el curso.');
      },
    });
  }

  private formVacio(): FormCurso {
    return { nombre: '', paralelo: '', periodo: '', profesorId: null, activo: true };
  }
}

import { Component, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { AuthService } from '../guards/auth.service';
import { ROL_BADGE, ROL_LABEL } from '../shared/roles';

interface EnlaceMenu {
  ruta: string;
  texto: string;
}

@Component({
  selector: 'app-layout',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './layout.component.html'
})
export class LayoutComponent {
  private auth = inject(AuthService);

  menuAbierto = false;

  // Todo sale del signal del usuario (/auth/me), no del JWT.
  readonly rol = this.auth.rol;
  readonly nombre = this.auth.nombre;

  readonly rolLabel = computed(() => {
    const r = this.rol();
    return r ? ROL_LABEL[r] : '';
  });

  readonly rolClass = computed(() => {
    const r = this.rol();
    return r ? ROL_BADGE[r] : '';
  });

  /** Curso del estudiante, p. ej. "Gastronomía I · A". */
  readonly cursoTexto = computed(() => {
    const c = this.auth.esEstudiante() ? this.auth.curso() : null;
    return c ? `${c.nombre} · ${c.paralelo}` : '';
  });

  readonly cursoTitulo = computed(() => {
    const c = this.auth.curso();
    return c ? `${c.nombre} · Paralelo ${c.paralelo} · ${c.periodo}` : '';
  });

  readonly enlaces = computed<EnlaceMenu[]>(() => {
    const lista: EnlaceMenu[] = [
      { ruta: '/home', texto: 'Inicio' },
      { ruta: '/ingredientes', texto: 'Ingredientes' },
      { ruta: '/listar-recetas', texto: 'Fichas' },
    ];
    if (this.auth.esEstudiante()) {
      lista.push({ ruta: '/mis-practicas', texto: 'Prácticas' });
      lista.push({ ruta: '/mis-fichas', texto: 'Mis fichas' });
      lista.push({ ruta: '/mis-ingredientes', texto: 'Mis ingredientes' });
    }
    if (this.auth.esProfesor()) {
      lista.push({ ruta: '/mis-cursos', texto: 'Mis cursos' });
      lista.push({ ruta: '/practicas', texto: 'Prácticas' });
      lista.push({ ruta: '/subfichas', texto: 'Subfichas' });
      lista.push({ ruta: '/catalogo', texto: 'Catálogo' });
    }
    if (this.auth.esAdmin()) {
      lista.push({ ruta: '/admin/cursos', texto: 'Cursos' });
      lista.push({ ruta: '/admin/usuarios', texto: 'Usuarios' });
    }
    return lista;
  });

  logout() {
    this.auth.logout();
  }
}

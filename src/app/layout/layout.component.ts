import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { AuthService, Rol } from '../guards/auth.service';
import { ROL_BADGE, ROL_LABEL } from '../shared/roles';

@Component({
  selector: 'app-layout',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './layout.component.html'
})
export class LayoutComponent implements OnInit {
  private authService = inject(AuthService);

  rol: Rol | null = null;
  nombre = '';
  esAdmin = false;
  menuAbierto = false;

  ngOnInit() {
    this.rol = this.authService.getUserRole();
    this.nombre = this.authService.getNombre();
    this.esAdmin = this.authService.isAdmin();
  }

  /** Texto legible del rol para el badge. */
  get rolLabel(): string {
    return this.rol ? (ROL_LABEL[this.rol] ?? this.rol) : '';
  }

  /** Colores del badge según el rol. */
  get rolClass(): string {
    return this.rol ? (ROL_BADGE[this.rol] ?? 'bg-slate-100 text-slate-700 border-slate-200') : '';
  }

  logout() {
    this.authService.logout();
  }
}

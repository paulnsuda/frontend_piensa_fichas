import { Routes } from '@angular/router';
import { authGuard } from './guards/auth.guard';
import { roleGuard } from './guards/role.guard';

export const routes: Routes = [
  // ======================================
  // RUTAS PÚBLICAS
  // ======================================
  {
    path: 'login',
    loadComponent: () => import('./pages/login/login.component').then(m => m.LoginComponent),
    title: 'Login'
  },
  {
    path: 'unauthorized',
    loadComponent: () => import('./pages/unauthorized/unauthorized.component').then(m => m.UnauthorizedComponent),
    title: 'Acceso denegado'
  },

  // ======================================
  // RUTAS PROTEGIDAS (LAYOUT PRINCIPAL)
  // ======================================
  {
    path: '',
    loadComponent: () => import('./layout/layout.component').then(m => m.LayoutComponent),
    canActivate: [authGuard], // Protege todas las rutas hijas.
    children: [
      {
        path: '',
        redirectTo: 'home',
        pathMatch: 'full'
      },
      {
        path: 'home',
        loadComponent: () => import('./pages/home/home.component').then(m => m.HomeComponent),
        title: 'Inicio'
      },
      {
        path: 'ingredientes',
        loadComponent: () => import('./pages/ingredientes/ingredientes.component').then(m => m.IngredientesComponent),
        title: 'Ingredientes'
      },
      {
        path: 'recetas',
        loadComponent: () => import('./pages/recetas/recetas.component').then(m => m.RecetasComponent),
        title: 'Crear Receta'
      },
      {
        path: 'recetas/editar/:id',
        loadComponent: () => import('./pages/recetas/recetas.component').then(m => m.RecetasComponent),
        title: 'Editar Receta'
      },
      {
        path: 'ver-ficha/:id',
        loadComponent: () => import('./pages/ver-ficha/ver-ficha.component').then(m => m.VerFichaComponent),
        title: 'Ficha Técnica'
      },
      {
        path: 'listar-recetas',
        loadComponent: () => import('./pages/listar/listar-recetas.component').then(m => m.ListarRecetasComponent),
        title: 'Listar Recetas'
      },
      {
        path: 'admin/usuarios',
        loadComponent: () => import('./pages/admin/usuarios/usuarios.component').then(m => m.UsuariosComponent),
        canActivate: [roleGuard('admin')],
        title: 'Usuarios'
      }
    ]
  },

  // ======================================
  // MANEJO DE RUTAS NO ENCONTRADAS / REFRESH
  // ======================================
  /**
   * Captura cualquier ruta no definida (comodín '**').
   * Al refrescar la página en producción, redirige automáticamente al Home.
   */
  { path: '**', redirectTo: 'home' }
];
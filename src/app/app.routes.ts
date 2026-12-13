import { Routes } from '@angular/router';
import { authGuard } from './guards/auth.guard';
import { roleGuard } from './guards/role.guard';
import { cursoGuard, sinCursoGuard } from './guards/curso.guard';
import { cambiosPendientesGuard } from './guards/cambios-pendientes.guard';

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
  {
    // Estudiante sin curso: elige uno antes de usar la app (fuera del layout).
    path: 'elegir-curso',
    loadComponent: () => import('./pages/elegir-curso/elegir-curso.component').then(m => m.ElegirCursoComponent),
    canActivate: [authGuard, sinCursoGuard],
    title: 'Elegir curso'
  },

  // ======================================
  // RUTAS PROTEGIDAS (LAYOUT PRINCIPAL)
  // ======================================
  {
    path: '',
    loadComponent: () => import('./layout/layout.component').then(m => m.LayoutComponent),
    canActivate: [authGuard],        // Exige sesión.
    canActivateChild: [cursoGuard],  // Estudiante sin curso → /elegir-curso (en cada navegación).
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
        path: 'catalogo',
        loadComponent: () => import('./pages/catalogo/catalogo.component').then(m => m.CatalogoComponent),
        canActivate: [roleGuard('profesor')],
        title: 'Catálogo de ingredientes'
      },
      {
        path: 'mis-ingredientes',
        loadComponent: () => import('./pages/mis-ingredientes/mis-ingredientes.component').then(m => m.MisIngredientesComponent),
        canActivate: [roleGuard('estudiante')],
        title: 'Mis ingredientes'
      },
      {
        path: 'subfichas',
        loadComponent: () => import('./pages/subfichas/subfichas.component').then(m => m.SubfichasComponent),
        canActivate: [roleGuard('profesor')],
        title: 'Subfichas'
      },
      {
        path: 'practicas',
        loadComponent: () => import('./pages/practicas/practicas.component').then(m => m.PracticasComponent),
        canActivate: [roleGuard('profesor')],
        title: 'Prácticas'
      },
      {
        path: 'practicas/nueva',
        loadComponent: () => import('./pages/practicas/practica-form.component').then(m => m.PracticaFormComponent),
        canActivate: [roleGuard('profesor')],
        title: 'Nueva práctica'
      },
      {
        path: 'practicas/:id/editar',
        loadComponent: () => import('./pages/practicas/practica-form.component').then(m => m.PracticaFormComponent),
        canActivate: [roleGuard('profesor')],
        title: 'Editar práctica'
      },
      {
        path: 'mis-practicas',
        loadComponent: () => import('./pages/mis-practicas/mis-practicas.component').then(m => m.MisPracticasComponent),
        canActivate: [roleGuard('estudiante')],
        title: 'Prácticas'
      },
      {
        path: 'mis-practicas/:id',
        loadComponent: () => import('./pages/mis-practicas/mis-practica-detalle.component').then(m => m.MisPracticaDetalleComponent),
        canActivate: [roleGuard('estudiante')],
        title: 'Práctica'
      },
      {
        path: 'mis-fichas',
        loadComponent: () => import('./pages/mis-fichas/mis-fichas.component').then(m => m.MisFichasComponent),
        canActivate: [roleGuard('estudiante')],
        title: 'Mis fichas'
      },
      {
        path: 'mis-fichas/:id',
        loadComponent: () => import('./pages/mis-fichas/ficha-editor.component').then(m => m.FichaEditorComponent),
        canActivate: [roleGuard('estudiante')],
        canDeactivate: [cambiosPendientesGuard],
        title: 'Ficha'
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
      },
      {
        path: 'admin/cursos',
        loadComponent: () => import('./pages/admin/cursos/cursos.component').then(m => m.CursosComponent),
        canActivate: [roleGuard('admin')],
        title: 'Cursos'
      },
      {
        path: 'mis-cursos',
        loadComponent: () => import('./pages/mis-cursos/mis-cursos.component').then(m => m.MisCursosComponent),
        canActivate: [roleGuard('profesor')],
        title: 'Mis cursos'
      },
      {
        path: 'mis-cursos/:id',
        loadComponent: () => import('./pages/mis-cursos/mis-cursos.component').then(m => m.MisCursosComponent),
        canActivate: [roleGuard('profesor')],
        title: 'Estudiantes del curso'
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
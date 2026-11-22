import { Component } from '@angular/core';
import { RouterModule } from '@angular/router';

@Component({
  selector: 'app-unauthorized',
  standalone: true,
  imports: [RouterModule],
  template: `
    <div class="min-h-screen bg-slate-50 flex flex-col items-center justify-center px-4 text-center font-sans">
      <div class="h-20 w-20 bg-red-50 rounded-full flex items-center justify-center mb-6 ring-1 ring-red-200">
        <svg xmlns="http://www.w3.org/2000/svg" class="h-10 w-10 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
        </svg>
      </div>
      <h1 class="text-3xl font-extrabold text-slate-800 tracking-tight">Acceso denegado</h1>
      <p class="mt-2 text-slate-500 max-w-md">
        No tienes permisos para acceder a esta sección. Solo los profesores pueden ver esta página.
      </p>
      <a routerLink="/home"
         class="mt-8 py-3 px-6 rounded-xl text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 transition">
        Volver al inicio
      </a>
    </div>
  `
})
export class UnauthorizedComponent {}

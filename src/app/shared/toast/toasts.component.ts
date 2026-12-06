import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ToastService, ToastTipo } from './toast.service';

/** Contenedor global de toasts; va una sola vez en app.component.html. */
@Component({
  selector: 'app-toasts',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="fixed bottom-6 right-6 left-6 sm:left-auto z-[110] flex flex-col gap-2 items-stretch sm:items-end pointer-events-none" aria-live="polite">
      <div *ngFor="let t of toastService.toasts(); trackBy: porId" role="status"
           class="pointer-events-auto max-w-sm px-4 py-3 rounded-xl shadow-lg text-sm font-medium border flex items-start gap-3"
           [ngClass]="clases[t.tipo]">
        <span class="flex-1">{{ t.texto }}</span>
        <button type="button" (click)="toastService.cerrar(t.id)" class="opacity-60 hover:opacity-100 leading-none text-base" aria-label="Cerrar aviso">×</button>
      </div>
    </div>
  `
})
export class ToastsComponent {
  readonly toastService = inject(ToastService);
  readonly clases: Record<ToastTipo, string> = {
    ok: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    error: 'bg-red-50 text-red-700 border-red-200',
    info: 'bg-sky-50 text-sky-800 border-sky-200',
  };
  porId = (_: number, t: { id: number }) => t.id;
}

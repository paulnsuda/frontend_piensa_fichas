import { Component, EventEmitter, HostListener, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';

/** Diálogo de confirmación reutilizable (reemplaza al confirm() nativo). */
@Component({
  selector: 'app-confirm-dialog',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div *ngIf="abierto" class="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div class="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" (click)="!procesando && cancelar.emit()"></div>

      <div role="dialog" aria-modal="true" [attr.aria-labelledby]="'confirm-title'"
           class="relative w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-100 p-6">
        <h3 id="confirm-title" class="text-lg font-bold text-slate-800">{{ titulo }}</h3>
        <div class="mt-2 text-sm text-slate-600 leading-relaxed">
          <ng-content></ng-content>
        </div>

        <div class="mt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
          <button type="button" (click)="cancelar.emit()" [disabled]="procesando"
                  class="px-4 py-2.5 rounded-xl text-sm font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition disabled:opacity-50">
            {{ textoCancelar }}
          </button>
          <button type="button" (click)="confirmar.emit()" [disabled]="procesando"
                  class="px-4 py-2.5 rounded-xl text-sm font-bold text-white bg-teal-600 hover:bg-teal-700 transition disabled:opacity-50">
            {{ procesando ? 'Guardando…' : textoConfirmar }}
          </button>
        </div>
      </div>
    </div>
  `
})
export class ConfirmDialogComponent {
  @Input() abierto = false;
  @Input() titulo = '¿Confirmar acción?';
  @Input() textoConfirmar = 'Confirmar';
  @Input() textoCancelar = 'Cancelar';
  @Input() procesando = false;

  @Output() confirmar = new EventEmitter<void>();
  @Output() cancelar = new EventEmitter<void>();

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.abierto && !this.procesando) { this.cancelar.emit(); }
  }
}

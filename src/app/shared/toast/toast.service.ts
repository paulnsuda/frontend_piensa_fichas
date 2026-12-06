import { Injectable, signal } from '@angular/core';

export type ToastTipo = 'ok' | 'error' | 'info';

export interface Toast {
  id: number;
  tipo: ToastTipo;
  texto: string;
}

/** Avisos no bloqueantes (reemplaza a alert()). Se muestran en <app-toasts>. */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private seq = 0;
  readonly toasts = signal<Toast[]>([]);

  ok(texto: string): void { this.mostrar('ok', texto); }
  error(texto: string): void { this.mostrar('error', texto, 6000); }
  info(texto: string): void { this.mostrar('info', texto); }

  /** Muestra el mensaje de un HttpErrorResponse de NestJS (string o lista de validación). */
  errorHttp(err: any, porDefecto: string): void {
    const msg = err?.error?.message;
    this.error((Array.isArray(msg) ? msg.join(', ') : msg) || porDefecto);
  }

  cerrar(id: number): void {
    this.toasts.update(lista => lista.filter(t => t.id !== id));
  }

  private mostrar(tipo: ToastTipo, texto: string, ms = 4000): void {
    const id = ++this.seq;
    this.toasts.update(lista => [...lista, { id, tipo, texto }]);
    setTimeout(() => this.cerrar(id), ms);
  }
}

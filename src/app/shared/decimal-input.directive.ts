import { Directive, ElementRef, HostListener, Input, forwardRef, inject } from '@angular/core';
import {
  AbstractControl,
  ControlValueAccessor,
  NG_VALIDATORS,
  NG_VALUE_ACCESSOR,
  ValidationErrors,
  Validator,
} from '@angular/forms';

import { formatearDecimal, parseDecimal } from './decimal';

const PERMITIDO = /[0-9.,]/;

/**
 * Campo decimal que acepta coma o punto, sin depender del idioma del navegador.
 * Uso: `<input type="text" inputmode="decimal" appDecimal [decimales]="4" formControlName="...">`.
 * - El control recibe un número, `null` (vacío) o `NaN` (texto inválido → error `{ decimal: true }`).
 * - No reformatea lo que el usuario está escribiendo; solo formatea los valores que llegan del modelo.
 * - Bloquea caracteres que no sean dígitos, coma o punto (teclado y pegado).
 * Sin formControl también sirve: solo filtra teclas y pegado.
 */
@Directive({
  selector: 'input[appDecimal]',
  standalone: true,
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => DecimalInputDirective), multi: true },
    { provide: NG_VALIDATORS, useExisting: forwardRef(() => DecimalInputDirective), multi: true },
  ],
})
export class DecimalInputDirective implements ControlValueAccessor, Validator {
  @Input() decimales = 4;

  private el = inject<ElementRef<HTMLInputElement>>(ElementRef).nativeElement;
  private onChange: (v: number | null) => void = () => {};
  private onTouched: () => void = () => {};

  // --- ControlValueAccessor ---

  writeValue(valor: number | null): void {
    this.el.value = formatearDecimal(valor, this.decimales);
  }

  registerOnChange(fn: (v: number | null) => void): void { this.onChange = fn; }
  registerOnTouched(fn: () => void): void { this.onTouched = fn; }

  setDisabledState(disabled: boolean): void {
    this.el.disabled = disabled;
  }

  // --- Validator ---

  validate(control: AbstractControl): ValidationErrors | null {
    return typeof control.value === 'number' && Number.isNaN(control.value) ? { decimal: true } : null;
  }

  // --- Eventos ---

  @HostListener('input')
  onInput(): void {
    const v = parseDecimal(this.el.value, this.decimales);
    this.onChange(v === undefined ? NaN : v);
  }

  @HostListener('blur')
  onBlur(): void {
    this.onTouched();
  }

  @HostListener('keydown', ['$event'])
  onKeydown(e: KeyboardEvent): void {
    // Atajos (copiar, pegar, deshacer…) y teclas con nombre (Backspace, Delete, flechas, Tab, Enter, Escape…)
    if (e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) { return; }
    if (!PERMITIDO.test(e.key)) { e.preventDefault(); }
  }

  /** Teclados móviles (que no informan la tecla en keydown). */
  @HostListener('beforeinput', ['$event'])
  onBeforeInput(e: InputEvent): void {
    if (e.inputType === 'insertText' && e.data && ![...e.data].every(c => PERMITIDO.test(c))) {
      e.preventDefault();
    }
  }

  @HostListener('paste', ['$event'])
  onPaste(e: ClipboardEvent): void {
    const texto = e.clipboardData?.getData('text') ?? '';
    const limpio = [...texto].filter(c => PERMITIDO.test(c)).join('');
    if (limpio === texto) { return; }
    e.preventDefault();
    const inicio = this.el.selectionStart ?? this.el.value.length;
    const fin = this.el.selectionEnd ?? inicio;
    this.el.setRangeText(limpio, inicio, fin, 'end');
    this.el.dispatchEvent(new Event('input', { bubbles: true }));
  }
}

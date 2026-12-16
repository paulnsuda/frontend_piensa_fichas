/**
 * Números decimales escritos por el usuario: se acepta coma O punto como separador
 * (0,01 y 0.01 son lo mismo), sin depender del idioma del navegador.
 */

const PATRON_DECIMAL = /^\d*([.,]\d*)?$/;

/**
 * Texto → número.
 * - Vacío (o solo espacios) → `null`.
 * - Inválido → `undefined`: separadores de miles, signos, letras, espacios internos,
 *   más de un separador, solo un separador, o más de `maxDecimales` decimales.
 */
export function parseDecimal(texto: string, maxDecimales = 4): number | null | undefined {
  const t = (texto ?? '').trim();
  if (t === '') { return null; }
  if (!PATRON_DECIMAL.test(t)) { return undefined; }

  const normal = t.replace(',', '.');
  const [entera, decimales = ''] = normal.split('.');
  if (entera === '' && decimales === '') { return undefined; } // solo "," o "."
  if (decimales.length > maxDecimales) { return undefined; }

  const n = Number(normal);
  return Number.isFinite(n) ? n : undefined;
}

/** Número → texto con punto, hasta `maxDecimales` decimales y sin ceros sobrantes. null → "". */
export function formatearDecimal(valor: number | null | undefined, maxDecimales = 4): string {
  if (valor === null || valor === undefined || (valor as unknown) === '') { return ''; }
  const n = Number(valor);
  if (!Number.isFinite(n)) { return ''; }
  const texto = n.toFixed(maxDecimales);
  return texto.includes('.') ? texto.replace(/\.?0+$/, '') : texto;
}

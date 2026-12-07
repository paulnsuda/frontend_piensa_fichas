/*
 * Copia de backend src/costeo/costeo.service.ts. Si cambia una fórmula, cambiar en los dos.
 * Al guardar manda el backend.
 *
 * Fórmulas de CLAUDE.md §4. Funciones puras y sin redondeo: redondear solo al mostrar.
 * `redondear` es copia exacta de backend src/costeo/redondear.util.ts.
 */

/** Tolerancia para que neto + desperdicio + subproducto cuadre con el bruto (kg). */
export const TOLERANCIA_PESOS_KG = 0.001;

export interface PesosPrueba {
  pesoBruto: number;
  pesoNeto: number;
  pesoDesperdicio: number;
  pesoSubproducto: number;
}

export interface DatosPrueba extends PesosPrueba {
  precioKg: number;
}

export interface CalculoPrueba {
  rendimiento: number | null;
  factorCorreccion: number | null;
  costoKgFinal: number | null;
  netoEquivalente: number | null;
  desperdicioEquivalente: number | null;
  subproductoEquivalente: number | null;
}

export interface LineaCosteo {
  cantidadKg: number;
  costoKgFinal: number;
  factorCorreccion: number;
}

export interface DatosFicha {
  lineas: LineaCosteo[];
  tamanoPorcionKg: number;
  multiplicadorPvp: number;
}

export interface CalculoFicha {
  lineas: { subtotal: number; gramajeBrutoComprar: number }[];
  costoReceta: number;
  pesoTotal: number;
  numPorciones: number | null;
  costoPorcion: number | null;
  pvp: number | null;
  costoKgElaboracion: number | null;
}

export function calcularPrueba(p: DatosPrueba): CalculoPrueba {
  const { precioKg, pesoBruto, pesoNeto, pesoDesperdicio, pesoSubproducto } =
    p;
  const brutoValido = pesoBruto > 0;
  const netoValido = pesoNeto > 0;

  return {
    rendimiento: brutoValido ? (pesoNeto / pesoBruto) * 100 : null,
    factorCorreccion: netoValido ? pesoBruto / pesoNeto : null,
    costoKgFinal: netoValido
      ? (precioKg * pesoBruto - pesoSubproducto * precioKg) / pesoNeto
      : null,
    netoEquivalente: brutoValido ? pesoNeto / pesoBruto : null,
    desperdicioEquivalente: brutoValido ? pesoDesperdicio / pesoBruto : null,
    subproductoEquivalente: brutoValido ? pesoSubproducto / pesoBruto : null,
  };
}

export function validarPesos(p: PesosPrueba): string[] {
  const errores: string[] = [];
  if (!(p.pesoBruto > 0)) errores.push('El peso bruto debe ser mayor que 0');
  if (!(p.pesoNeto > 0)) errores.push('El peso neto debe ser mayor que 0');
  if (!(p.pesoDesperdicio >= 0)) {
    errores.push('El peso de desperdicio no puede ser negativo');
  }
  if (!(p.pesoSubproducto >= 0)) {
    errores.push('El peso de subproducto no puede ser negativo');
  }

  const suma = p.pesoNeto + p.pesoDesperdicio + p.pesoSubproducto;
  if (!(Math.abs(suma - p.pesoBruto) <= TOLERANCIA_PESOS_KG)) {
    errores.push(
      `Neto + desperdicio + subproducto (${redondear(suma, 4)}) debe ser igual al peso bruto (${redondear(p.pesoBruto, 4)})`,
    );
  }
  return errores;
}

export function calcularFicha(f: DatosFicha): CalculoFicha {
  const lineas = f.lineas.map((l) => ({
    subtotal: l.cantidadKg * l.costoKgFinal,
    gramajeBrutoComprar: l.cantidadKg * l.factorCorreccion,
  }));

  const costoReceta = lineas.reduce((s, l) => s + l.subtotal, 0);
  const pesoTotal = f.lineas.reduce((s, l) => s + l.cantidadKg, 0);

  const hayPeso = pesoTotal > 0;
  const hayPorcion = f.tamanoPorcionKg > 0;

  const numPorciones =
    hayPeso && hayPorcion ? pesoTotal / f.tamanoPorcionKg : null;
  const costoPorcion =
    numPorciones !== null ? costoReceta / numPorciones : null;
  const pvp = costoPorcion !== null ? costoPorcion * f.multiplicadorPvp : null;

  return {
    lineas,
    costoReceta,
    pesoTotal,
    numPorciones,
    costoPorcion,
    pvp,
    costoKgElaboracion: hayPeso ? costoReceta / pesoTotal : null,
  };
}

/**
 * Redondea solo para MOSTRAR (montos a 2, cantidades/pesos hasta 4).
 * Los cálculos internos nunca se redondean.
 *
 * Redondeo "half away from zero" (negativos simétricos) que funciona con
 * cualquier número finito, incluidos los muy pequeños o grandes que JavaScript
 * escribe en notación exponencial (1e-7, 1e21).
 *
 * Para que 1.005 → 1.01 (en binario 1.005 es 1.00499999…), se compensa el error
 * de representación con un margen relativo de unos pocos ULP antes de redondear.
 */
export function redondear(valor: number, decimales: number): number;
export function redondear(
  valor: number | null,
  decimales: number,
): number | null;
export function redondear(
  valor: number | null,
  decimales: number,
): number | null {
  if (valor === null || !Number.isFinite(valor)) return null;
  if (valor === 0) return 0;

  const d = Math.max(0, Math.trunc(decimales));
  const factor = 10 ** d;
  const absoluto = Math.abs(valor);
  const escalado = absoluto * factor;

  // Ya no hay decimales que redondear en este rango (o el factor desborda)
  if (!Number.isFinite(escalado) || escalado >= Number.MAX_SAFE_INTEGER) {
    return valor;
  }

  // Margen relativo: corrige 1.005 * 100 = 100.49999999999999 → 100.5
  const corregido = escalado * (1 + 4 * Number.EPSILON);
  const resultado = Math.round(corregido) / factor;

  // Sin -0
  return resultado === 0 ? 0 : Math.sign(valor) * resultado;
}

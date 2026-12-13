export type GrupoIngrediente =
  | 'carnicos'
  | 'lacteos'
  | 'pescados_mariscos'
  | 'frutas'
  | 'hortalizas'
  | 'abarrotes'
  | 'otros';

export type UnidadMedida = 'kg' | 'L';

export const GRUPOS_INGREDIENTE: { value: GrupoIngrediente; label: string }[] = [
  { value: 'carnicos', label: 'Cárnicos' },
  { value: 'lacteos', label: 'Lácteos' },
  { value: 'pescados_mariscos', label: 'Pescados y mariscos' },
  { value: 'frutas', label: 'Frutas' },
  { value: 'hortalizas', label: 'Hortalizas' },
  { value: 'abarrotes', label: 'Abarrotes' },
  { value: 'otros', label: 'Otros' },
];

export const GRUPO_LABEL: Record<GrupoIngrediente, string> = Object.fromEntries(
  GRUPOS_INGREDIENTE.map(g => [g.value, g.label]),
) as Record<GrupoIngrediente, string>;

export const UNIDADES: UnidadMedida[] = ['kg', 'L'];

/** Ingrediente del catálogo tal como viene dentro de subfichas y prácticas. */
export interface IngredienteResumen {
  id: number;
  nombre: string;
  grupo: GrupoIngrediente;
  unidad: UnidadMedida;
  activo: boolean;
}

/** Agrupa ingredientes en el orden de GRUPOS_INGREDIENTE; omite grupos vacíos. */
export function agruparPorGrupo<T extends { grupo: GrupoIngrediente }>(
  lista: T[],
): { grupo: GrupoIngrediente; label: string; items: T[] }[] {
  const porGrupo = new Map<GrupoIngrediente, T[]>();
  for (const i of lista) {
    const items = porGrupo.get(i.grupo) ?? [];
    items.push(i);
    porGrupo.set(i.grupo, items);
  }
  return GRUPOS_INGREDIENTE
    .filter(g => porGrupo.has(g.value))
    .map(g => ({ grupo: g.value, label: g.label, items: porGrupo.get(g.value)! }));
}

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

export type TipoPlato =
  | 'plato_fuerte'
  | 'degustacion'
  | 'entrada'
  | 'sopa'
  | 'ensalada'
  | 'postre'
  | 'guarnicion'
  | 'salsa'
  | 'aderezo'
  | 'proteina'
  | 'decoracion'
  | 'bebida'
  | 'otros';

export const TIPOS_PLATO: { value: TipoPlato; label: string }[] = [
  { value: 'plato_fuerte', label: 'Plato fuerte' },
  { value: 'degustacion', label: 'Degustación' },
  { value: 'entrada', label: 'Entrada' },
  { value: 'sopa', label: 'Sopa' },
  { value: 'ensalada', label: 'Ensalada' },
  { value: 'postre', label: 'Postre' },
  { value: 'guarnicion', label: 'Guarnición' },
  { value: 'salsa', label: 'Salsa' },
  { value: 'aderezo', label: 'Aderezo' },
  { value: 'proteina', label: 'Proteína' },
  { value: 'decoracion', label: 'Decoración' },
  { value: 'bebida', label: 'Bebida' },
  { value: 'otros', label: 'Otros' },
];

export const TIPO_PLATO_LABEL: Record<TipoPlato, string> = Object.fromEntries(
  TIPOS_PLATO.map(t => [t.value, t.label]),
) as Record<TipoPlato, string>;

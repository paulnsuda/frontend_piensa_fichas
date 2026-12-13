/** Helpers de la fecha límite de las prácticas (timestamptz en el backend). */

const MIN = 60 * 1000;
const HORA = 60 * MIN;
const DIA = 24 * HORA;

const dos = (n: number) => String(n).padStart(2, '0');

/** ISO (UTC) → "YYYY-MM-DDTHH:mm" en hora local, para <input type="datetime-local">. */
export function aInputLocal(iso: string | Date | null | undefined): string {
  if (!iso) { return ''; }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) { return ''; }
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}T${dos(d.getHours())}:${dos(d.getMinutes())}`;
}

/** Valor de un datetime-local (hora local del navegador) → ISO en UTC. */
export function desdeInputLocal(valor: string): string {
  return new Date(valor).toISOString();
}

const FORMATO = new Intl.DateTimeFormat('es-EC', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

/** "lun 15 dic 2026, 23:59" */
export function formatearFechaLimite(iso: string | Date | null | undefined): string {
  if (!iso) { return ''; }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) { return ''; }
  const p = Object.fromEntries(FORMATO.formatToParts(d).map(x => [x.type, x.value]));
  const limpio = (s: string | undefined) => (s ?? '').replace('.', '');
  return `${limpio(p['weekday'])} ${p['day']} ${limpio(p['month'])} ${p['year']}, ${p['hour']}:${p['minute']}`;
}

function cantidad(ms: number): string {
  if (ms >= DIA) {
    const n = Math.floor(ms / DIA);
    return `${n} ${n === 1 ? 'día' : 'días'}`;
  }
  if (ms >= HORA) {
    const n = Math.floor(ms / HORA);
    return `${n} ${n === 1 ? 'hora' : 'horas'}`;
  }
  const n = Math.max(1, Math.floor(ms / MIN));
  return `${n} ${n === 1 ? 'minuto' : 'minutos'}`;
}

/** "Vence en 3 días", "Vence en 5 horas", "Vencida hace 2 días". */
export function tiempoRestante(iso: string | Date | null | undefined, ahora = Date.now()): string {
  if (!iso) { return ''; }
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) { return ''; }
  const diff = t - ahora;
  return diff > 0 ? `Vence en ${cantidad(diff)}` : `Vencida hace ${cantidad(-diff)}`;
}

export type UrgenciaFecha = 'holgada' | 'proxima' | 'vencida';

/** holgada: faltan más de 2 días · proxima: menos de 2 días · vencida. */
export function urgencia(iso: string | Date | null | undefined, ahora = Date.now()): UrgenciaFecha {
  const diff = new Date(iso ?? 0).getTime() - ahora;
  if (!(diff > 0)) { return 'vencida'; }
  return diff > 2 * DIA ? 'holgada' : 'proxima';
}

/** Badge Tailwind por urgencia: verde, ámbar o rojo. */
export const URGENCIA_CLASES: Record<UrgenciaFecha, string> = {
  holgada: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  proxima: 'bg-amber-50 text-amber-700 border-amber-200',
  vencida: 'bg-red-50 text-red-700 border-red-200',
};

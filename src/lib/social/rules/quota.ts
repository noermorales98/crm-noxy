// Cuota de almacenamiento y umbrales de aviso (T004). Pura.
export type Threshold = 70 | 85 | 95;
export const THRESHOLDS: Threshold[] = [70, 85, 95];
/** Un aviso vigente se reinicia cuando el uso baja al menos esta cantidad de puntos por debajo de su umbral. */
export const CLEAR_MARGIN_POINTS = 5;

/** Bytes en uso: solo los archivos que aún existen (sin `deletedAt`). */
export function usage(rows: { bytes: number; deletedAt: Date | null }[]): number {
  let total = 0;
  for (const row of rows) if (row.deletedAt === null) total += row.bytes;
  return total;
}

/** `true` si añadir `add` bytes rebasaría el tope; llegar exactamente al tope sí cabe. */
export function wouldExceed(used: number, add: number, max: number): boolean {
  return used + add > max;
}

/** Umbrales cruzados hacia arriba entre `prevPct` y `newPct` que aún no tienen aviso vigente. */
export function crossedThresholds(prevPct: number, newPct: number, active: Threshold[]): Threshold[] {
  return THRESHOLDS.filter((t) => prevPct < t && newPct >= t && !active.includes(t));
}

/** Avisos vigentes que deben reiniciarse porque el uso bajó `CLEAR_MARGIN_POINTS` o más por debajo de su umbral. */
export function thresholdsToClear(pct: number, active: Threshold[]): Threshold[] {
  return active.filter((t) => pct <= t - CLEAR_MARGIN_POINTS);
}

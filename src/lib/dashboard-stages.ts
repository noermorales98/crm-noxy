// Qué etapas muestra el widget «Deals por etapa». Puro: sin red ni base de datos.

/** Filas mínimas que muestra el widget aunque casi no haya información. */
export const MIN_STAGE_ROWS = 5;

/**
 * Solo las etapas que tienen deals. Si son menos de `min`, se completan con las siguientes etapas (vacías) en el orden del
 * pipeline hasta llegar a `min`, para que el widget nunca quede casi vacío; si el CRM tiene menos etapas, salen todas.
 * El resultado conserva el orden original.
 */
export function pickStageRows<T extends { count: number }>(stages: T[], min: number = MIN_STAGE_ROWS): T[] {
  const withDeals = stages.filter((s) => s.count > 0);
  const missing = Math.max(0, min - withDeals.length);
  if (missing === 0) return withDeals;
  const fill = new Set(stages.filter((s) => s.count <= 0).slice(0, missing));
  return stages.filter((s) => s.count > 0 || fill.has(s));
}

/**
 * Ancho (0–100) de la barra de cada etapa. Por valor si todo el dinero está en una sola moneda; si hay varias, por número
 * de deals, porque comparar importes de monedas distintas sería el mismo error que sumarlos.
 */
export function stageBarWidths(stages: { count: number; value: Record<string, number> }[]): number[] {
  const currencies = new Set(stages.flatMap((s) => Object.keys(s.value).filter((c) => s.value[c] !== 0)));
  // Con una sola moneda se mide su importe (aunque una etapa traiga además una moneda en 0); si no, el número de deals.
  const [only] = currencies.size === 1 ? [...currencies] : [undefined];
  const measure = (s: { count: number; value: Record<string, number> }) => Math.max(0, only ? (s.value[only] ?? 0) : s.count);
  const max = Math.max(0, ...stages.map(measure));
  // Un valor real nunca se redondea a una barra vacía: mínimo 2%.
  return stages.map((s) => {
    const m = measure(s);
    return m > 0 && max > 0 ? Math.max(2, Math.round((m / max) * 100)) : 0;
  });
}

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

type StageMoney = { count: number; value: Record<string, number> };

/** La única moneda con dinero en las etapas, o undefined si hay varias o ninguna (una moneda en 0 no cuenta). */
function onlyCurrency(stages: StageMoney[]): string | undefined {
  const currencies = new Set(stages.flatMap((s) => Object.keys(s.value).filter((c) => s.value[c] !== 0)));
  return currencies.size === 1 ? [...currencies][0] : undefined;
}

/** Qué mide la barra, dicho en pantalla: sin esto, un importe junto a una barra de conteo parece un error (crítica F5). */
export function stageBarLabel(stages: StageMoney[]): string {
  const only = onlyCurrency(stages);
  return only ? `Barras: importe en ${only}` : "Barras: número de deals";
}

/**
 * Ancho (0–100) de la barra de cada etapa. Por valor si todo el dinero está en una sola moneda; si hay varias, por número
 * de deals, porque comparar importes de monedas distintas sería el mismo error que sumarlos.
 */
export function stageBarWidths(stages: StageMoney[]): number[] {
  // Con una sola moneda se mide su importe; si no, el número de deals.
  const only = onlyCurrency(stages);
  const measure = (s: StageMoney) => Math.max(0, only ? (s.value[only] ?? 0) : s.count);
  const max = Math.max(0, ...stages.map(measure));
  // Un valor real nunca se redondea a una barra vacía: mínimo 2%.
  return stages.map((s) => {
    const m = measure(s);
    return m > 0 && max > 0 ? Math.max(2, Math.round((m / max) * 100)) : 0;
  });
}

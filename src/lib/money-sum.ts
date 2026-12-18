export type CurrencyGroup = { currency: string; _sum: { value: number | null } };

/** Filas de `groupBy(currency)` con `_sum.value` → total por moneda. Una suma nula cuenta como 0. */
export function moneyByCurrency(rows: CurrencyGroup[]): Record<string, number> {
  const byCurrency: Record<string, number> = {};
  for (const row of rows) byCurrency[row.currency] = (byCurrency[row.currency] ?? 0) + (row._sum.value ?? 0);
  return byCurrency;
}

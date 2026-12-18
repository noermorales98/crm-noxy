export type CurrencyGroup = { currency: string; _sum: { value: number | null } };

/** Filas de `groupBy(currency)` con `_sum.value` → total por moneda. Una suma nula cuenta como 0. */
export function moneyByCurrency(rows: CurrencyGroup[]): Record<string, number> {
  const byCurrency: Record<string, number> = {};
  for (const row of rows) byCurrency[row.currency] = (byCurrency[row.currency] ?? 0) + (row._sum.value ?? 0);
  return byCurrency;
}

/** Importes con su moneda → total por moneda. Un importe nulo cuenta como 0. */
export function sumMoney(rows: { currency: string; amount: number | null }[]): Record<string, number> {
  const byCurrency: Record<string, number> = {};
  for (const row of rows) byCurrency[row.currency] = (byCurrency[row.currency] ?? 0) + (row.amount ?? 0);
  return byCurrency;
}

export type StageGroupRow = { stageId: string; currency: string; count: number; value: number | null };

/** Filas de `groupBy([stageId, currency])` → por etapa, el número de deals y el valor por moneda. */
export function mergeStageGroups(rows: StageGroupRow[]): Map<string, { count: number; value: Record<string, number> }> {
  const byStage = new Map<string, { count: number; value: Record<string, number> }>();
  for (const row of rows) {
    const entry = byStage.get(row.stageId) ?? { count: 0, value: {} };
    entry.count += row.count;
    entry.value[row.currency] = (entry.value[row.currency] ?? 0) + (row.value ?? 0);
    byStage.set(row.stageId, entry);
  }
  return byStage;
}

export type PendingClient = {
  currency: string;
  monthlyFee: number;
  currentPayment: { status: string; amount: number; currency: string } | null;
};

/**
 * Lo que está por cobrar, por moneda: los pagos de deals pendientes y los clientes activos que este mes no han pagado.
 * Si el cliente tiene un pago del mes se cuenta su importe y su moneda; si no, la mensualidad en la moneda del cliente.
 */
export function pendingMoney(
  dealGroups: { currency: string; amount: number | null }[],
  clients: PendingClient[],
): Record<string, number> {
  const clientRows = clients
    .filter((c) => c.currentPayment?.status !== "RECIBIDO")
    .map((c) => (c.currentPayment ? { currency: c.currentPayment.currency, amount: c.currentPayment.amount } : { currency: c.currency, amount: c.monthlyFee }));
  return sumMoney([...dealGroups, ...clientRows]);
}

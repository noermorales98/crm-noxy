/** Importe con su moneda: «$1,500 MXN». Hasta 2 decimales, sin ceros sobrantes. */
export function formatMoney(amount: number, currency: string): string {
  return `$${amount.toLocaleString("es-MX", { maximumFractionDigits: 2 })} ${currency}`;
}

/**
 * «$68,000 MXN · $1,550 USD»: una cifra por moneda, nunca sumadas entre sí (no hay tipo de cambio que las junte).
 * Las monedas en cero no se listan; sin nada, «$0». Orden alfabético por moneda para que no salte entre cargas.
 */
export function formatMoneyMap(money: Record<string, number> | undefined): string {
  const parts = Object.entries(money ?? {})
    .filter(([, amount]) => amount !== 0)
    .sort(([a], [b]) => a.localeCompare(b));
  return parts.length ? parts.map(([currency, amount]) => formatMoney(amount, currency)).join(" · ") : "$0";
}

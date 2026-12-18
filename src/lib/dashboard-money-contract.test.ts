import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// dashboardData.ts importa prisma y los widgets importan UI que el runner de node no resuelve: contrato sobre el código fuente.
const data = readFileSync(new URL("./dashboardData.ts", import.meta.url), "utf8");
const widgets = readFileSync(new URL("./dashboardWidgets.tsx", import.meta.url), "utf8");
const tabs = readFileSync(new URL("./dashboardTabs.tsx", import.meta.url), "utf8");

function fetcher(name: string): string {
  const start = data.indexOf(`\n  ${name}: async`);
  assert.notEqual(start, -1, `no existe el fetcher ${name}`);
  return data.slice(start, data.indexOf("\n  },\n", start));
}

test("#6 los totales de dinero son mapas por moneda, no un número", () => {
  assert.match(data, /pendingPaymentsValue\?: Money;/);
  assert.match(data, /mrr: Money;/);
  assert.match(data, /interface DealsByStageEntry \{[^}]*value: Money;/);
});

test("#6 pagos por cobrar y MRR suman cada moneda por separado", () => {
  const pending = fetcher("pendingPaymentsValue");
  assert.match(pending, /payment\.groupBy\(\{\s*by: \["currency"\]/);
  assert.match(pending, /pendingMoney\(/);
  assert.match(fetcher("clientPaymentStats"), /sumMoney\(clients\.map\(\(c\) => \(\{ currency: c\.currency, amount: c\.monthlyFee \}\)\)\)/);
});

test("#6 las etapas se agrupan por etapa y moneda", () => {
  assert.match(fetcher("dealsByStage"), /by: \["stageId", "currency"\]/);
  assert.match(fetcher("dealsByStage"), /mergeStageGroups\(/);
  // Cada pago de cliente aporta su propia moneda.
  assert.match(data, /payments: \{ where: \{ month, year \}, select: \{ id: true, amount: true, currency: true,/);
});

test("#6 ninguna cifra de dinero de Inicio se formatea en dólares fijos", () => {
  assert.doesNotMatch(widgets, /formatCurrency/);
  assert.doesNotMatch(tabs, /formatCurrency/);
  assert.match(widgets, /formatMoneyMap\(d\.pendingPaymentsValue\)/);
  assert.match(widgets, /formatMoneyMap\(d\.clientPaymentStats\?\.mrr\)/);
  assert.match(widgets, /stageBarWidths\(stages\)/);
  assert.match(tabs, /formatMoney\(deal\.value \?\? 0, deal\.currency\)/);
  assert.match(tabs, /formatMoney\(p\.amount, p\.currency\)/);
});

test("#21 un solo formateador de dinero en los widgets", () => {
  assert.doesNotMatch(widgets, /const fmtMoney =/);
  assert.doesNotMatch(widgets, /function moneyText/);
});

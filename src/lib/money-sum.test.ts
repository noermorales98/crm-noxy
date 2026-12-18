import assert from "node:assert/strict";
import test from "node:test";
import { moneyByCurrency } from "./money-sum.ts";

test("agrupa por moneda y suma", () => {
  assert.deepEqual(
    moneyByCurrency([
      { currency: "USD", _sum: { value: 1000 } },
      { currency: "MXN", _sum: { value: 25000.5 } },
    ]),
    { USD: 1000, MXN: 25000.5 },
  );
});

test("una suma nula cuenta como 0, no como NaN", () => {
  assert.deepEqual(moneyByCurrency([{ currency: "USD", _sum: { value: null } }]), { USD: 0 });
});

test("sin filas, objeto vacío", () => {
  assert.deepEqual(moneyByCurrency([]), {});
});

test("la misma moneda repetida se acumula", () => {
  assert.deepEqual(
    moneyByCurrency([
      { currency: "USD", _sum: { value: 10 } },
      { currency: "USD", _sum: { value: 5 } },
    ]),
    { USD: 15 },
  );
});

import { sumMoney } from "./money-sum.ts";

test("sumMoney acumula importes por moneda y trata null como 0", () => {
  assert.deepEqual(
    sumMoney([
      { currency: "MXN", amount: 100 },
      { currency: "USD", amount: 5 },
      { currency: "MXN", amount: 50.5 },
      { currency: "USD", amount: null },
    ]),
    { MXN: 150.5, USD: 5 },
  );
  assert.deepEqual(sumMoney([]), {});
});

import { mergeStageGroups, pendingMoney } from "./money-sum.ts";

test("mergeStageGroups suma los deals de una etapa y deja el valor por moneda", () => {
  const m = mergeStageGroups([
    { stageId: "a", currency: "MXN", count: 2, value: 100 },
    { stageId: "a", currency: "USD", count: 1, value: null },
    { stageId: "b", currency: "USD", count: 3, value: 30 },
  ]);
  assert.deepEqual(m.get("a"), { count: 3, value: { MXN: 100, USD: 0 } });
  assert.deepEqual(m.get("b"), { count: 3, value: { USD: 30 } });
  assert.equal(m.get("c"), undefined);
});

test("pendingMoney: pagos de deals pendientes más clientes sin cobrar este mes, cada uno en su moneda", () => {
  const out = pendingMoney(
    [{ currency: "MXN", amount: 500 }],
    [
      { currency: "USD", monthlyFee: 800, currentPayment: null },
      { currency: "USD", monthlyFee: 300, currentPayment: { status: "RECIBIDO", amount: 300, currency: "USD" } },
      { currency: "USD", monthlyFee: 100, currentPayment: { status: "PENDIENTE", amount: 120, currency: "MXN" } },
    ],
  );
  // El cliente cobrado no cuenta; el pago pendiente usa SU importe y SU moneda; sin pago, la mensualidad del cliente.
  assert.deepEqual(out, { MXN: 620, USD: 800 });
});

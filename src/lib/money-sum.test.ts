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

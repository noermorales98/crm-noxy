import assert from "node:assert/strict";
import test from "node:test";
import { formatMoney, formatMoneyMap } from "./money-format.ts";

test("un importe con su moneda, sin decimales sobrantes", () => {
  assert.equal(formatMoney(1500, "MXN"), "$1,500 MXN");
  assert.equal(formatMoney(1234.5, "USD"), "$1,234.5 USD");
  assert.equal(formatMoney(0, "USD"), "$0 USD");
});

test("un mapa por moneda se muestra una cifra por moneda, nunca sumadas", () => {
  assert.equal(formatMoneyMap({ MXN: 68000, USD: 1550 }), "$68,000 MXN · $1,550 USD");
});

test("las monedas en cero no se listan; sin nada, $0", () => {
  assert.equal(formatMoneyMap({ MXN: 0, USD: 20 }), "$20 USD");
  assert.equal(formatMoneyMap({ MXN: 0 }), "$0");
  assert.equal(formatMoneyMap({}), "$0");
  assert.equal(formatMoneyMap(undefined), "$0");
});

test("el orden es estable (alfabético por moneda) para que la cifra no salte entre cargas", () => {
  assert.equal(formatMoneyMap({ USD: 1, MXN: 2 }), "$2 MXN · $1 USD");
});

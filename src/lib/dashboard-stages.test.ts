import assert from "node:assert/strict";
import test from "node:test";
import { MIN_STAGE_ROWS, pickStageRows } from "./dashboard-stages.ts";

const stage = (id: string, count: number) => ({ id, count });
const ids = (rows: { id: string }[]) => rows.map((r) => r.id).join(",");

test("el mínimo es 5", () => assert.equal(MIN_STAGE_ROWS, 5));

test("con 5 o más etapas con deals, solo salen esas", () => {
  const stages = [stage("a", 1), stage("b", 0), stage("c", 2), stage("d", 3), stage("e", 1), stage("f", 4), stage("g", 0)];
  assert.equal(ids(pickStageRows(stages)), "a,c,d,e,f");
});

test("con menos de 5 se completan con las siguientes etapas vacías, sin cambiar el orden", () => {
  const stages = [stage("a", 0), stage("b", 2), stage("c", 0), stage("d", 0), stage("e", 1), stage("f", 0), stage("g", 0)];
  assert.equal(ids(pickStageRows(stages)), "a,b,c,d,e");
});

test("sin ningún deal salen las primeras 5 etapas", () => {
  const stages = ["a", "b", "c", "d", "e", "f", "g"].map((id) => stage(id, 0));
  assert.equal(ids(pickStageRows(stages)), "a,b,c,d,e");
});

test("si el CRM tiene menos de 5 etapas, salen todas", () => {
  assert.equal(ids(pickStageRows([stage("a", 0), stage("b", 3)])), "a,b");
  assert.deepEqual(pickStageRows([]), []);
});

import { stageBarWidths } from "./dashboard-stages.ts";

test("barras por valor cuando hay una sola moneda (la mayor llega al 100%)", () => {
  const w = stageBarWidths([
    { count: 1, value: { USD: 100 } },
    { count: 3, value: { USD: 400 } },
    { count: 0, value: {} },
  ]);
  assert.deepEqual(w, [25, 100, 0]);
});

test("con varias monedas la barra va por número de deals, no por importes mezclados", () => {
  const w = stageBarWidths([
    { count: 1, value: { MXN: 68000 } },
    { count: 4, value: { USD: 20 } },
  ]);
  assert.deepEqual(w, [25, 100]);
});

test("sin deals todas las barras a 0, sin dividir entre cero", () => {
  assert.deepEqual(stageBarWidths([{ count: 0, value: {} }, { count: 0, value: {} }]), [0, 0]);
});

test("una etapa con una moneda en cero y otra con importe no vacía la barra", () => {
  const w = stageBarWidths([
    { count: 2, value: { USD: 0, MXN: 100 } },
    { count: 1, value: { MXN: 50 } },
  ]);
  assert.deepEqual(w, [100, 50]);
});

test("un importe pequeño pero real nunca se redondea a una barra vacía", () => {
  const w = stageBarWidths([
    { count: 1, value: { USD: 1 } },
    { count: 1, value: { USD: 1000 } },
  ]);
  assert.ok(w[0] > 0);
  assert.equal(w[1], 100);
});

test("un valor negativo no da un ancho negativo", () => {
  assert.deepEqual(stageBarWidths([{ count: 1, value: { USD: -5 } }, { count: 1, value: { USD: 10 } }]), [0, 100]);
});

import { stageBarLabel } from "./dashboard-stages.ts";
test("F5 la barra dice qué mide: el importe con una sola moneda, el número de deals con varias o ninguna", () => {
  assert.equal(stageBarLabel([{ count: 1, value: { MXN: 100, USD: 0 } }]), "Barras: importe en MXN");
  assert.equal(stageBarLabel([{ count: 1, value: { MXN: 100 } }, { count: 1, value: { USD: 5 } }]), "Barras: número de deals");
  assert.equal(stageBarLabel([{ count: 2, value: {} }]), "Barras: número de deals");
});

import assert from "node:assert/strict";
import test from "node:test";
import { axisTicks, isNumericColumn, lineSegments, visibleLabels } from "./assistant-chart-math.ts";

test("el eje empieza en cero, cubre el máximo y usa pasos redondos", () => {
  assert.deepEqual(axisTicks(9), [0, 5, 10]);
  for (const max of [1, 3, 7, 12, 99, 1234, 87_500, 0.3]) {
    const t = axisTicks(max);
    assert.equal(t[0], 0);
    assert.ok(t[t.length - 1] >= max && t.length <= 5, `${max}: ${t}`);
  }
  for (const bad of [0, -5, NaN, Infinity]) assert.deepEqual(axisTicks(bad), [0, 1]);
});

test("un mes sin dato corta la línea en vez de bajar a cero", () => {
  assert.deepEqual(lineSegments([{ x: 0, y: 1 }, { x: 1, y: 2 }, { x: 2, y: null }, { x: 3, y: 4 }, { x: 4, y: 5 }]), ["M0.0,1.0L1.0,2.0", "M3.0,4.0L4.0,5.0"]);
  assert.deepEqual(lineSegments([{ x: 0, y: null }, { x: 1, y: 2 }]), []);
});

test("en poco ancho se saltan etiquetas, pero la última siempre se ve", () => {
  assert.equal(visibleLabels(6, 600).size, 6);
  const few = visibleLabels(6, 150);
  assert.ok(few.has(5) && few.size <= 3);
  assert.ok(visibleLabels(6, 0).has(5));
});

test("solo las columnas de cantidades se alinean a la derecha", () => {
  const rows = [["Ana", "$1,200 MXN", "45 %", "12"], ["Luis", "—", "3%", ""], ["Eva", "$90", "100 %", "1,000"]];
  assert.deepEqual([0, 1, 2, 3].map((c) => isNumericColumn(rows, c)), [false, true, true, true]);
  assert.equal(isNumericColumn([["2026-12-01"], ["12 dic"]], 0), false);
  assert.equal(isNumericColumn([], 0), false);
  assert.equal(isNumericColumn([[""]], 0), false);
});

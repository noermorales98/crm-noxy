import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error node --test carga el .ts directo
import { barGeometry, compact, lineGeometry, niceTicks } from "./chart-geometry.ts";

const box = { w: 300, h: 100, left: 40, right: 10, top: 10, bottom: 20 };

test("marcas redondas que cubren el rango", () => {
  const t = niceTicks(0, 97);
  assert.equal(t[0], 0);
  assert.ok(t[t.length - 1] >= 97);
  assert.ok(t.every((v: number) => Number.isInteger(v)));
  assert.deepEqual(niceTicks(5, 5), [4, 5, 6]);
});
test("compacta miles y millones", () => {
  assert.deepEqual([compact(950), compact(1200), compact(25_000), compact(2_500_000)], ["950", "1.2 k", "25 k", "2.5 M"]);
});
test("líneas: el valor mayor queda arriba y el último punto se reporta", () => {
  const g = lineGeometry([{ key: "ig", points: [{ day: "2026-11-01", value: 10 }, { day: "2026-11-03", value: 30 }] }], box);
  assert.ok(g);
  const [a, b] = g.lines[0].points;
  assert.ok(b.y < a.y);
  assert.equal(g.lines[0].last.value, 30);
  assert.ok(a.x >= box.left && b.x <= box.w - box.right);
  assert.match(g.lines[0].d, /^M/);
});
test("un solo punto no se estira: queda en el centro", () => {
  const g = lineGeometry([{ key: "ig", points: [{ day: "2026-11-01", value: 7 }] }], box);
  assert.ok(g);
  assert.equal(g.lines[0].points.length, 1);
  assert.equal(g.lines[0].points[0].x, box.left + (box.w - box.left - box.right) / 2);
});
test("sin datos no hay geometría", () => {
  assert.equal(lineGeometry([], box), null);
  assert.equal(lineGeometry([{ key: "x", points: [] }], box), null);
  assert.equal(barGeometry([{ label: "a", value: null }], box), null);
});
test("base en cero: la marca inferior es 0", () => {
  const g = lineGeometry([{ key: "r", points: [{ day: "2026-11-01", value: 50 }, { day: "2026-11-02", value: 80 }] }], box, { zeroBased: true });
  assert.equal(g?.yTicks[0].value, 0);
});
test("barras: sin dato se omiten (no son una barra de 0) y la mayor ocupa el ancho", () => {
  const g = barGeometry([{ label: "Reel", value: 80 }, { label: "Foto", value: null }, { label: "Carrusel", value: 40 }], box);
  assert.ok(g);
  assert.deepEqual(g.map((b: { label: string }) => b.label), ["Reel", "Carrusel"]);
  assert.equal(g[0].w, box.w - box.left - box.right);
  assert.equal(g[1].w, (box.w - box.left - box.right) / 2);
});

test("base en cero con todo en 0: el eje no baja de 0", () => {
  const g = lineGeometry([{ key: "r", points: [{ day: "2026-11-01", value: 0 }, { day: "2026-11-02", value: 0 }] }], box, { zeroBased: true });
  assert.ok(g);
  assert.ok(g.yTicks.every((t: { value: number }) => t.value >= 0));
});

test("puntos desordenados se dibujan de izquierda a derecha y hay marcas de fecha en los extremos", () => {
  const g = lineGeometry([{ key: "ig", points: [{ day: "2026-11-03", value: 30 }, { day: "2026-11-01", value: 10 }] }], box);
  assert.ok(g);
  const xs = g.lines[0].points.map((p: { x: number }) => p.x);
  assert.ok(xs[0] < xs[1]);
  assert.deepEqual(g.xTicks.map((k: { label: string }) => k.label), ["01/11", "03/11"]);
});
test("barras: ancho mínimo de 2 para un valor pequeño y una sola barra de 0 no divide por cero", () => {
  const g = barGeometry([{ label: "a", value: 1 }, { label: "b", value: 1000 }], box);
  assert.ok(g && g[0].w >= 2);
  const z = barGeometry([{ label: "a", value: 0 }], box);
  assert.ok(z && Number.isFinite(z[0].w) && z[0].w >= 2);
});

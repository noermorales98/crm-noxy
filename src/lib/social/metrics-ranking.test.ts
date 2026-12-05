import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error node --test carga el .ts directo
import { cell, isSortKey, pct, rank } from "./metrics-ranking.ts";

const row = (id: string, o: Record<string, unknown> = {}) => ({ id, externalId: id, network: "INSTAGRAM", mediaType: "REEL", permalink: null, caption: null, thumbnailUrl: null, publishedAt: new Date("2026-11-01T00:00:00Z"), accountName: "x", contentItemId: null, views: null, reach: null, likes: null, comments: null, saves: null, shares: null, interactions: null, ...o });
const ids = (rows: { id: string }[]) => rows.map((r) => r.id);

test("ordena de mayor a menor y deja los sin dato al final (no como 0)", () => {
  const rows = [row("sin", { views: null }), row("bajo", { views: 5 }), row("alto", { views: 90 }), row("cero", { views: 0 })];
  assert.deepEqual(ids(rank(rows, "views")), ["alto", "bajo", "cero", "sin"]);
});
test("por interacción usa interacciones/alcance, y sin alcance va al final", () => {
  const rows = [row("a", { reach: 100, interactions: 5 }), row("b", { reach: 10, interactions: 4 }), row("c", { interactions: 50 })];
  assert.deepEqual(ids(rank(rows, "engagement")), ["b", "a", "c"]);
});
test("por fecha, la más reciente primero; el empate conserva el orden de entrada", () => {
  const rows = [row("viejo", { publishedAt: new Date("2026-01-01") }), row("nuevo", { publishedAt: new Date("2026-06-01") }), row("igual", { publishedAt: new Date("2026-06-01") })];
  assert.deepEqual(ids(rank(rows, "date")), ["nuevo", "igual", "viejo"]);
});
test("respeta el tope y no modifica la lista original", () => {
  const rows = [row("a", { views: 1 }), row("b", { views: 2 }), row("c", { views: 3 })];
  assert.deepEqual(ids(rank(rows, "views", 2)), ["c", "b"]);
  assert.deepEqual(ids(rows), ["a", "b", "c"]);
});
test("celdas: «—» para sin dato, el 0 real se muestra como 0", () => {
  assert.equal(cell(null), "—");
  assert.equal(cell(0), "0");
  assert.equal(pct(null), "—");
  assert.match(pct(5), /^5[.,]00 %$/);
});
test("solo se aceptan claves de orden conocidas", () => {
  assert.equal(isSortKey("views"), true);
  assert.equal(isSortKey("id; DROP"), false);
  assert.equal(isSortKey(undefined), false);
});

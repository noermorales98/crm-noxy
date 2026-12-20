import assert from "node:assert/strict";
import test from "node:test";
import { mergeWidgets, moveInGroup, reorderInGroup, splitWidgets } from "./dashboard-layout.ts";

const map = {
  a: { kind: "stat" as const },
  b: {},
  c: { kind: "stat" as const },
  d: {},
};

test("splitWidgets separa cifras y resto sin cambiar el orden relativo", () => {
  assert.deepEqual(splitWidgets(["d", "c", "b", "a"], map), { stats: ["c", "a"], others: ["d", "b"] });
});

test("splitWidgets descarta ids desconocidos", () => {
  assert.deepEqual(splitWidgets(["a", "zzz", "b"], map), { stats: ["a"], others: ["b"] });
});

test("splitWidgets sin cifras devuelve stats vacío", () => {
  assert.deepEqual(splitWidgets(["b", "d"], map), { stats: [], others: ["b", "d"] });
});

test("splitWidgets con lista vacía", () => {
  assert.deepEqual(splitWidgets([], map), { stats: [], others: [] });
});

test("mergeWidgets pone las cifras antes del resto", () => {
  assert.deepEqual(mergeWidgets(["c", "a"], ["d", "b"]), ["c", "a", "d", "b"]);
});

test("mergeWidgets sin cifras o sin resto", () => {
  assert.deepEqual(mergeWidgets([], ["b"]), ["b"]);
  assert.deepEqual(mergeWidgets(["a"], []), ["a"]);
});

test("split y merge son inversos para una lista con cifras primero", () => {
  const { stats, others } = splitWidgets(["a", "c", "b", "d"], map);
  assert.deepEqual(mergeWidgets(stats, others), ["a", "c", "b", "d"]);
});

test("reorderInGroup mueve una cifra solo entre cifras", () => {
  // cifras [a, c] → [c, a]; el resto [b, d] no cambia
  assert.deepEqual(reorderInGroup(["a", "b", "c", "d"], map, "stats", 0, 1), ["c", "a", "b", "d"]);
});

test("reorderInGroup mueve un widget solo entre widgets", () => {
  // resto [b, d] → [d, b]; las cifras [a, c] no cambian
  assert.deepEqual(reorderInGroup(["a", "b", "c", "d"], map, "others", 1, 0), ["a", "c", "d", "b"]);
});

test("reorderInGroup descarta ids desconocidos y usa índices del grupo", () => {
  // con un id huérfano delante, el índice 0 del grupo sigue siendo «b»
  assert.deepEqual(reorderInGroup(["zzz", "b", "a", "d"], map, "others", 0, 1), ["a", "d", "b"]);
});

test("reorderInGroup con índices fuera de rango no cambia nada salvo agrupar", () => {
  assert.deepEqual(reorderInGroup(["a", "b", "c"], map, "stats", 5, 0), ["a", "c", "b"]);
});

test("reorderInGroup con from igual a la longitud del grupo no inserta nada", () => {
  // cifras [a, c]: from=2 está fuera; no debe colarse `undefined` en la lista
  assert.deepEqual(reorderInGroup(["a", "b", "c"], map, "stats", 2, 0), ["a", "c", "b"]);
});

test("moveInGroup sube y baja un widget dentro de su grupo sin tocar el otro", () => {
  const ids = ["a", "b", "c", "d"]; // cifras a, c · resto b, d
  assert.deepEqual(moveInGroup(ids, map, "stats", 1, -1), ["c", "a", "b", "d"]);
  assert.deepEqual(moveInGroup(ids, map, "stats", 0, 1), ["c", "a", "b", "d"]);
  assert.deepEqual(moveInGroup(ids, map, "others", 1, -1), ["a", "c", "d", "b"]);
});

test("moveInGroup no hace nada en los extremos ni con índices fuera de rango", () => {
  const ids = ["a", "c", "b", "d"]; // ya con las cifras primero, como las pinta el panel
  assert.deepEqual(moveInGroup(ids, map, "stats", 0, -1), ids);
  assert.deepEqual(moveInGroup(ids, map, "others", 1, 1), ids);
  assert.deepEqual(moveInGroup(ids, map, "others", 7, -1), ids);
});

test("moveInGroup no modifica la lista original", () => {
  const ids = ["a", "b", "c", "d"];
  moveInGroup(ids, map, "stats", 1, -1);
  assert.deepEqual(ids, ["a", "b", "c", "d"]);
});

test("restoreAt repone un elemento quitado en su puesto original", async () => {
  const { restoreAt } = await import("./dashboard-layout.ts");
  assert.deepEqual(restoreAt(["a", "c"], "b", 1), ["a", "b", "c"]);
  assert.deepEqual(restoreAt(["b", "c"], "a", 0), ["a", "b", "c"]);
});

test("restoreAt acota el puesto a la lista actual y no duplica", async () => {
  const { restoreAt } = await import("./dashboard-layout.ts");
  assert.deepEqual(restoreAt(["a"], "z", 9), ["a", "z"]);
  assert.deepEqual(restoreAt(["a", "b"], "b", 0), ["a", "b"]);
  assert.deepEqual(restoreAt(["a", "b"], "z", -1), ["z", "a", "b"]);
});

test("restoreAt no muta la lista original", async () => {
  const { restoreAt } = await import("./dashboard-layout.ts");
  const list = ["a", "c"];
  restoreAt(list, "b", 1);
  assert.deepEqual(list, ["a", "c"]);
});

import { moveId } from "./dashboard-layout.ts";

test("moveId sube o baja un puesto y deja la lista igual en los extremos", () => {
  assert.deepEqual(moveId(["a", "b", "c"], 1, -1), ["b", "a", "c"]);
  assert.deepEqual(moveId(["a", "b", "c"], 1, 1), ["a", "c", "b"]);
  assert.deepEqual(moveId(["a", "b", "c"], 0, -1), ["a", "b", "c"]);
  assert.deepEqual(moveId(["a", "b", "c"], 2, 1), ["a", "b", "c"]);
});

test("moveId no modifica la lista original", () => {
  const ids = ["a", "b"];
  moveId(ids, 0, 1);
  assert.deepEqual(ids, ["a", "b"]);
});

// F24: cada fila de la rejilla de widgets queda llena; la tarjeta que precede a un hueco se estira.
import { widgetSpans } from "./dashboard-layout.ts";
test("F24 una sola tarjeta pequeña ocupa toda la fila (2 columnas y 4 desde xl)", () => {
  assert.deepEqual(widgetSpans(["sm"]), { base: [2], xl: [4] });
});
test("F24 tres pequeñas: la última se estira en la fila incompleta", () => {
  assert.deepEqual(widgetSpans(["sm", "sm", "sm"]), { base: [1, 1, 2], xl: [1, 1, 2] });
});
test("F24 una mediana que no cabe estira a la anterior para no dejar hueco", () => {
  assert.deepEqual(widgetSpans(["sm", "md", "sm"]), { base: [2, 2, 2], xl: [1, 2, 1] });
});
test("F24 una grande de ancho completo cierra la fila anterior", () => {
  assert.deepEqual(widgetSpans(["md", "sm", "lg", "sm"]), { base: [2, 2, 2, 2], xl: [2, 2, 4, 4] });
});
test("F24 sin tarjetas no hay reparto", () => {
  assert.deepEqual(widgetSpans([]), { base: [], xl: [] });
});

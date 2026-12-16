import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error: node --test carga el .ts directo
import { parseRecents, pushRecent, recentRootFor } from "./recent-visits.ts";

test("solo las rutas de detalle cuentan como recientes", () => {
  assert.equal(recentRootFor("/pipeline/abc123"), "/pipeline");
  assert.equal(recentRootFor("/contenido/clientes/xyz"), "/contenido/clientes");
  assert.equal(recentRootFor("/pipeline"), null);
  assert.equal(recentRootFor("/pipeline/historial"), null);
  assert.equal(recentRootFor("/cotizaciones/nueva"), null);
  assert.equal(recentRootFor("/forms/abc/editar"), null);
  assert.equal(recentRootFor("/tasks/abc"), null);
});

test("pushRecent pone la última arriba, sin repetir y con tope", () => {
  const a = { href: "/forms/a", label: "A", root: "/forms" };
  const b = { href: "/forms/b", label: "B", root: "/forms" };
  assert.deepEqual(pushRecent([a, b], { ...b, label: "B2" }), [{ ...b, label: "B2" }, a]);
  const many = Array.from({ length: 8 }, (_, i) => ({ href: `/kb/${i}`, label: `${i}`, root: "/kb" }));
  assert.equal(pushRecent(many, a).length, 5);
});

test("parseRecents ignora datos rotos", () => {
  assert.deepEqual(parseRecents("no-json"), []);
  assert.deepEqual(parseRecents('[{"href":1}]'), []);
  assert.deepEqual(parseRecents(null), []);
});

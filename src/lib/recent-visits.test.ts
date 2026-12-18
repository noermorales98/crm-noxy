import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error: node --test carga el .ts directo
import { parseRecents, pushRecent, recentRootFor, visibleRecents } from "./recent-visits.ts";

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
  const many = Array.from({ length: 12 }, (_, i) => ({ href: `/kb/${i}`, label: `${i}`, root: "/kb" }));
  assert.equal(pushRecent(many, a).length, 8);
});

test("parseRecents ignora datos rotos", () => {
  assert.deepEqual(parseRecents("no-json"), []);
  assert.deepEqual(parseRecents('[{"href":1}]'), []);
  assert.deepEqual(parseRecents(null), []);
});

test("Recientes enseña lo de otros modos: sin la pantalla abierta ni filas que ya están en el modo", () => {
  const list = [
    { href: "/contacts", label: "Contactos", root: "/contacts" },
    { href: "/pipeline", label: "Pipeline de ventas", root: "/pipeline" },
    { href: "/pipeline/abc", label: "Libro de Antonia", root: "/pipeline" },
    { href: "/assistant", label: "Asistente", root: "/assistant" },
    { href: "/tasks", label: "Tareas", root: "/tasks" },
    { href: "/kb", label: "Docs", root: "/kb" },
  ];
  const shown = visibleRecents(list, "/pipeline/abc", ["/pipeline", "/forms"]);
  assert.deepEqual(shown.map((v) => v.href), ["/contacts", "/assistant", "/tasks", "/kb"]);
  assert.equal(visibleRecents(list, "/", [], 2).length, 2);
});

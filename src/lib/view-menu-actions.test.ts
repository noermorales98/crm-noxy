import assert from "node:assert/strict";
import test from "node:test";
import { MAX_VIEWS } from "./dashboard-views.ts";
import { buildCreatePayload, maxViewsMessage, viewMenuActions } from "./view-menu-actions.ts";

test("una vista de partida con varias vistas ofrece renombrar, restaurar y borrar (borrar al final)", () => {
  assert.deepEqual(viewMenuActions({ preset: "ventas" }, 3), ["rename", "restore", "delete"]);
});

test("una vista propia no ofrece restaurar", () => {
  assert.deepEqual(viewMenuActions({ preset: null }, 3), ["rename", "delete"]);
});

test("con una sola vista no se ofrece borrar", () => {
  assert.deepEqual(viewMenuActions({ preset: null }, 1), ["rename"]);
  assert.deepEqual(viewMenuActions({ preset: "mi-dia" }, 1), ["rename", "restore"]);
});

test("buildCreatePayload recorta el nombre y respeta el punto de partida elegido", () => {
  assert.deepEqual(buildCreatePayload({ name: "  Norte \u202E", from: "ventas" }), { name: "Norte", from: "ventas" });
  assert.deepEqual(buildCreatePayload({ name: "A", from: "empty" }), { name: "A", from: "empty" });
  assert.deepEqual(buildCreatePayload({ name: "A", from: "mi-dia" }), { name: "A", from: "mi-dia" });
  assert.deepEqual(buildCreatePayload({ name: "A", from: "contenido" }), { name: "A", from: "contenido" });
});

test("maxViewsMessage usa MAX_VIEWS y no un número fijo", () => {
  assert.equal(maxViewsMessage(), `Llegaste al máximo de ${MAX_VIEWS} vistas. Borra una para crear otra.`);
});

test("F10 buildCreatePayload conserva copyOf solo cuando se pide una copia", () => {
  assert.deepEqual(buildCreatePayload({ name: "Copia de X", from: "empty", copyOf: "v1" }), { name: "Copia de X", from: "empty", copyOf: "v1" });
  assert.deepEqual(buildCreatePayload({ name: "Norte", from: "ventas" }), { name: "Norte", from: "ventas" });
});
test("F10 copyName propone «Copia de X» y se acorta para caber en el límite", async () => {
  const { copyName } = await import("./view-menu-actions.ts");
  assert.equal(copyName("Ventas"), "Copia de Ventas");
  assert.ok(copyName("x".repeat(30)).length <= 30);
});

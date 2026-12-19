import assert from "node:assert/strict";
import test from "node:test";
import { viewMenuActions } from "./view-menu-actions.ts";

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

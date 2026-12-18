import assert from "node:assert/strict";
import test from "node:test";
import { DRAG_INSTRUCTIONS, endMessage, moveMessage, startMessage, updateMessage } from "./dashboard-drag-messages.ts";

test("las instrucciones explican coger, mover, soltar y cancelar, en español", () => {
  assert.match(DRAG_INSTRUCTIONS, /espacio/i);
  assert.match(DRAG_INSTRUCTIONS, /flechas/i);
  assert.match(DRAG_INSTRUCTIONS, /escape/i);
  assert.doesNotMatch(DRAG_INSTRUCTIONS, /\b(press|space bar|lift|arrow keys)\b/i);
});

test("al coger se dice qué widget y su posición de N", () => {
  const m = startMessage("Pipeline activo", 0, 4);
  assert.match(m, /«Pipeline activo»/);
  assert.match(m, /posición 1 de 4/);
});

test("al mover se anuncia la nueva posición, base 1", () => {
  const m = updateMessage("Pipeline activo", 2, 4);
  assert.match(m, /«Pipeline activo»/);
  assert.match(m, /posición 3 de 4/);
});

test("al salirse de su grupo se explica que no se puede soltar ahí", () => {
  const m = updateMessage("Pipeline activo", null, 4);
  assert.match(m, /«Pipeline activo»/);
  assert.match(m, /grupo/);
  assert.doesNotMatch(m, /posición/);
});

test("al soltar en otra posición se dice dónde quedó", () => {
  const m = endMessage({ label: "Citas", from: 0, to: 2, total: 5, reason: "DROP" });
  assert.match(m, /soltado/i);
  assert.match(m, /posición 3 de 5/);
});

test("al soltar donde estaba se dice que no cambió", () => {
  const m = endMessage({ label: "Citas", from: 1, to: 1, total: 5, reason: "DROP" });
  assert.match(m, /sin cambios|misma posición|original/i);
  assert.match(m, /2 de 5/);
});

test("al soltar fuera del grupo no hay cambio", () => {
  const m = endMessage({ label: "Citas", from: 1, to: null, total: 5, reason: "DROP" });
  assert.match(m, /sin cambios|misma posición|original/i);
});

test("al cancelar se dice que vuelve a su posición", () => {
  const m = endMessage({ label: "Citas", from: 3, to: 0, total: 5, reason: "CANCEL" });
  assert.match(m, /cancelado/i);
  assert.match(m, /posición 4 de 5/);
});

test("moveMessage dice qué widget se movió y a qué posición, en base 1", () => {
  const m = moveMessage("Citas", 1, 5);
  assert.match(m, /Citas/);
  assert.match(m, /posición 2 de 5/);
  assert.match(m, /movido/);
});

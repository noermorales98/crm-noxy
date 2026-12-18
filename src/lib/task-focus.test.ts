import test from "node:test";
import assert from "node:assert/strict";
import { resolveTaskFocus } from "./task-focus.ts";

const tasks = [
  { id: "a", isCompleted: false, project: { id: "p1" } },
  { id: "b", isCompleted: true, project: null },
];

test("tarea pendiente -> pestaña pending", () => assert.equal(resolveTaskFocus(tasks, "a"), "pending"));
test("tarea completada -> pestaña completed", () => assert.equal(resolveTaskFocus(tasks, "b"), "completed"));
test("id desconocido o ausente -> null", () => {
  assert.equal(resolveTaskFocus(tasks, "zzz"), null);
  assert.equal(resolveTaskFocus(tasks, null), null);
  assert.equal(resolveTaskFocus(tasks, ""), null);
});
test("filtro de proyecto que la oculta -> null; que la incluye -> pestaña", () => {
  assert.equal(resolveTaskFocus(tasks, "a", "p2"), null);
  assert.equal(resolveTaskFocus(tasks, "a", "p1"), "pending");
  assert.equal(resolveTaskFocus(tasks, "b", "p1"), null);
});

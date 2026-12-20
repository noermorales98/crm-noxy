import assert from "node:assert/strict";
import test from "node:test";
import { deleteViewMessage } from "./dashboard-view-delete.ts";

const labelOf = (id: string) => `W-${id}`;

// F31: borrar una vista dice qué se pierde y cómo recuperarlo.
test("F31 nombra los widgets y las pestañas que se pierden", () => {
  const m = deleteViewMessage({ widgets: ["a", "b"], tabs: ["t1"], preset: null }, labelOf);
  assert.match(m, /2 widgets/);
  assert.match(m, /W-a/);
  assert.match(m, /W-b/);
  assert.match(m, /1 pestaña\b/);
  assert.match(m, /no se puede deshacer/i);
});
test("F31 una vista de partida dice cómo recrearla", () => {
  const m = deleteViewMessage({ widgets: ["a"], tabs: [], preset: "mi-dia" }, labelOf);
  assert.match(m, /punto de partida «Mi día»/);
  assert.match(m, /1 widget\b/);
  assert.doesNotMatch(m, /pestaña/);
});
test("F31 una vista propia dice que habría que agregar los widgets de nuevo", () => {
  const m = deleteViewMessage({ widgets: ["a"], tabs: [], preset: null }, labelOf);
  assert.match(m, /agregar de nuevo/);
});
test("F31 con muchos widgets nombra los primeros y cuenta el resto", () => {
  const m = deleteViewMessage({ widgets: ["a", "b", "c", "d", "e", "f"], tabs: [], preset: null }, labelOf);
  assert.match(m, /6 widgets/);
  assert.match(m, /W-d/);
  assert.doesNotMatch(m, /W-e/);
  assert.match(m, /y 2 más/);
});
test("F31 una vista vacía no inventa pérdidas", () => {
  const m = deleteViewMessage({ widgets: [], tabs: [], preset: null }, labelOf);
  assert.match(m, /vacía/);
  assert.doesNotMatch(m, /widgets/);
});

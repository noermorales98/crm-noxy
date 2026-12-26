import assert from "node:assert/strict";
import test from "node:test";
import { kbTreeDrop, kbTreeRows } from "./kb-tree-dnd.ts";

type Node = Parameters<typeof kbTreeRows>[0][number];
const node = (id: string, isFolder: boolean, children = 0): Node => ({ id, title: id, emoji: null, isFolder, _count: { children } });

// A (a1, B (b1), a2) · C cerrada con 3 · p · q
const inside: Record<string, Node[]> = { A: [node("a1", false), node("B", true, 1), node("a2", false)], B: [node("b1", false)], E: [] };
const root = [node("A", true, 3), node("C", true, 3), node("p", false), node("q", false)];
const childrenOf = (id: string) => inside[id] ?? null;
const open = new Set(["A", "B"]);
const rowsFor = (dragged: string) => kbTreeRows(root, childrenOf, (id) => open.has(id), dragged);
const onto = (dragged: string, id: string) => kbTreeDrop(rowsFor(dragged), dragged, { onto: id }, childrenOf);
/** Soltar justo debajo de `after` (`null`: lo primero). */
const below = (dragged: string, after: string | null) => {
  const rest = rowsFor(dragged).filter((row) => row.page.id !== dragged);
  return kbTreeDrop(rowsFor(dragged), dragged, { at: after === null ? 0 : rest.findIndex((row) => row.page.id === after) + 1 }, childrenOf);
};

test("el árbol sale como una sola lista y lo arrastrado recoge lo que tiene dentro", () => {
  assert.deepEqual(rowsFor("p").map((row) => `${row.depth}${row.page.id}`), ["0A", "1a1", "1B", "2b1", "1a2", "0C", "0p", "0q"]);
  assert.deepEqual(rowsFor("A").map((row) => row.page.id), ["A", "C", "p", "q"]);
});

test("soltar sobre una carpeta mete la página dentro, al final", () => {
  assert.deepEqual(onto("p", "A"), { parentId: "A", index: 3 });
  assert.deepEqual(onto("p", "C"), { parentId: "C", index: 3 }, "aunque esté cerrada");
  assert.deepEqual(onto("a1", "A"), { parentId: "A", index: 2 });
  assert.equal(onto("a2", "A"), null, "ya era la última");
});

test("soltar sobre una página la deja a su lado, nunca dentro", () => {
  assert.deepEqual(onto("p", "a1"), { parentId: "A", index: 1 });
  assert.deepEqual(onto("a1", "q"), { parentId: null, index: 4 });
});

test("soltar entre dos filas usa ese hueco", () => {
  assert.deepEqual(below("p", "A"), { parentId: "A", index: 0 });
  assert.deepEqual(below("p", "B"), { parentId: "B", index: 0 });
  assert.deepEqual(below("p", "C"), null, "ya estaba ahí");
  assert.deepEqual(below("q", null), { parentId: null, index: 0 });
  assert.deepEqual(below("p", "q"), { parentId: null, index: 3 });
});

test("al final de una carpeta: se queda si venía de ella; si no, cae fuera", () => {
  assert.deepEqual(below("a1", "a2"), { parentId: "A", index: 2 });
  assert.deepEqual(below("p", "a2"), { parentId: null, index: 1 });
  assert.deepEqual(below("p", "b1"), { parentId: "A", index: 2 });
  assert.deepEqual(below("a1", "C"), { parentId: null, index: 2 });
});

test("una carpeta no entra en una página ni en sí misma", () => {
  inside.p = [node("p1", false)];
  open.add("p");
  try {
    assert.equal(below("C", "p"), null);
    assert.deepEqual(below("q", "p"), { parentId: "p", index: 0 });
    assert.equal(onto("A", "B"), null, "lo de dentro no es destino");
    assert.equal(onto("A", "A"), null);
  } finally {
    delete inside.p;
    open.delete("p");
  }
});

test("una página repetida mientras se recarga sale una sola vez", () => {
  const twice = kbTreeRows([...root, node("a1", false)], childrenOf, (id) => open.has(id));
  assert.equal(twice.filter((row) => row.page.id === "a1").length, 1);
});

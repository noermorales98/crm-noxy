import assert from "node:assert/strict";
import test from "node:test";
import { kbDescendants, liftChildren, trashCutoff, trashDaysLeft } from "./kb-trash-plan.ts";

const p = (id: string, parentId: string | null) => ({ id, parentId });
const ids = (list: { id: string }[]) => list.map((x) => x.id).sort();

test("lo de dentro se encuentra a cualquier nivel, sin la raíz ni lo ajeno", () => {
  const pages = [p("a", null), p("b", "a"), p("c", "b"), p("d", "a"), p("z", null)];
  assert.deepEqual(ids(kbDescendants(pages, "a")), ["b", "c", "d"]);
  assert.deepEqual(kbDescendants(pages, "z"), []);
});

test("un ciclo en los datos no cuelga el cálculo", () => {
  assert.deepEqual(ids(kbDescendants([p("a", "c"), p("b", "a"), p("c", "b")], "a")), ["b", "c"]);
});

test("al quitar una carpeta, lo de dentro ocupa su sitio en el mismo orden", () => {
  assert.deepEqual(liftChildren(["x", "carpeta", "y"], "carpeta", ["1", "2"]), ["x", "1", "2", "y"]);
  assert.deepEqual(liftChildren(["carpeta"], "carpeta", []), []);
  assert.deepEqual(liftChildren(["x"], "no-está", ["1"]), ["x", "1"]);
});

test("quedan 30 días recién borrado y ninguno al pasar el plazo", () => {
  const now = new Date("2026-12-26T12:00:00Z");
  assert.equal(trashDaysLeft(now, now), 30);
  assert.equal(trashDaysLeft("2026-12-26T11:00:00Z", now), 30);
  assert.equal(trashDaysLeft("2026-12-01T12:00:00Z", now), 5);
  assert.equal(trashDaysLeft("2026-11-26T12:00:00Z", now), 0);
  assert.equal(trashDaysLeft("2026-10-01T00:00:00Z", now), 0);
  assert.equal(trashCutoff(now).toISOString(), "2026-11-26T12:00:00.000Z");
});

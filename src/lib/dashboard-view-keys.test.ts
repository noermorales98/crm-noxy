import assert from "node:assert/strict";
import test from "node:test";
import { stepView } from "./dashboard-view-keys.ts";

// F33: «[» y «]» cambian a la vista anterior y a la siguiente (dan la vuelta en los extremos).
const ids = ["a", "b", "c"];
test("F33 «]» pasa a la siguiente y «[» a la anterior", () => {
  assert.equal(stepView(ids, "b", "]"), "c");
  assert.equal(stepView(ids, "b", "["), "a");
});
test("F33 da la vuelta en los extremos", () => {
  assert.equal(stepView(ids, "c", "]"), "a");
  assert.equal(stepView(ids, "a", "["), "c");
});
test("F33 otras teclas, una sola vista o una vista desconocida no hacen nada", () => {
  assert.equal(stepView(ids, "b", "x"), null);
  assert.equal(stepView(["a"], "a", "]"), null);
  assert.equal(stepView(ids, "zz", "]"), null);
});

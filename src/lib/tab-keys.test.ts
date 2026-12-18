import assert from "node:assert/strict";
import test from "node:test";
import { nextTabIndex } from "./tab-keys.ts";

test("flecha derecha avanza y da la vuelta al final", () => {
  assert.equal(nextTabIndex("ArrowRight", 0, 4), 1);
  assert.equal(nextTabIndex("ArrowRight", 3, 4), 0);
});

test("flecha izquierda retrocede y da la vuelta al principio", () => {
  assert.equal(nextTabIndex("ArrowLeft", 2, 4), 1);
  assert.equal(nextTabIndex("ArrowLeft", 0, 4), 3);
});

test("Inicio y Fin saltan a los extremos", () => {
  assert.equal(nextTabIndex("Home", 2, 4), 0);
  assert.equal(nextTabIndex("End", 1, 4), 3);
});

test("otras teclas no mueven (null), para no secuestrar Tab ni letras", () => {
  for (const k of ["Tab", "Enter", " ", "a", "ArrowUp", "ArrowDown", "Escape"]) assert.equal(nextTabIndex(k, 1, 4), null);
});

test("con una sola pestaña, o ninguna, no hay a dónde ir", () => {
  assert.equal(nextTabIndex("ArrowRight", 0, 1), 0);
  assert.equal(nextTabIndex("ArrowRight", 0, 0), null);
});

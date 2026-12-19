import assert from "node:assert/strict";
import test from "node:test";
import { withoutKnownEvents } from "./calendar-agenda.ts";

const ev = (id: string) => ({ id, summary: id });

test("quita los eventos cuyo id ya es una pieza de contenido", () => {
  const out = withoutKnownEvents([ev("a"), ev("b"), ev("c")], ["b"]);
  assert.deepEqual(out.map((e) => e.id), ["a", "c"]);
});

test("conserva el orden y no muta la lista original", () => {
  const input = [ev("a"), ev("b"), ev("c")];
  const out = withoutKnownEvents(input, ["a", "c"]);
  assert.deepEqual(out.map((e) => e.id), ["b"]);
  assert.equal(input.length, 3);
});

test("ignora ids nulos o vacíos y acepta cualquier iterable", () => {
  const out = withoutKnownEvents([ev("a"), ev("b")], new Set<string | null | undefined>([null, undefined, "", "a"]));
  assert.deepEqual(out.map((e) => e.id), ["b"]);
});

test("sin ids conocidos devuelve todo", () => {
  assert.equal(withoutKnownEvents([ev("a"), ev("b")], []).length, 2);
});

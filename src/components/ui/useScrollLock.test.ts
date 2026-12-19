import assert from "node:assert/strict";
import test from "node:test";
import { lockElement, scrollContainers, unlockElement, type ScrollNode } from "./useScrollLock.ts";

const node = (over: Partial<ScrollNode> & { overflowY?: string } = {}): ScrollNode & { overflowYComputed: string } => ({
  parentElement: over.parentElement ?? null,
  scrollHeight: over.scrollHeight ?? 100,
  clientHeight: over.clientHeight ?? 100,
  style: over.style ?? { overflowX: "", overflowY: "", scrollbarGutter: "" },
  overflowYComputed: over.overflowY ?? "visible",
});
const overflowOf = (n: ScrollNode) => (n as ReturnType<typeof node>).overflowYComputed;

test("recoge solo los ancestros que de verdad hacen scroll, desde el nodo dado hacia arriba", () => {
  const body = node();
  const main = node({ parentElement: body, overflowY: "auto", scrollHeight: 900, clientHeight: 600 });
  const overlay = node({ parentElement: main });
  const found = scrollContainers(overlay, overflowOf);
  assert.deepEqual(found, [main]);
});

test("no recoge un contenedor con overflow auto que no desborda, ni uno con overflow visible aunque desborde", () => {
  const noOverflow = node({ overflowY: "auto", scrollHeight: 100, clientHeight: 100 });
  const visible = node({ parentElement: noOverflow, overflowY: "visible", scrollHeight: 900, clientHeight: 100 });
  assert.deepEqual(scrollContainers(visible, overflowOf), []);
});

test("el nodo de partida cuenta: no se salta a su padre", () => {
  const start = node({ overflowY: "scroll", scrollHeight: 500, clientHeight: 100 });
  assert.deepEqual(scrollContainers(start, overflowOf), [start]);
  assert.deepEqual(scrollContainers(null, overflowOf), []);
});

test("bloquear pone overflow hidden y gutter estable; desbloquear devuelve exactamente lo anterior", () => {
  const el = node({ style: { overflowX: "clip", overflowY: "auto", scrollbarGutter: "auto" } });
  lockElement(el);
  assert.equal(el.style.overflowY, "hidden");
  assert.equal(el.style.overflowX, "hidden");
  assert.equal(el.style.scrollbarGutter, "stable");
  unlockElement(el);
  assert.deepEqual(el.style, { overflowX: "clip", overflowY: "auto", scrollbarGutter: "auto" });
});

test("dos bloqueos solapados: el primero en cerrar no libera el fondo", () => {
  const el = node();
  lockElement(el);
  lockElement(el);
  unlockElement(el);
  assert.equal(el.style.overflowY, "hidden", "sigue bloqueado mientras quede un diálogo abierto");
  unlockElement(el);
  assert.equal(el.style.overflowY, "");
  assert.equal(el.style.scrollbarGutter, "");
});

import assert from "node:assert/strict";
import test from "node:test";
import { listDirection, pillClip } from "./useSidebarMotion.ts";

test("la ficha del selector recorta justo la pestaña activa, con sus esquinas", () => {
  assert.equal(pillClip({ width: 237, height: 30 }, { left: 156, top: 0, width: 81, height: 30 }), "inset(0px 0px 0px 156px round 9px)");
  assert.equal(pillClip({ width: 237, height: 30 }, { left: 38, top: 0, width: 36, height: 30 }), "inset(0px 163px 0px 38px round 9px)");
  assert.equal(pillClip({ width: 36, height: 200 }, { left: 0, top: 40, width: 36, height: 36 }), "inset(40px 0px 124px 0px round 9px)", "riel: vertical");
});

test("la lista entra desde el lado del modo elegido", () => {
  assert.equal(listDirection(0, 3), 1);
  assert.equal(listDirection(4, 1), -1);
});

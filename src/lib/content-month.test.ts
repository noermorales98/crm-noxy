import assert from "node:assert/strict";
import test from "node:test";
import { isContentCalendarPath } from "./content-month.ts";

test("el mini calendario solo vale en los calendarios de Contenido", () => {
  assert.equal(isContentCalendarPath("/contenido/general"), true);
  assert.equal(isContentCalendarPath("/contenido/abc123"), true, "calendario de un cliente");
  for (const path of ["/contenido", "/contenido/clientes", "/contenido/social", "/contenido/videos", "/contenido/recordatorios", "/tasks", "/", "/contenido/abc123/editar"]) {
    assert.equal(isContentCalendarPath(path), false, path);
  }
});

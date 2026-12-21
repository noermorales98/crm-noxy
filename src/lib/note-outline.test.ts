import { test } from "node:test";
import assert from "node:assert/strict";
import { outlineNote } from "./note-outline.ts";

test("outlineNote: secciones del nivel que organiza la nota, con sus puntos", () => {
  const md = "### Contexto General\n- uno\n- dos\n  - anidado\n\n### Prólogos\nTexto suelto\n1. primero\n\n### Pendientes y Próximos Pasos\n- a";
  const o = outlineNote(md);
  assert.equal(o.intro, "");
  assert.deepEqual(o.sections.map((s) => [s.id, s.title, s.points]), [
    ["contexto-general", "Contexto General", 3],
    ["prologos", "Prólogos", 1],
    ["pendientes-y-proximos-pasos", "Pendientes y Próximos Pasos", 1],
  ]);
  assert.match(o.sections[1].body, /^Texto suelto/);
});

test("outlineNote: un único título de documento se salta y no queda en la introducción", () => {
  const o = outlineNote("# Notas de la reunión\nResumen breve\n## Uno\n- x\n## Dos\n- y");
  assert.equal(o.intro, "Resumen breve");
  assert.deepEqual(o.sections.map((s) => s.title), ["Uno", "Dos"]);
});

test("outlineNote: sin títulos todo es introducción; ids únicos; código no cuenta", () => {
  assert.deepEqual(outlineNote("- solo\n- puntos"), { intro: "- solo\n- puntos", sections: [] });
  const o = outlineNote("## Tema\n```\n## no es título\n```\n## Tema");
  assert.deepEqual(o.sections.map((s) => s.id), ["tema", "tema-2"]);
});

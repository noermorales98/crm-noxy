import { test } from "node:test";
import assert from "node:assert/strict";
import { chipLabel, outlineNote, sentenceCase } from "./note-outline.ts";

test("outlineNote: secciones del nivel que organiza la nota, con sus puntos", () => {
  const md = "### Contexto General\n- uno\n- dos\n  - anidado\n\n### Prólogos\nTexto suelto\n1. primero\n\n### Pendientes y Próximos Pasos\n- a";
  const o = outlineNote(md);
  assert.equal(o.intro, "");
  assert.deepEqual(o.sections.map((s) => [s.id, s.title, s.points]), [
    ["contexto-general", "Contexto General", 2],
    ["prologos", "Prólogos", 1],
    ["pendientes-y-proximos-pasos", "Pendientes y Próximos Pasos", 1],
  ]);
  assert.match(o.sections[1].body, /^Texto suelto/);
});

test("outlineNote: los puntos son las viñetas de primer nivel, aunque toda la lista tenga sangría", () => {
  const o = outlineNote("## A\n  - uno\n    - detalle\n    - detalle\n  - dos\n## B\n1. x\n   - y");
  assert.deepEqual(o.sections.map((s) => s.points), [2, 1]);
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

test("los títulos En Mayúsculas De Título pasan a mayúscula inicial, sin tocar siglas ni nombres tras un tratamiento", () => {
  assert.equal(sentenceCase("Pendientes y Próximos Pasos"), "Pendientes y próximos pasos");
  assert.equal(sentenceCase("Correcciones Capítulos 1 al 5"), "Correcciones capítulos 1 al 5");
  assert.equal(sentenceCase("Prólogo del Dr. San Martín"), "Prólogo del Dr. San Martín");
  assert.equal(sentenceCase("Contexto General"), "Contexto General", "un título de dos palabras se deja");
  assert.equal(sentenceCase("Reunión con Ana Pérez"), "Reunión con Ana Pérez", "un nombre tras «con» se conserva");
  assert.equal(sentenceCase("Plan de Kindle Direct Publishing"), "Plan de Kindle Direct Publishing");
  assert.equal(sentenceCase("Contexto general"), "Contexto general");
});

test("los chips de capítulos se acortan y el resto queda en mayúscula inicial", () => {
  assert.equal(chipLabel("Correcciones Capítulos 6 al 10"), "Cap. 6–10");
  assert.equal(chipLabel("Correcciones Capítulos 15 al 16 y Cierre"), "Cap. 15–16 y cierre");
  assert.equal(chipLabel("Prólogos"), "Prólogos");
  assert.equal(chipLabel("Pendientes y Próximos Pasos"), "Pendientes", "un título largo se corta antes de « y »");
  assert.equal(chipLabel("Plan de Kindle Direct Publishing"), "Plan de Kindle Direct Publishing", "no se corta si queda una palabra corta");
  assert.equal(chipLabel("Resumen: acuerdos de la sesión"), "Resumen");
  assert.equal(chipLabel("Tareas pendientes de Ana López"), "Tareas pendientes de Ana López", "no se corta antes de « de »");
  assert.equal(chipLabel("Contexto General"), "Contexto General");
});

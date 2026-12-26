import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

// Las notas privadas de Granola son de quien las escribió: las ve quien administra, en la cita, y nunca llegan a la IA
// (spec granola-citas). Cualquier fichero nuevo que las lea tiene que justificarse aquí.

const ROOT = new URL("../../", import.meta.url).pathname;
const ALLOWED = new Set([
  "app/api/appointments/[id]/granola/route.ts", // la cita: se vacían para quien no administra
  "src/components/AppointmentMeetingPanel.tsx", // las pinta si llegan
  "src/lib/granola-parse.ts", // las lee de Granola
  "src/lib/granola-service.ts", // las guarda al sincronizar
]);

const sources = ["app", "src"].flatMap((dir) =>
  readdirSync(join(ROOT, dir), { recursive: true, encoding: "utf8" })
    .filter((name) => /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name))
    .map((name) => ({ file: `${dir}/${name}`, code: readFileSync(join(ROOT, dir, name), "utf8") })),
);

test("solo la cita y la sincronización tocan las notas privadas: ni el asistente ni los correos automáticos", () => {
  const readers = sources.filter(({ code }) => /privateNotes|private_notes/.test(code)).map(({ file }) => file);
  assert.deepEqual(readers.filter((file) => !ALLOWED.has(file)), []);
  assert.deepEqual([...ALLOWED].filter((file) => !readers.includes(file)), [], "sobra en la lista");
});

/** Lo que va entre la llave o el paréntesis de `open` y el que lo cierra. */
function block(code: string, open: number): string {
  let depth = 0;
  for (let i = open; i < code.length; i++) {
    if ("({".includes(code[i])) depth++;
    else if (")}".includes(code[i]) && --depth === 0) return code.slice(open, i + 1);
  }
  return code.slice(open);
}

/** Lecturas de notas que no dicen qué columnas piden: traerían también las privadas sin nombrarlas. */
function readsEverything(code: string): number {
  const direct = [...code.matchAll(/granolaNote\.find\w+(?=\()/g)].map((m) => block(code, m.index + m[0].length));
  const nested = [...code.matchAll(/\bgranolaNotes?: (?=\{)/g)].map((m) => block(code, m.index + m[0].length)).filter((b) => !/^\{ (some|none|every|is|isNot):/.test(b));
  return [...direct, ...nested].filter((b) => b.match(/\b(select|include):/)?.[1] !== "select").length + (code.match(/\bgranolaNotes?: true/g)?.length ?? 0);
}

test("cada lectura de notas dice qué columnas pide", () => {
  assert.deepEqual(sources.filter(({ file, code }) => !ALLOWED.has(file) && readsEverything(code) > 0).map(({ file }) => file), []);
});

test("el detector reconoce las lecturas que traen todo", () => {
  assert.equal(readsEverything("prisma.granolaNote.findMany({ where: { id } })"), 1);
  assert.equal(readsEverything("include: { granolaNotes: true }"), 1);
  assert.equal(readsEverything("include: { granolaNotes: { take: 3 } }"), 1);
  assert.equal(readsEverything("prisma.granolaNote.findFirst({ include: { items: { select: { id: true } } } })"), 1);
  assert.equal(readsEverything("prisma.granolaNote.findMany({ where: { id }, select: { summary: true } })"), 0);
  assert.equal(readsEverything("where: { granolaNotes: { some: { summary: { not: null } } } }"), 0);
});

test("un paso de Granola nunca arrastra su nota entera", () => {
  const whole = sources.filter(({ code }) => [...code.matchAll(/granolaActionItem\.\w+(?=\()/g)]
    .some((m) => /\bnote: (true|\{ (?!select:))/.test(block(code, m.index + m[0].length).replace(/\bwhere: \{[^}]*\}/g, ""))));
  assert.deepEqual(whole.map(({ file }) => file), []);
});

test("la cita vacía las notas privadas para quien no administra", () => {
  const route = readFileSync(join(ROOT, "app/api/appointments/[id]/granola/route.ts"), "utf8");
  assert.match(route, /const canManage = canManageTeam\(session\.role\);/);
  assert.match(route, /canManage \? note : \{ \.\.\.note, privateNotes: null \}/);
});

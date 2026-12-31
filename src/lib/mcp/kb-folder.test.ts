import assert from "node:assert/strict";
import test from "node:test";
import { kbTextVersion } from "../kb-version.ts";
import { applyKbReplacements, findKbFolder, kbFolderFiles, planKbFolderEdit, type KbDoc } from "./kb-folder.ts";

const doc = (id: string, title: string, parentId: string | null, content = `texto ${id}`): KbDoc => ({ id, title, parentId, isFolder: false, content });
const dir = (id: string, title: string, parentId: string | null = null): KbDoc => ({ id, title, parentId, isFolder: true, content: null });

const pages = [
  dir("en", "English On"),
  doc("g1", "Guion 1", "en", "uno dos uno"),
  dir("s1", "Semana 1", "en"),
  doc("g2", "Guion 1", "s1"),
  dir("otra", "Angie"),
  doc("a1", "Guion 1", "otra"),
  dir("s2", "Semana 1", "otra"),
];
const files = kbFolderFiles(pages, "en");
const errorsOf = (plan: ReturnType<typeof planKbFolderEdit>) => (plan.ok ? [] : plan.errors);

test("la carpeta se encuentra por id o por ruta, sin mirar mayúsculas ni espacios", () => {
  for (const ref of ["s1", "English On/Semana 1", " english on / semana 1 "]) {
    const found = findKbFolder(pages, ref);
    assert.equal(found.ok && found.value.id, "s1", ref);
  }
  assert.equal(findKbFolder(pages, "Semana 1").ok, false);
  assert.equal(findKbFolder(pages, "g1").ok, false, "un documento no es una carpeta");
  assert.equal(findKbFolder(pages, " / ").ok, false);
});

test("dos carpetas con la misma ruta: no se elige, se piden los ids", () => {
  const found = findKbFolder([...pages, dir("en2", "English On")], "English On");
  assert.ok(!found.ok && found.error.includes("en, en2"));
});

test("los archivos salen con su ruta dentro de la carpeta y nunca los de otra", () => {
  assert.deepEqual(files.map((f) => `${f.path}=${f.page.id}`), ["Guion 1=g1", "Semana 1/Guion 1=g2"]);
  assert.deepEqual(kbFolderFiles(pages, "en", false).map((f) => f.page.id), ["g1"]);
});

test("un ciclo heredado no deja la lectura dando vueltas", () => {
  const loop = [dir("a", "A", "b"), dir("b", "B", "a"), doc("d", "D", "b")];
  assert.deepEqual(kbFolderFiles(loop, "a").map((f) => f.path), ["B/D"]);
});

test("buscar y reemplazar: exige encontrarlo una vez, salvo con all", () => {
  assert.deepEqual(applyKbReplacements("uno dos", [{ find: "dos", replaceWith: "$& tres" }]), { ok: true, value: "uno $& tres" });
  assert.deepEqual(applyKbReplacements("a a", [{ find: "a", replaceWith: "b", all: true }]), { ok: true, value: "b b" });
  assert.equal(applyKbReplacements("a a", [{ find: "a", replaceWith: "b" }]).ok, false);
  assert.equal(applyKbReplacements("a", [{ find: "z", replaceWith: "b" }]).ok, false);
});

test("edita varios archivos por ruta o id", () => {
  const plan = planKbFolderEdit(files, [
    { file: "guion 1", replace: [{ find: "dos", replaceWith: "tres" }] },
    { file: "g2", title: " Cierre ", content: "nuevo", version: kbTextVersion(files[1].page) },
  ]);
  assert.deepEqual(plan.ok && plan.changes.map((c) => [c.page.id, c.data]), [["g1", { content: "uno tres uno" }], ["g2", { title: "Cierre", content: "nuevo" }]]);
});

test("un solo error deja la petición entera sin cambios", () => {
  const good = { file: "g1", title: "Bien" };
  const bad: Array<[Parameters<typeof planKbFolderEdit>[1][number], RegExp]> = [
    [{ file: "a1", title: "x" }, /no encontrada/],
    [{ file: "s1", title: "x" }, /no encontrada/],
    [{ file: "g2", content: "x" }, /version/],
    [{ file: "g2", content: "x", version: "vieja" }, /cambió/],
    [{ file: "g2", title: "x", version: "vieja" }, /cambió/],
    [{ file: "g2", title: "  " }, /vacío/],
    [{ file: "g2" }, /nada que cambiar/],
    [{ file: "Guion 1", title: "x" }, /dos veces/],
    [{ file: "g2", content: "x", replace: [{ find: "t", replaceWith: "" }] }, /no los dos/],
    [{ file: "g2", replace: [{ find: "zzz", replaceWith: "" }] }, /No está/],
  ];
  for (const [edit, message] of bad) {
    const errors = errorsOf(planKbFolderEdit(files, [good, edit]));
    assert.equal(errors.length, 1, JSON.stringify(edit));
    assert.match(errors[0], message);
  }
});

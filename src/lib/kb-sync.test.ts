import assert from "node:assert/strict";
import test from "node:test";
import { matchSent, readSynced, rebuildFile, sha256, syncOrder, syncPath, syncStatus } from "./kb-sync.ts";
import { kbTextVersion } from "./kb-version.ts";

const file = "# El faro\n\nLlovía.\n\nMucho.\n";
const read = readSynced("01-el-faro.md", file);
const page = read.ok ? { title: read.title, content: read.content } : { title: "", content: "" };
const link = { path: "01-el-faro.md", sha256: sha256(file), version: kbTextVersion(page) };
const next = sha256("# El faro\n\nOtra cosa.\n");

test("el título sale del archivo y el archivo se puede rehacer igual", () => {
  assert.deepEqual(page, { title: "El faro", content: "Llovía.\n\nMucho.\n" });
  assert.equal(rebuildFile(page, sha256(file)), file);
  for (const other of ["Sin título dentro.\n", "# Uno\nPegado al título.", "## Dos\n\nTexto\n"]) {
    const doc = readSynced("x.md", other);
    assert.equal(doc.ok && rebuildFile(doc, sha256(other)), other);
  }
  assert.equal(rebuildFile(page, next), null);
});

test("el texto recibido vale con o sin salto final, y no si falta algo", () => {
  assert.equal(matchSent(file.trimEnd(), sha256(file)), file);
  assert.equal(matchSent(`${file}\n`, sha256(file)), file);
  assert.equal(matchSent(file.replace("Mucho", "mucho"), sha256(file)), null);
});

test("un archivo de Windows o con BOM se reconoce aunque el texto llegue sin esas marcas", () => {
  for (const raw of [file.replace(/\n/g, "\r\n"), `\uFEFF${file}`, `\uFEFF${file.replace(/\n/g, "\r\n")}`]) {
    assert.equal(matchSent(file, sha256(raw)), file);
    const uploaded = readSynced("01-el-faro.md", raw);
    assert.equal(uploaded.ok && rebuildFile(uploaded, sha256(raw)), file);
  }
});

test("estado de cada capítulo", () => {
  const edited = { ...page, content: "Escrito en el CRM" };
  assert.equal(syncStatus(null, null, next), "new");
  assert.equal(syncStatus(link, page, link.sha256), "same");
  assert.equal(syncStatus(link, page, next), "changed");
  assert.equal(syncStatus(link, edited, link.sha256), "edited-in-crm");
  assert.equal(syncStatus(link, edited, next), "conflict");
  assert.equal(syncStatus(link, { title: "El faro", content: "Otra cosa.\n" }, next), "same", "los dos llegaron al mismo texto");
});

test("rutas: relativas, de Markdown y sin salir de la carpeta", () => {
  assert.deepEqual(syncPath("./Parte 1/01-a.md"), { ok: true, path: "Parte 1/01-a.md" });
  assert.deepEqual(syncPath("cafe\u0301.md"), { ok: true, path: "café.md" });
  for (const bad of ["/abs.md", "../a.md", "a//b.md", ".git/a.md", "foto.png", ""]) assert.equal(syncPath(bad).ok, false, bad);
});

test("un capítulo nuevo entra en su sitio y lo que solo está en el CRM no se mueve", () => {
  const paths = new Map([["c1", "1.md"], ["c10", "10.md"], ["c2", "2.md"]]);
  assert.deepEqual(syncOrder(["c1", "nota", "c10", "c2"], paths), ["c1", "nota", "c2", "c10"]);
});

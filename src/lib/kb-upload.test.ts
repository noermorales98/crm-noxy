import assert from "node:assert/strict";
import test from "node:test";
import { UPLOAD_MAX_BYTES, UPLOAD_MAX_FILES, readMarkdownFile, uploadProblem } from "./kb-upload.ts";

const bytes = (text: string) => new TextEncoder().encode(text);

test("el primer título pasa a ser el nombre y el resto queda idéntico", () => {
  const rest = "Intro\n\n- uno\n- dos\n\n| a | b |\n| - | - |\n| 1 | 2 |\n\n```js\nconst x = '#';\n```\n";
  assert.deepEqual(readMarkdownFile("x.md", bytes(`# Propuesta **Aurora**\n\n${rest}`)), { ok: true, title: "Propuesta Aurora", content: rest });
});

test("sin título al principio, vale el nombre del archivo y no se toca el texto", () => {
  const text = "Hola\n\n# Esto no es el título\n";
  assert.deepEqual(readMarkdownFile("guion-video-07.MD", bytes(text)), { ok: true, title: "guion-video-07", content: text });
  assert.deepEqual(readMarkdownFile("a.markdown", bytes("## Dos\n")), { ok: true, title: "a", content: "## Dos\n" });
});

test("los saltos de línea de Windows y la marca inicial no estorban", () => {
  assert.deepEqual(readMarkdownFile("a.md", bytes("\uFEFF# Título\r\n\r\nUno\r\nDos\r\n")), { ok: true, title: "Título", content: "Uno\r\nDos\r\n" });
});

test("un título larguísimo no se pierde", () => {
  const long = "a".repeat(300);
  const read = readMarkdownFile("a.md", bytes(`# ${long}\n\nx`));
  assert.ok(read.ok && read.title.length === 190 && read.content.includes(long));
});

test("lo que no vale se rechaza con su motivo", () => {
  const reason = (name: string, data: Uint8Array) => {
    const read = readMarkdownFile(name, data);
    return read.ok ? null : read.reason;
  };
  assert.match(reason("foto.png", bytes("x"))!, /Markdown/);
  assert.match(reason("a.md", bytes(""))!, /vacío/);
  assert.match(reason("a.md", bytes("  \n\t"))!, /vacío/);
  assert.match(reason("a.md", new Uint8Array(UPLOAD_MAX_BYTES + 1))!, /1 MB/);
  assert.match(reason("a.md", new Uint8Array([0xff, 0xfe, 0x41]))!, /UTF-8/);
  assert.match(reason("a.md", new Uint8Array([0x41, 0]))!, /texto/);
  assert.equal(reason("a.md", new Uint8Array(UPLOAD_MAX_BYTES).fill(0x61)), null);
});

test("un título con guiones bajos no los pierde; la cursiva sí se limpia", () => {
  const read = (text: string) => readMarkdownFile("a.md", new TextEncoder().encode(text));
  assert.deepEqual(read("# Guía snake_case_id\n\nHola"), { ok: true, title: "Guía snake_case_id", content: "Hola" });
  assert.deepEqual(read("# Guía _nueva_\n\nHola"), { ok: true, title: "Guía nueva", content: "Hola" });
});

test("los topes son los de la spec: 20 archivos y 1 MB", () => assert.deepEqual([UPLOAD_MAX_FILES, UPLOAD_MAX_BYTES], [20, 1_048_576]));

test("de tres archivos con uno no válido pasan dos, y el otro dice por qué", () => {
  const problems = ["uno.md", "foto.png", "dos.markdown"].map((name) => uploadProblem(name, 100));
  assert.deepEqual(problems.map((problem) => problem === null), [true, false, true]);
  assert.ok(problems[1]!.length > 10);
});

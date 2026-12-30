import assert from "node:assert/strict";
import test from "node:test";
import { UPLOAD_MAX_BYTES, UPLOAD_MAX_FILES, UPLOAD_MAX_FOLDER_FILES, planUpload, readMarkdownFile, titleFromName, uploadFolders, uploadProblem } from "./kb-upload.ts";

const bytes = (text: string) => new TextEncoder().encode(text);

test("el primer título pasa a ser el nombre y el resto queda idéntico", () => {
  const rest = "Intro\n\n- uno\n- dos\n\n| a | b |\n| - | - |\n| 1 | 2 |\n\n```js\nconst x = '#';\n```\n";
  assert.deepEqual(readMarkdownFile("x.md", bytes(`# Propuesta **Aurora**\n\n${rest}`)), { ok: true, title: "Propuesta Aurora", content: rest, fromName: false });
});

test("un título que no va al principio da el nombre y no se toca el texto", () => {
  const title = (text: string) => {
    const read = readMarkdownFile("mi-archivo.MD", bytes(text));
    assert.ok(read.ok && read.content === text && !read.fromName);
    return read.title;
  };
  assert.equal(title("Hola\n\n# El **título**\n"), "El título");
  assert.equal(title("## Dos\n\n# Uno\n"), "Uno");
  assert.equal(title("## Dos ##\r\n\r\nx\r\n"), "Dos");
  assert.equal(title("---\ntags: x\ntitle: \"Guía: ventas\"\n---\n\nHola\n\n# Otro\n"), "Guía: ventas");
  assert.equal(title("```sh\n# comentario\n```\n\n## Pasos\n"), "Pasos");
  assert.equal(title("Guía de *ventas*\n=====\n\nHola\n\n## Introducción\n"), "Guía de ventas");
  assert.equal(title("Segundo\n---\n\nHola\n"), "Segundo");
  assert.equal(title("- lista\n---\n\n## Pasos\n"), "Pasos");
  assert.equal(title("Hola\n\n<!--\n# oculto\n-->\n\n# Bueno\n"), "Bueno");
  assert.equal(title("---\ntitle: >-\n  largo\n---\n\n## Pasos\n"), "Pasos");
});

test("sin ningún título dentro, vale el nombre del archivo con formato", () => {
  assert.deepEqual(readMarkdownFile("guion-video-07.MD", bytes("Hola\n")), { ok: true, title: "Guion video 07", content: "Hola\n", fromName: true });
  assert.equal(titleFromName("snake_case__id.markdown"), "Snake case id");
  assert.equal(titleFromName("2026-12-30-acta.md"), "2026-12-30 acta");
  assert.equal(titleFromName("Guía - parte 1.md"), "Guía - parte 1");
  assert.equal(titleFromName("-.md"), "Sin título");
  assert.equal(titleFromName("a".repeat(250)).length, 190);
});

test("una carpeta sale en orden alfabético, con los números en su sitio y solo los .md", () => {
  const paths = ["g/10-fin.md", "g/2-medio.md", "g/Álbum.md", "g/b/z.md", "g/b/a.md", "g/foto.png", "g/zeta.md", "g/.obsidian/x.md", "g/.DS_Store", "g/guia-2.md", "g/guia.md"];
  const plan = planUpload(paths.map((path) => ({ path })));
  assert.deepEqual(plan.items.map(({ path }) => path), ["g/2-medio.md", "g/10-fin.md", "g/Álbum.md", "g/b/a.md", "g/b/z.md", "g/guia.md", "g/guia-2.md", "g/zeta.md"]);
  assert.deepEqual([plan.tree, plan.skipped, plan.overflow], [true, 1, 0]);
  assert.equal(planUpload([{ path: ".notas/a.md" }]).items.length, 1);
  assert.deepEqual(uploadFolders("g/b/a.md"), ["g", "g/b"]);
  assert.deepEqual(uploadFolders("a.md"), []);
});

test("los archivos sueltos también se ordenan, y ninguno se calla", () => {
  const plan = planUpload(["b.md", "foto.png", "a.md"].map((path) => ({ path })));
  assert.deepEqual([plan.tree, plan.items.map(({ path }) => path)], [false, ["a.md", "b.md", "foto.png"]]);
});

test("lo que pasa del tope de una carpeta se cuenta", () => {
  const plan = planUpload(Array.from({ length: UPLOAD_MAX_FOLDER_FILES + 3 }, (_, i) => ({ path: `g/${i}.md` })));
  assert.deepEqual([plan.items.length, plan.overflow], [UPLOAD_MAX_FOLDER_FILES, 3]);
});

test("los saltos de línea de Windows y la marca inicial no estorban", () => {
  assert.deepEqual(readMarkdownFile("a.md", bytes("\uFEFF# Título\r\n\r\nUno\r\nDos\r\n")), { ok: true, title: "Título", content: "Uno\r\nDos\r\n", fromName: false });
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
  assert.deepEqual(read("# Guía snake_case_id\n\nHola"), { ok: true, title: "Guía snake_case_id", content: "Hola", fromName: false });
  assert.deepEqual(read("# Guía _nueva_\n\nHola"), { ok: true, title: "Guía nueva", content: "Hola", fromName: false });
});

test("los topes son los de la spec: 20 archivos y 1 MB", () => assert.deepEqual([UPLOAD_MAX_FILES, UPLOAD_MAX_BYTES], [20, 1_048_576]));

test("de tres archivos con uno no válido pasan dos, y el otro dice por qué", () => {
  const problems = ["uno.md", "foto.png", "dos.markdown"].map((name) => uploadProblem(name, 100));
  assert.deepEqual(problems.map((problem) => problem === null), [true, false, true]);
  assert.ok(problems[1]!.length > 10);
});

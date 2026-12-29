import assert from "node:assert/strict";
import test from "node:test";
import { buildKbReaderScript, changeKbReaderLine, lineAnchor, lineAtOffset, relocateLine, lineInBlock } from "./kb-reader-script.ts";
import { alignLines, spanAt } from "./kb-reading-marks.ts";

const read = (content: string, title = "Título") => buildKbReaderScript(title, content);
const texts = (content: string) => read(content).lines.slice(1).map((line) => line.text);

test("el título del documento va primero y no se corrige desde el lector", () => {
  const { lines } = read("Hola.");
  assert.equal(lines[0].text, "Título");
  assert.equal(lines[0].editable, false);
  assert.equal(lines[1].text, "Hola.");
});

test("un documento sin texto no tiene nada que leer", () => {
  assert.equal(read("  \n\n---\n").lines.length, 0);
});

test("separa en frases y no parte las abreviaturas", () => {
  assert.deepEqual(texts("Vino el Sr. García. ¿Y luego? Se fue."), ["Vino el Sr. García.", "¿Y luego?", "Se fue."]);
});

test("ni símbolos ni direcciones se dicen", () => {
  const { lines } = read("**Hola** a [todos](https://noxy.co/largo) y `código`.\n\n- [ ] Uno 🚀 → dos\n- Mira https://noxy.co/a?b=1 ahora\n\n> [!NOTE]\n> Ojo");
  assert.deepEqual(lines.slice(1).map((line) => line.text), ["Hola a todos y código.", "Uno 🚀 → dos", "Mira https://noxy.co/a?b=1 ahora", "Ojo"]);
  for (const line of lines) {
    assert.doesNotMatch(line.say, /[*[\]`>🚀→]|https?:|noxy\.co/u);
    assert.equal(line.say.length, line.text.length, "la palabra que suena se marca por su posición");
  }
});

test("las partes salen de los títulos; sin títulos hay una sola", () => {
  const script = read("Intro.\n\n## Uno\n\nA.\n\n### Dos\n\nB.");
  assert.deepEqual(script.parts.map((part) => [part.title, script.lines[part.line].text]), [["Título", "Título"], ["Uno", "Uno"], ["Dos", "Dos"]]);
  assert.equal(read("Solo texto.").parts.length, 1);
});

test("una línea larga de guiones no convierte en título el párrafo de encima, igual que en pantalla", () => {
  assert.equal(read("Texto normal\n----------\nSigue.").parts.length, 1);
});

test("la tabla se lee por filas, se enseña hasta esa fila y no se cambia desde aquí", () => {
  const rows = read("| Plan | Precio |\n| --- | --- |\n| Uno | 100 |\n| Dos | 200 |").lines.slice(1);
  assert.deepEqual(rows.map((row) => row.text), ["Plan, Precio", "Uno, 100", "Dos, 200"]);
  assert.equal(rows[1].markdown, "| Plan | Precio |\n| --- | --- |\n| Uno | 100 |");
  assert.ok(rows.every((row) => !row.editable));
});

test("una imagen se enseña y se lee su descripción; el código se enseña y no se lee", () => {
  const [image, code] = read("![Equipo](/a.png)\n\n```js\nlet a = 1\n```").lines.slice(1);
  assert.deepEqual([image.kind, image.say.trim(), image.markdown], ["figure", "Equipo", "![Equipo](/a.png)"]);
  assert.deepEqual([code.kind, code.say.trim()], ["figure", ""]);
});

test("una frase muy larga se parte por sus comas sin perder nada", () => {
  const long = `${"una cosa que se cuenta despacio, ".repeat(20)}y fin.`;
  const parts = texts(long);
  assert.ok(parts.length > 1 && parts.every((part) => part.length <= 240));
  assert.equal(parts.join(" "), long);
});

test("cambiar una frase deja idéntico todo lo demás", () => {
  const content = "# Uno\n\nHola a **todos**. Esto   sobra. Fin.\n\n*  raro\n*  Hola.\n";
  const { lines } = read(content);
  const line = lines.find((item) => item.text === "Esto sobra.")!;
  assert.deepEqual(changeKbReaderLine(content, line, "Esto falta."), { ok: true, content: content.replace("Esto   sobra.", "Esto   falta.") });
});

test("con la misma frase dos veces cambia la elegida", () => {
  const content = "Hola. Adiós. Hola.\n\nHola.";
  const { lines } = read(content);
  assert.deepEqual(changeKbReaderLine(content, lines[3], "Bien."), { ok: true, content: "Hola. Adiós. Bien.\n\nHola." });
  assert.deepEqual(changeKbReaderLine(content, lines[4], "Bien."), { ok: true, content: "Hola. Adiós. Hola.\n\nBien." });
});

test("dejarla vacía quita la frase", () => {
  const content = "Uno. Dos. Tres.";
  assert.deepEqual(changeKbReaderLine(content, read(content).lines[2], ""), { ok: true, content: "Uno. Tres." });
});

test("si el documento ya no tiene esa frase, no se cambia otra", () => {
  const line = read("Uno. Dos.").lines[2];
  assert.equal(changeKbReaderLine("Otra cosa del todo.", line, "X.").ok, false);
});

test("el ancla de una nota señala la frase en el Markdown", () => {
  const content = "Uno.\n\n- **Dos** y tres. Cuatro.";
  const { lines } = read(content);
  assert.equal(lineAnchor(content, lines[3]), content.indexOf("Cuatro"));
});

test("desde un punto del Markdown se llega a su frase", () => {
  const content = "Uno. Dos.\n\n- Tres. **Cuatro** aquí.";
  const { lines } = read(content);
  assert.equal(lines[lineAtOffset(content, lines, content.indexOf("Dos") + 1)].text, "Dos.");
  assert.equal(lines[lineAtOffset(content, lines, content.indexOf("aquí"))].text, "Cuatro aquí.");
});

test("al cambiar el texto se vuelve a la frase igual más cercana", () => {
  const { lines } = read("Nueva. Uno. Dos. Uno.");
  assert.equal(relocateLine(lines, "Uno.", 1), 2);
  assert.equal(relocateLine(lines, "Uno.", 4), 4);
  assert.equal(relocateLine(lines, "No está.", 1), -1);
});

test("un texto de 500.000 letras se prepara sin congelar la página", () => {
  const paragraph = "Había una vez una **casa** en la que vivía gente, y nadie sabía por qué. ".repeat(5);
  let content = "";
  for (let i = 0; content.length < 500_000; i++) content += `## Capítulo ${i}\n\n${`${paragraph}\n\n`.repeat(12)}`;
  const started = performance.now();
  const { lines } = read(content);
  const took = performance.now() - started;
  assert.ok(took < 2_000, `tardó ${Math.round(took)} ms`);
  const line = lines[lines.length - 1];
  assert.equal(changeKbReaderLine(content, line, "Fin del libro.").ok, true);
});

test("cada frase se encuentra en la pantalla en su orden, saltando lo que no se lee", () => {
  const spans = alignLines("Hola.códigoHola.Adiós.", ["Título", "Hola.", null, "Hola.", "Adiós."].map((text) => (text === "Título" ? null : text)));
  assert.deepEqual(spans, [null, { from: 0, to: 5 }, null, { from: 11, to: 16 }, { from: 16, to: 22 }]);
  assert.equal(spanAt(spans, 12), 3);
  assert.equal(spanAt(spans, 7), 3);
  assert.equal(spanAt(spans, 22), -1);
});

test("al escribir, la frase elegida se encuentra dentro de su bloque", () => {
  const content = "Uno.\n\nHola a todos. Adiós a todos. Fin.\n\nOtro.";
  const { lines } = buildKbReaderScript("T", content);
  const start = content.indexOf("Hola");
  assert.equal(lines[lineInBlock(content, lines, start, 0)].text, "Hola a todos.");
  assert.equal(lines[lineInBlock(content, lines, start, "Holaatodos.Ad".length)].text, "Adiós a todos.");
  assert.equal(lines[lineInBlock(content, lines, start, 9_999)].text, "Fin.");
  assert.equal(lineInBlock(content, lines, 9_999, 0), -1);
});

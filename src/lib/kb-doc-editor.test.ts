import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { DOMParser as PMParser, DOMSerializer, Slice, type Node as PMNode } from "prosemirror-model";
import { EditorState, NodeSelection, TextSelection, type Command } from "prosemirror-state";
import { addRowBefore, deleteRow } from "prosemirror-tables";
import { closeHistory, redo, undo, history } from "prosemirror-history";
import { activeFormats, insertCallout, insertCodeBlock, insertInline, insertRule, insertTable, kbKeys, kbShapePlugin, putVisual, removeLink, setBlock, setCallout, setLink, toggleList, toggleQuote } from "./kb-doc-commands.ts";
import { readKbDoc, writeKbDoc } from "./kb-doc-markdown.ts";
import { cleanPastedHtml, flatSlice, pastedTextSlice } from "./kb-doc-paste.ts";
import { kbSchema } from "./kb-doc-schema.ts";
import { kbSlashKey, kbSlashPlugin, matchingInserts } from "./kb-doc-slash.ts";
import { replaceChangedBlocks } from "./kb-sheet.ts";

/** Un documento con el cursor en `|` (o lo elegido entre dos `|`). */
function at(markdown: string, plugins = [kbShapePlugin(), history()]) {
  const { doc } = readKbDoc(markdown);
  const marks: number[] = [];
  doc.descendants((node, pos) => {
    if (node.isText) for (const found of node.text!.matchAll(/\|/g)) marks.push(pos + found.index);
  });
  let state = EditorState.create({ doc, plugins });
  const tr = state.tr;
  for (const pos of [...marks].reverse()) tr.delete(pos, pos + 1);
  if (marks.length) tr.setSelection(TextSelection.create(tr.doc, marks[0], marks.length > 1 ? marks[1] - 1 : marks[0]));
  state = state.apply(tr.setMeta("addToHistory", false));
  return state;
}
function run(state: EditorState, ...commands: Command[]) {
  for (const command of commands) {
    let next: EditorState | null = null;
    assert.equal(command(state, (tr) => (next = state.apply(tr))), true, `no se pudo aplicar ${command.name || "la orden"}`);
    if (next) state = next;
  }
  return state;
}
const text = (state: EditorState) => writeKbDoc(state.doc, readKbDoc("").source);
const key = (name: string): Command => kbKeys(() => {})[name];

test("títulos, listas y citas se ponen, se cambian y se quitan", () => {
  assert.equal(text(run(at("ho|la"), setBlock("h2"))), "## hola");
  assert.equal(text(run(at("## ho|la"), setBlock("text"))), "hola");
  assert.equal(text(run(at("|uno\n\ndos|"), toggleList("bullet"))), "- uno\n- dos");
  assert.equal(text(run(at("- u|no\n- dos"), toggleList("ordered"))), "1. uno\n2. dos");
  assert.equal(text(run(at("- u|no\n- dos"), toggleList("task"))), "- [ ] uno\n- [ ] dos");
  assert.equal(text(run(at("- [x] u|no"), toggleList("bullet"))), "- uno");
  assert.equal(text(run(at("- u|no"), toggleList("bullet"))), "uno");
  assert.equal(text(run(at("## u|no"), toggleList("bullet"))), "- uno");
  assert.equal(text(run(at("fra|se"), toggleQuote)), "> frase");
  assert.equal(text(run(at("fra|se"), toggleQuote, toggleQuote)), "frase");
});

test("la barra sabe qué hay donde está el cursor", () => {
  assert.equal(activeFormats(at("**ne|gra**")).strong, true);
  assert.equal(activeFormats(at("## tí|tulo")).block, "h2");
  assert.equal(activeFormats(at("#### tí|tulo")).block, null);
  assert.equal(activeFormats(at("- [ ] ta|rea")).list, "task");
  assert.deepEqual(activeFormats(at("ve a [no|xy](https://noxy.mx) ya")).link, { from: 6, to: 10, href: "https://noxy.mx" });
  assert.equal(activeFormats(at("ve| a [noxy](https://noxy.mx)")).link, null);
});

test("Intro y retroceso en listas", () => {
  assert.equal(text(run(at("- [x] uno|"), key("Enter"), insertInline(kbSchema.text("dos")))), "- [x] uno\n- [ ] dos");
  const out = run(at("- uno|"), key("Enter"), key("Enter"), insertInline(kbSchema.text("fuera")));
  assert.equal(text(out), "- uno\n\nfuera");
  assert.equal(text(run(at("- |uno"), key("Backspace"))), "uno");
  assert.equal(text(run(at("## |uno"), key("Backspace"))), "uno");
  assert.equal(text(run(at("- uno\n- d|os"), key("Tab"))), "- uno\n  - dos");
  assert.equal(text(run(at("- uno\n  - d|os"), key("Shift-Tab"))), "- uno\n- dos");
});

test("tablas: moverse, crecer y mantener la cabecera", () => {
  const table = "| A | B |\n| --- | --: |\n| 1 | 2x |";
  const cursor = (state: EditorState, find: string) => {
    let found = 0;
    state.doc.descendants((node, pos) => void (node.isText && node.text === find && (found = pos)));
    return state.apply(state.tr.setSelection(TextSelection.create(state.doc, found)));
  };
  const start = at(table);
  const grown = run(cursor(start, "2x"), key("Tab"), insertInline(kbSchema.text("3")));
  assert.match(text(grown), /\| 1 +\| +2x \|\n\| 3 +\| +\|$/);
  // La fila nueva de arriba pasa a ser la cabecera, con la alineación de su columna.
  const above = run(cursor(start, "A"), addRowBefore);
  assert.deepEqual(above.doc.firstChild!.children.map((row) => row.firstChild!.type.name), ["table_header", "table_cell", "table_cell"]);
  assert.equal(readKbDoc(text(above)).doc.firstChild!.eq(above.doc.firstChild!), true);
  const without = run(cursor(start, "A"), deleteRow);
  assert.equal(without.doc.firstChild!.firstChild!.firstChild!.type.name, "table_header");
  // Borrar desde el borde de una celda no la junta con la vecina; Intro en la última fila sale.
  assert.equal(text(run(cursor(start, "2x"), key("Backspace"))), text(start));
  assert.equal(text(run(cursor(start, "2x"), key("Enter"), insertInline(kbSchema.text("fuera")))), `${text(start)}\n\nfuera`);
});

test("insertar pone el bloque en la línea vacía o debajo, y deja donde seguir", () => {
  const blank = EditorState.create({ doc: readKbDoc("").doc, plugins: [kbShapePlugin()] });
  assert.equal(run(blank, insertTable).doc.childCount, 2);
  assert.equal(text(run(blank, insertRule, insertInline(kbSchema.text("sigo")))), "---\n\nsigo");
  assert.equal(text(run(at("ho|la"), insertCodeBlock, insertInline(kbSchema.text("x = 1")))), "hola\n\n```\nx = 1\n```");
  assert.equal(insertTable(run(blank, insertTable)), false, "una tabla no cabe dentro de otra");
});

test("enlaces: poner, cambiar, quitar y rechazar los que no se pueden abrir", () => {
  assert.equal(text(run(at("ve a |noxy| ya"), setLink("noxy.mx", ""))), "ve a [noxy](https://noxy.mx) ya");
  assert.equal(text(run(at("ve a [no|xy](https://a.mx) ya"), setLink("https://b.mx", ""))), "ve a [noxy](https://b.mx) ya");
  assert.equal(text(run(at("ve a [no|xy](https://a.mx) ya"), removeLink)), "ve a noxy ya");
  assert.equal(text(run(at("ve |ya"), setLink("noxy.mx", "aquí"))), "ve [aquí](https://noxy.mx)ya");
  assert.equal(setLink("javascript:alert(1)", "")(at("|a|")), false);
});

test("una imagen elegida se reconoce para cambiar su descripción", () => {
  const state = at("![logo](https://noxy.mx/a.png)");
  const picked = state.apply(state.tr.setSelection(NodeSelection.create(state.doc, 1)));
  assert.deepEqual(activeFormats(picked).image, { pos: 1, alt: "logo" });
});

test("menú «/»: busca sin acentos, y no ofrece lo que no cabe", () => {
  const state = at("|");
  const keys = (query: string, from = state) => matchingInserts(from, query).map((item) => item.key);
  assert.deepEqual(keys("titulo"), ["h1", "h2", "h3"]);
  assert.deepEqual(keys("cod"), ["code"]);
  assert.deepEqual(keys("zzz"), []);
  assert.deepEqual([keys("graf"), keys("recuadro"), keys("flechas")], [["chart"], ["callout"], ["diagram"]]);
  assert.ok(!keys("", at("> [!NOTE]\n> den|tro")).includes("callout"));
  const table = run(EditorState.create({ doc: readKbDoc("").doc, plugins: [kbShapePlugin()] }), insertTable);
  assert.deepEqual(keys("tabla", table), []);
  assert.ok(!keys("", table).some((name) => /chart|callout|diagram/.test(name)));
});

test("menú «/»: se abre, sigue lo escrito y se cierra cuando no hay nada así", () => {
  const plugin = kbSlashPlugin({ listId: "x", choose: () => {} });
  let state = EditorState.create({ doc: readKbDoc("").doc, plugins: [plugin] });
  const type = (value: string) => (state = state.apply(state.tr.insertText(value)));
  type("/");
  assert.equal(kbSlashKey.getState(state)?.query, "");
  type("tab");
  assert.deepEqual(kbSlashKey.getState(state), { from: 1, to: 5, query: "tab", index: 0 });
  type("xyz");
  assert.equal(kbSlashKey.getState(state), null);
  // Escrita de golpe, como hacen algunos teclados, también abre; dentro de una palabra, al pegar o al borrar hasta ella, no.
  type(" hola /");
  assert.equal(kbSlashKey.getState(state)?.query, "");
  state = state.apply(state.tr.insertText("x ").setMeta(kbSlashKey, { close: true }));
  type("y/o");
  type("/");
  assert.equal(kbSlashKey.getState(state), null);
  state = state.apply(state.tr.insertText(" /").setMeta("paste", true));
  assert.equal(kbSlashKey.getState(state), null);
  type("a");
  state = state.apply(state.tr.delete(state.selection.from - 1, state.selection.from));
  assert.equal(kbSlashKey.getState(state), null);
});

test("un cambio de fuera solo toca los bloques distintos y se puede deshacer", () => {
  const state = at("uno|\n\ndos\n\ntres");
  const next = state.apply(replaceChangedBlocks(state, readKbDoc("uno\n\nDOS\n\ntres").doc)!);
  assert.equal(text(next), "uno\n\nDOS\n\ntres");
  assert.equal(next.doc.child(0), state.doc.child(0));
  assert.equal(next.selection.from, state.selection.from);
  assert.equal(text(run(next, undo)), "uno\n\ndos\n\ntres");
  assert.equal(text(run(next, undo, redo)), "uno\n\nDOS\n\ntres");
  assert.equal(replaceChangedBlocks(state, readKbDoc("uno\n\ndos\n\ntres").doc), null);
  assert.equal(text(state.apply(replaceChangedBlocks(state, readKbDoc("").doc)!)), "");
});

// ─── Pegar ────────────────────────────────────────────────────────────────────

const { window } = new JSDOM("");
const parse = (html: string) => new window.DOMParser().parseFromString(html, "text/html");
function pasted(html: string): string {
  const clean = cleanPastedHtml(html, parse);
  const doc: PMNode = PMParser.fromSchema(kbSchema).parse(parse(clean.html).body);
  return writeKbDoc(doc, readKbDoc("").source);
}

test("pegar de Google Docs", () => {
  const html = `<meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-1"><h2 dir="ltr"><span style="font-weight:700;">Plan</span></h2><p dir="ltr"><span style="font-weight:400;">Texto </span><span style="font-weight:700;">fuerte</span><span style="font-style:italic;"> y cursiva</span></p><ul><li dir="ltr" aria-level="1"><p role="presentation"><span>uno</span></p></li><ul><li dir="ltr" aria-level="2"><p role="presentation"><span>dentro</span></p></li></ul><li><p>dos</p></li></ul><br><div dir="ltr"><table><colgroup><col width="100"></colgroup><tbody><tr><td><p>A</p></td><td><p>B</p></td></tr><tr><td><p>1</p><p>2</p></td><td><p>3</p></td></tr></tbody></table></div></b>`;
  assert.equal(pasted(html).replace(/ +\|/g, " |"), "## Plan\n\nTexto **fuerte** *y cursiva*\n\n- uno\n  - dentro\n- dos\n\n| A | B |\n| - | - |\n| 1 2 | 3 |");
});

test("pegar de Word: listas dibujadas, título y celdas unidas", () => {
  const item = (level: number, mark: string, value: string) => `<p class="MsoListParagraph" style='text-indent:-.25in;mso-list:l0 level${level} lfo1'><![if !supportLists]><span style='mso-list:Ignore'>${mark}<span>&nbsp;&nbsp;</span></span><![endif]>${value}</p>`;
  const html = `<html><head><style>p{}</style></head><body><p class=MsoTitle>Informe</p>${item(1, "1.", "uno")}${item(2, "o", "dentro")}${item(1, "2.", "dos")}<p class=MsoNormal><b>Fin</b><o:p></o:p></p><table><tr><td colspan=2>Total</td></tr><tr><td>1</td><td>2</td></tr></table></body></html>`;
  assert.equal(pasted(html).replace(/ +\|/g, " |"), "# Informe\n\n1. uno\n   - dentro\n2. dos\n\n**Fin**\n\n| Total | |\n| - | - |\n| 1 | 2 |");
});

test("pegar de Notion: tareas y código", () => {
  assert.equal(pasted(`<ul><li>[ ] llamar</li><li>[x] enviar</li></ul><pre><code class="language-js">const a = 1;\nb()</code></pre>`), "- [ ] llamar\n- [x] enviar\n\n```js\nconst a = 1;\nb()\n```");
});

test("lo peligroso o ilegible no entra, y las imágenes perdidas se cuentan", () => {
  assert.equal(pasted(`<p>a<script>alert(1)</script><a href="javascript:alert(1)">b</a></p>`), "ab");
  const { droppedImages, html } = cleanPastedHtml(`<img src="file:///C:/a.png"><img src="data:image/png;base64,AA"><img src="https://noxy.mx/a.png"><li role="checkbox"><img src="data:x"></li>`, parse);
  assert.equal(droppedImages, 2);
  assert.match(html, /noxy\.mx\/a\.png/);
});

test("texto sin formato: Markdown se convierte; lo demás guarda sus renglones", () => {
  const read = (value: string, plain?: boolean) => writeKbDoc(kbSchema.nodes.doc.create(null, pastedTextSlice(value, plain).content), readKbDoc("").source);
  assert.equal(read("# Hola\n\n- uno\n- dos"), "# Hola\n\n- uno\n- dos");
  assert.equal(read("Calle 1\r\nCDMX\n\nTel. 55"), "Calle 1  \nCDMX\n\nTel. 55");
  assert.equal(read("# Hola", true), "\\# Hola");
  const flat = flatSlice(Slice.maxOpen(pastedTextSlice("uno\ndos\n\n- tres\n- cuatro").content));
  assert.equal(flat.textBetween(0, flat.size, "|"), "uno dos tres cuatro");
});

test("borrar el texto de un punto con otra lista dentro no rompe la lista", () => {
  for (const [before, after] of [["- [ ] |padre|\n  - [ ] hijo", "- - [ ] hijo"], ["- |padre|\n  - hijo", "- - hijo"], ["1. |padre|\n   - hijo", "1. - hijo"]]) {
    const state = at(before);
    const saved = text(state.apply(state.tr.deleteSelection()));
    assert.equal(saved, after);
    const again = readKbDoc(saved);
    assert.match(again.doc.firstChild!.type.name, /_list$/);
    assert.equal(writeKbDoc(again.doc, again.source), saved);
  }
});

test("borrar junto a un bloque intocable lo elige antes de quitarlo", () => {
  for (const [markdown, name] of [["<div>x</div>\n\n|despues", "Backspace"], ["antes|\n\n<div>x</div>", "Delete"]]) {
    const state = run(at(markdown), key(name));
    assert.ok(state.selection instanceof NodeSelection && state.selection.node.type.name === "raw_block");
    assert.match(text(state), /<div>x<\/div>/);
  }
  const middle = at("<div>x</div>\n\ndes|pues");
  assert.equal(key("Backspace")(middle), false);
});

test("cortar y pegar conserva las direcciones que no se abren; lo de fuera no puede colarlas", () => {
  const { document } = new JSDOM("").window;
  const { doc } = readKbDoc("[guia](docs/guia.md) ![x](foto.png) [web](https://a.b)");
  const box = document.createElement("div");
  box.append(DOMSerializer.fromSchema(kbSchema).serializeFragment(doc.content, { document }));
  assert.equal(box.querySelector("a")!.getAttribute("href"), "#");
  const back = PMParser.fromSchema(kbSchema).parse(box);
  assert.equal(writeKbDoc(back, readKbDoc("").source), "[guia](docs/guia.md) ![x](foto.png) [web](https://a.b)");
  const parse = (html: string) => new JSDOM(html).window.document;
  assert.doesNotMatch(cleanPastedHtml('<a href="https://a.b" data-kb-href="javascript:alert(1)">x</a>', parse).html, /data-kb/);
});

test("celdas unidas hacia abajo: cada dato sigue en su columna", () => {
  const html = "<table><tr><td>A</td><td>B</td></tr><tr><td rowspan=2>x</td><td>1</td></tr><tr><td>2</td></tr></table>";
  assert.equal(pasted(html).replace(/ +\|/g, " |"), "| A | B |\n| - | - |\n| x | 1 |\n| | 2 |");
});

test("recuadro: se pone, cambia de clase y se quita dejando su texto", () => {
  let state = run(at("ho|la"), insertCallout);
  assert.equal(text(state), "> [!NOTE]\n> hola");
  assert.equal(activeFormats(state).callout, "NOTE");
  state = run(state, setCallout("WARNING"));
  assert.equal(text(state), "> [!WARNING]\n> hola");
  state = run(state, setCallout(null));
  assert.equal(text(state), "hola");
  assert.equal(state.selection.$from.parentOffset, 2);
  assert.equal(setCallout(null)(state), false);
  // Se sale con Intro en un renglón vacío.
  state = run(at("> [!NOTE]\n> hola|"), key("Enter"), key("Enter"));
  state = state.apply(state.tr.insertText("fuera"));
  assert.equal(text(state), "> [!NOTE]\n> hola\n\nfuera");
});

test("gráfico: se pone, se cambia en su sitio, y borrar a su lado primero lo elige", () => {
  const chart = (value: string) => ({ kind: "chart" as const, type: "barras" as const, title: "", head: ["Canal", "Total"] as [string, string], rows: [{ label: "Instagram", value }] });
  let state = run(at("antes|"), putVisual(chart("46"), null));
  assert.match(text(state), /^antes\n\n```grafico\ntipo: barras\n\n\| Canal \| Total \|\n\| --- \| ---: \|\n\| Instagram \| 46 \|\n```$/);
  const pos = state.doc.firstChild!.nodeSize;
  state = run(state.apply(closeHistory(state.tr)), putVisual(chart("50"), pos));
  assert.match(text(state), /\| 50 \|/);
  assert.deepEqual(activeFormats(state).visual, { pos, visual: chart("50") });
  assert.match(text(run(state, undo)), /\| 46 \|/);
  assert.equal(putVisual(chart("1"), 0)(state), false);
  const beside = run(at("```mermaid\nflowchart TD\nA --> B\n```\n\n|x"), key("Backspace"));
  assert.ok(beside.selection instanceof NodeSelection && beside.selection.node.type.name === "visual");
});

test("copiar y pegar en la hoja conserva gráficos y recuadros; uno inventado desde fuera se queda en código", () => {
  const { document } = new JSDOM("").window;
  const markdown = "> [!TIP]\n> hola\n\n```mermaid\nflowchart TD\n  A --> B\n```";
  const box = document.createElement("div");
  box.append(DOMSerializer.fromSchema(kbSchema).serializeFragment(readKbDoc(markdown).doc.content, { document }));
  const parse = (html: string) => {
    const div = document.createElement("div");
    div.innerHTML = html;
    return PMParser.fromSchema(kbSchema).parse(div);
  };
  assert.equal(writeKbDoc(parse(box.innerHTML), readKbDoc("").source), markdown);
  const fake = parse('<pre data-kb-visual="grafico">tipo: nada</pre><aside data-callout="constructor">x</aside>');
  assert.deepEqual(fake.children.map((node) => node.type.name), ["code_block", "paragraph"]);
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Fragment, type Mark, type Node as PMNode } from "prosemirror-model";
import { kbSchema, normalizeKbUrl } from "./kb-doc-schema.ts";
import { kbBlocksText, readKbDoc, writeKbDoc } from "./kb-doc-markdown.ts";

const { nodes: N, marks: M } = kbSchema;
const p = (text: string) => N.paragraph.create(null, text ? kbSchema.text(text) : null);
const withBlock = (doc: PMNode, at: number, ...blocks: PMNode[]) => N.doc.create(null, Fragment.from([...doc.children.slice(0, at), ...blocks, ...doc.children.slice(at + 1)]));

/** Trozos con todos los formatos, escritos de las maneras raras que la gente (y otros programas) usa. */
const BLOCKS = [
  "Un párrafo con **negrita**, *cursiva*, ~~tachado~~, `código` y [enlace](https://noxy.mx \"Título\").",
  "Con __negrita vieja__ y _cursiva vieja_, y mi_archivo_final.",
  "Primera línea  \nsegunda línea\\\ntercera\nmisma tercera",
  "# Título con # dentro #",
  "Título subrayado\n===",
  "Otro subrayado\n---",
  "Se lee como texto\n----------",
  "###### Seis",
  "* uno\n* dos\n    * dentro\n* tres",
  "- a\n\n- b\n\n  segundo párrafo\n- c",
  "  - con sangría\n  - y otra\n    1. dentro\n    2. más",
  "3) tres\n4) cuatro",
  "+ más\n+ signos",
  "- [ ] pendiente\n- [x] hecho\n- normal",
  "> Una cita\n> sigue\n>\n> - con lista",
  "```js title=\"a\"\nconst a = `b`;\n\n```",
  "~~~\nvirgulillas\n~~~",
  "    código con sangría\n    dos líneas",
  "| A | B |\n|:--|--:|\n| 1 | con \\| barra |\n| 2 |",
  "| Con | HTML |\n| --- | --- |\n| a<br>b | **c** |",
  "***",
  "- - -",
  "------------",
  "<div class=\"x\">\n  html\n</div>",
  "Texto con <span>html</span> y nota[^1].",
  "[^1]: La nota.",
  "[ref]: https://noxy.mx",
  "Un [enlace por referencia][ref].",
  "![logo](https://noxy.mx/logo.png \"Logo\") y `icon:Mail01` seguido.",
  "Suelto https://noxy.mx/a_b_c y hola@noxy.mx",
  "Escapes \\*no cursiva\\* y 2 * 3 * 4 &amp; &copy;",
  "> [!NOTE]\n> **Acuerdo.** Tres videos\n>\n> - con lista",
  "> [!warning]  \n> En minúsculas\n> y dos renglones",
  "> [!TIP]\n>\n> - solo lista",
  "```grafico\ntipo: dona\ntitulo: Reparto\n| A | B |\n|-|-|\n| x \\| y | $1,200 |\n```",
  "```mermaid\ngraph LR\nA[Uno]-->|sí|B{Dos}\n```",
  "```mermaid\nsequenceDiagram\nA->>B: hola\n```",
  "1. uno\n1. uno otra vez\n   ```\n   dentro\n   ```",
];
const DOCS = [
  "",
  "\n\n",
  "\uFEFF# Con marca de bytes\n\ntexto",
  "---\ntitle: portada\n---\n\nTexto",
  "Con\r\nfin de línea\r\n\r\n* de\r\n* Windows\r\n",
  "Sin cerrar\n\n```\ncódigo",
  "\n\n  Con espacios   \n\n\n\ny huecos\n\n\n",
  "* a\n* b\n- c\n- d",
  "texto\tcon\ttabuladores\n\n-\ttab\n-\ttab dos",
  BLOCKS.join("\n\n"),
  BLOCKS.join("\n\n\n") + "\n",
];

/** Azar repetible: un fallo se puede volver a provocar. */
function seeded(seed: number) {
  let state = seed;
  return (max: number) => {
    state = (state * 1103515245 + 12345) & 0x7fffffff;
    return Math.floor((state / 0x7fffffff) * max) % max;
  };
}

describe("editor de Docs: abrir y guardar sin tocar", () => {
  it("devuelve cada documento carácter a carácter", () => {
    for (const text of [...DOCS, ...BLOCKS]) {
      const { doc, source } = readKbDoc(text);
      assert.equal(writeKbDoc(doc, source), text);
    }
  });
  it("entiende los formatos habituales y conserva entero lo que no representa", () => {
    const kind = (text: string) => readKbDoc(text).doc.firstChild!.type.name;
    assert.equal(kind(BLOCKS[0]), "paragraph");
    assert.equal(kind(BLOCKS[8]), "bullet_list");
    assert.equal(kind(BLOCKS[13]), "bullet_list");
    assert.equal(kind(BLOCKS[18]), "table");
    assert.equal(kind(BLOCKS[23]), "raw_block");
    assert.equal(kind("[ref]: https://noxy.mx"), "raw_block");
    const kept = readKbDoc(BLOCKS.join("\n\n")).doc.children.filter((node) => node.type === N.raw_block).map((node) => node.attrs.source);
    // El HTML, las notas al pie y los enlaces por referencia.
    assert.deepEqual(kept, [23, 24, 25, 26, 27].map((i) => BLOCKS[i]));
  });
});

describe("editor de Docs: editar una parte", () => {
  it("cambiar un párrafo deja idéntico todo lo demás", () => {
    const text = BLOCKS.join("\n\n\n");
    const { doc, source } = readKbDoc(text);
    for (let i = 0; i < doc.childCount; i++) {
      const out = writeKbDoc(withBlock(doc, i, p("Cambiado")), source);
      const from = source.blocks.slice(0, i).reduce((n, b) => n + b.raw.length + b.gapAfter.length, source.head.length);
      const rest = source.blocks.slice(i + 1).map((b) => b.raw + b.gapAfter).join("");
      assert.equal(out, `${text.slice(0, from)}Cambiado${i < doc.childCount - 1 ? source.blocks[i].gapAfter : ""}${rest}`, `bloque ${i}`);
    }
  });
  it("deshacer un cambio devuelve el texto original aunque el nodo sea otro", () => {
    const text = "* a\n* b\n\nHola __mundo__\n\n\nfin";
    const { doc, source } = readKbDoc(text);
    const copy = N.doc.create(null, doc.children.map((node) => kbSchema.nodeFromJSON(node.toJSON())));
    assert.equal(writeKbDoc(copy, source), text);
  });
  it("escribir debajo de un código sin cerrar no se lo traga", () => {
    const { doc, source } = readKbDoc("```\ncódigo");
    const out = writeKbDoc(withBlock(doc, 0, doc.firstChild!, p("debajo")), source);
    assert.equal(readKbDoc(out).doc.childCount, 2);
  });
  it("dos listas seguidas siguen siendo dos", () => {
    const { doc, source } = readKbDoc("- a\n\nmedio\n\n- b");
    const joined = N.doc.create(null, [doc.child(0), doc.child(2)]);
    assert.equal(readKbDoc(writeKbDoc(joined, source)).doc.childCount, 2);
  });
  it("un código con sangría no se mete en la lista de arriba", () => {
    const { doc, source } = readKbDoc("- a\n\nmedio\n\n    código");
    const out = readKbDoc(writeKbDoc(N.doc.create(null, [doc.child(0), doc.child(2)]), source)).doc;
    assert.deepEqual(out.children.map((node) => node.type.name), ["bullet_list", "code_block"]);
  });
  it("no ensucia el texto normal con barras", () => {
    const { source } = readKbDoc("");
    const line = "Mira mi_archivo_final en https://noxy.mx/a_b y escribe a hola@noxy.mx (50%)";
    assert.equal(writeKbDoc(N.doc.create(null, [p(line)]), source), line);
  });
  it("los espacios del borde salen de la negrita", () => {
    const { source } = readKbDoc("");
    const doc = N.doc.create(null, [N.paragraph.create(null, [kbSchema.text("a"), kbSchema.text(" b ", [M.strong.create()]), kbSchema.text("c")])]);
    assert.equal(writeKbDoc(doc, source), "a **b** c");
  });
});

/** Un documento cualquiera de los que se pueden escribir con el editor. */
function randomDoc(rand: (max: number) => number): PMNode {
  const words = ["hola", "a*b", "_x_", "1.", "#", "- no", "[x]", "fin!", "`", "|", "<b>", "\\", "ñandú", "&amp;", "~~", "2 > 1", "+", "="];
  const markSet = () => [M.strong, M.em, M.strike, M.code].filter(() => rand(5) === 0).map((type) => type.create());
  const text = (flat: boolean) => {
    const out: PMNode[] = [];
    for (let i = 0, n = 1 + rand(4); i < n; i++) {
      const marks: Mark[] = markSet();
      if (rand(6) === 0) marks.unshift(M.link.create({ href: "https://noxy.mx/a?b=1&c=(2)" }));
      out.push(kbSchema.text((i ? " " : "") + words[rand(words.length)] + (rand(2) ? ` ${words[rand(words.length)]}` : ""), marks));
      if (!flat && rand(7) === 0) out.push(N.hard_break.create());
      if (rand(9) === 0) out.push(N.icon.create({ name: "Mail01" }));
      if (rand(9) === 0) out.push(N.image.create({ src: "/api/kb/images/a", alt: "una [foto]" }));
    }
    return out;
  };
  const para = () => N.paragraph.create(null, text(false));
  const list = (depth: number): PMNode => {
    const items = Array.from({ length: 1 + rand(3) }, () =>
      N.list_item.create({ checked: rand(3) ? null : rand(2) === 0 }, [para(), ...(depth && rand(3) === 0 ? [list(depth - 1)] : [])]),
    );
    return rand(2) ? N.bullet_list.create(null, items) : N.ordered_list.create({ start: 1 + rand(3) }, items);
  };
  const block = (): PMNode => {
    const kind = rand(10);
    if (kind === 8) return N.callout.create({ kind: ["NOTE", "TIP", "CAUTION"][rand(3)] }, rand(3) ? [para(), ...(rand(2) ? [para()] : []), ...(rand(2) ? [list(0)] : [])] : [list(0)]);
    if (kind === 9) return N.visual.create({ lang: "mermaid", source: "flowchart TD\n  A --> B" });
    if (kind === 0) return N.heading.create({ level: 1 + rand(4) }, text(true));
    if (kind === 1) return list(2);
    if (kind === 2) return N.blockquote.create(null, [para(), ...(rand(2) ? [list(0)] : [])]);
    if (kind === 3) return N.code_block.create({ lang: rand(2) ? "js" : null }, kbSchema.text("a\n\n```\n  b"));
    if (kind === 4) return N.horizontal_rule.create();
    if (kind === 5) return N.table.create(null, [N.table_header, N.table_cell, N.table_cell].map((type) => N.table_row.create(null, [0, 1].map((c) => type.create({ align: c ? "right" : null }, rand(4) ? text(true) : null)))));
    return para();
  };
  return N.doc.create(null, Array.from({ length: 1 + rand(5) }, block));
}

/** Lo que se espera al volver a leer: Markdown no guarda los saltos ni los espacios de los bordes. */
const shape = (doc: PMNode) => writeKbDoc(doc, readKbDoc("").source);

describe("editor de Docs: escrituras al azar", () => {
  it("lo escrito se vuelve a leer igual", () => {
    for (let seed = 1; seed <= 1200; seed++) {
      const doc = randomDoc(seeded(seed));
      const text = shape(doc);
      const again = readKbDoc(text).doc;
      assert.equal(again.textContent.replace(/\s+/g, ""), doc.textContent.replace(/\s+/g, ""), `semilla ${seed}:\n${text}`);
      assert.deepEqual(again.children.map((node) => node.type.name), doc.children.map((node) => node.type.name), `semilla ${seed}:\n${text}`);
      assert.equal(shape(again), text, `semilla ${seed}`);
    }
  });
  it("mover, borrar e insertar bloques no altera los que quedan", () => {
    for (let seed = 1; seed <= 1200; seed++) {
      const rand = seeded(seed);
      const text = Array.from({ length: 2 + rand(5) }, () => BLOCKS[rand(BLOCKS.length)]).join(rand(2) ? "\n\n" : "\n\n\n");
      const { doc, source } = readKbDoc(text);
      const children = [...doc.children];
      for (let i = 0; i < 1 + rand(3); i++) {
        const at = rand(children.length);
        const kind = rand(3);
        if (kind === 0) children.splice(at, 0, p("Nuevo"));
        else if (kind === 1) children.push(...children.splice(at, 1));
        else if (children.length > 1) children.splice(at, 1);
      }
      const edited = N.doc.create(null, children);
      const out = writeKbDoc(edited, source);
      const count = (d: PMNode) => d.children.filter((node) => node.type !== N.raw_block).map((node) => node.textContent.replace(/\s+/g, " ").trim());
      // Una referencia sin su definición cambia de lectura, y es lo esperado: aquí solo se miran las demás.
      if (/\[ref\]|\[\^1\]/.test(text)) continue;
      assert.deepEqual(count(readKbDoc(out).doc), count(edited), `semilla ${seed}:\n${out}`);
    }
  });
});

describe("editor de Docs: selección y enlaces", () => {
  it("da el texto exacto de los bloques elegidos", () => {
    const text = "# Uno\n\nDos\n\n\n* tres\n* cuatro\n\nCinco";
    const { doc, source } = readKbDoc(text);
    for (const [from, to, want] of [[0, 1, "# Uno"], [1, 3, "Dos\n\n\n* tres\n* cuatro"], [3, 4, "Cinco"]] as const) {
      const got = kbBlocksText(doc, source, from, to);
      assert.equal(got.text, want);
      assert.equal(text.slice(got.start, got.end), want);
    }
  });
  it("completa direcciones y rechaza las que ejecutan código", () => {
    assert.equal(normalizeKbUrl(" noxy.mx/hola "), "https://noxy.mx/hola");
    assert.equal(normalizeKbUrl("hola@noxy.mx"), "mailto:hola@noxy.mx");
    assert.equal(normalizeKbUrl("https://noxy.mx"), "https://noxy.mx");
    for (const bad of ["javascript:alert(1)", " JavaScript:alert(1)", "data:text/html,x", "//otro.mx", "hola", "a b.mx", ""]) assert.equal(normalizeKbUrl(bad), null, bad);
  });
});

describe("editor de Docs: casos que no se pueden perder", () => {
  it("una fila más larga que la cabecera no se abre como tabla: se perdería lo que sobra", () => {
    const { doc } = readKbDoc("| A |\n| - |\n| 1 | SECRETO |");
    assert.deepEqual(doc.children.map((node) => node.type.name), ["raw_block"]);
  });
  it("código y negrita a la vez conservan los dos", () => {
    const both = N.paragraph.create(null, kbSchema.text("x", [M.strong.create(), M.code.create()]));
    assert.equal(writeKbDoc(N.doc.create(null, both), readKbDoc("").source), "**`x`**");
  });
  it("un bloque nuevo entre dos pegados no se funde con el de arriba", () => {
    const { doc, source } = readKbDoc("uno\n# T\n\nfin");
    assert.equal(writeKbDoc(withBlock(doc, 0, doc.child(0), p("z")), source), "uno\n\nz\n\n# T\n\nfin");
  });
  it("dos saltos seguidos no parten el párrafo", () => {
    const br = N.hard_break.create();
    const line = N.paragraph.create(null, [kbSchema.text("a"), br, br, kbSchema.text("b")]);
    const out = writeKbDoc(N.doc.create(null, line), readKbDoc("").source);
    assert.ok(readKbDoc(out).doc.eq(N.doc.create(null, line)), out);
  });
  it("ocho guiones debajo de un texto no lo hacen título, igual que al leer", () => {
    assert.equal(readKbDoc("Texto\n----------").doc.firstChild!.type, N.paragraph);
  });
});

it("un recuadro recién puesto y aún vacío no se pierde al guardar", () => {
  const { nodes } = kbSchema;
  const doc = nodes.doc.create(null, [nodes.paragraph.create(null, kbSchema.text("a")), nodes.callout.create({ kind: "WARNING" }, nodes.paragraph.create()), nodes.paragraph.create()]);
  const text = writeKbDoc(doc, readKbDoc("").source);
  assert.equal(text, "a\n\n> [!WARNING]");
  assert.equal(readKbDoc(text).doc.child(1).type.name, "callout");
});

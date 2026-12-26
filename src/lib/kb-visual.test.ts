import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Blockquote } from "mdast";
import { readKbCallout } from "./kb-callout.ts";
import { readKbDoc, writeKbDoc } from "./kb-doc-markdown.ts";
import { getMarkdownTheme, KB_MARKDOWN_THEMES } from "./kb-markdown-themes.ts";
import { parseKbMarkdown } from "./kb-pdf-markdown.ts";
import { chartProblems, describeKbVisual, kbNumber, pasteChartRows, readKbVisual, writeKbVisual, type KbChart, type KbDiagram } from "./kb-visual.ts";
import { chartTicks, kbInk, kbScene, textWidth, wrapText, type KbScene } from "./kb-visual-scene.ts";
import { kbWordCount, stripMarkdown } from "./kb-search-snippet.ts";
import { markdownToNotionBlocks } from "./notion-blocks.ts";

const chart = (type: KbChart["type"], ...rows: [string, string][]): KbChart => ({ kind: "chart", type, title: "Contactos por canal", head: ["Canal", "Contactos"], rows: rows.map(([label, value]) => ({ label, value })) });
const flow = (...lines: string[]) => readKbVisual("mermaid", ["flowchart TD", ...lines].join("\n")) as KbDiagram;

describe("números", () => {
  it("lee los números como los escribe una persona", () => {
    const cases: [string, number][] = [["46", 46], ["1,200", 1200], ["$1,200.50", 1200.5], ["$ 1,234,567", 1234567], ["45 %", 45], ["-3", -3], ["−3.5", -3.5], ["-$20", -20], ["$-20", -20], ["1,5", 1.5], ["1.200,50", 1200.5], ["1.234.567", 1234567], [".5", 0.5], ["0", 0], ["MXN 300", 300], ["300 MXN", 300]];
    for (const [text, value] of cases) assert.equal(kbNumber(text), value, text);
  });
  it("lo que no es un número no lo es", () => {
    for (const text of ["", "abc", "12 citas", "1-2", "--3", "-$-3", "1.2.3", "1,2,3", "$", "%", "∞", "1e9", "12/01", `1${"0".repeat(308)}`, `0.${"0".repeat(320)}1`]) assert.equal(kbNumber(text), null, text);
  });
});

describe("gráfico ⇄ texto", () => {
  it("leer lo escrito da el mismo gráfico, con barras y contrabarras en los nombres", () => {
    const original = chart("dona", ["Instagram | Reels", "46"], ["C:\\fotos", "$1,200"], ["fin \\", "3"]);
    assert.deepEqual(readKbVisual("grafico", writeKbVisual(original)), original);
    const plain = { ...original, title: "" };
    assert.deepEqual(readKbVisual("grafico", writeKbVisual(plain)), plain);
  });
  it("acepta el tipo y el título con acentos y mayúsculas", () => {
    assert.equal((readKbVisual("grafico", "Tipo: Líneas\nTítulo: Ventas\n| Mes | Total |\n|---|---|\n| Enero | 3 |") as KbChart).type, "lineas");
  });
  it("lo que no se entiende entero no es un gráfico", () => {
    const table = "| A | B |\n| --- | --- |\n";
    for (const text of ["", "tipo: barras", `tipo: tarta\n${table}| x | 1 |`, `tipo: barras\n${table}`, `tipo: barras\n${table}| x | uno |`, `tipo: barras\n${table}| x | 1 | 2 |`, `tipo: barras\ncolor: rojo\n${table}| x | 1 |`, `tipo: barras\ntipo: dona\n${table}| x | 1 |`, `tipo: barras\n${table}| x | 1 |\ny algo más`, `tipo: constructor\n${table}| x | 1 |`]) assert.equal(readKbVisual("grafico", text), null, text);
    assert.equal(readKbVisual("js", writeKbVisual(chart("barras", ["a", "1"]))), null);
  });
  it("señala la celda que falla", () => {
    assert.deepEqual(chartProblems(chart("barras", ["Instagram", "46"], ["Correo", "muchos"], ["", ""])).cells, [
      { row: 1, field: "value", message: "No es un número" },
      { row: 2, field: "label", message: "Falta el nombre" },
      { row: 2, field: "value", message: "Falta el número" },
    ]);
    assert.equal(chartProblems(chart("dona", ["a", "-1"], ["b", "2"])).cells[0].message, "Una dona no admite números negativos");
    assert.match(chartProblems(chart("dona", ["a", "0"])).whole!, /mayor que cero/);
    assert.match(chartProblems(chart("barras", ...Array.from({ length: 25 }, (_, i): [string, string] => [`d${i}`, "1"]))).whole!, /hasta 24/);
  });
  it("pega desde una hoja de cálculo, sin la cabecera", () => {
    const empty = [{ label: "", value: "" }];
    assert.deepEqual(pasteChartRows(empty, "Canal\tContactos\r\nInstagram\t46\r\nCorreo\t24\r\n", 0, "label"), [{ label: "Instagram", value: "46" }, { label: "Correo", value: "24" }]);
    assert.deepEqual(pasteChartRows([{ label: "a", value: "" }, { label: "b", value: "" }], "1\n2", 0, "value"), [{ label: "a", value: "1" }, { label: "b", value: "2" }]);
    assert.equal(pasteChartRows(empty, "Instagram", 0, "label"), null);
  });
});

describe("diagrama ⇄ texto", () => {
  it("leer lo escrito da el mismo diagrama, con signos raros en los textos", () => {
    const original: KbDiagram = {
      kind: "diagram", direction: "TD",
      steps: [{ id: "n1", text: "Llega \"alguien\" #1", shape: "extremo" }, { id: "n2", text: "¿Precio < $100 | IVA?", shape: "decision" }, { id: "n3", text: "Enviar [borrador] (v2) `x`", shape: "paso" }],
      arrows: [{ from: "n1", to: "n2", label: "" }, { from: "n2", to: "n3", label: "Sí | claro" }, { from: "n3", to: "n1", label: "volver" }],
    };
    assert.deepEqual(readKbVisual("mermaid", writeKbVisual(original)), original);
  });
  it("lee el Mermaid de pasos y flechas que escriben otros programas", () => {
    const read = readKbVisual("mermaid", "graph LR;\n  A[Inicio] --> B{¿Paga?} -->|Sí| C([Fin]);\n  B -- No --> D\n");
    assert.deepEqual(read, {
      kind: "diagram", direction: "LR",
      steps: [{ id: "A", text: "Inicio", shape: "paso" }, { id: "B", text: "¿Paga?", shape: "decision" }, { id: "C", text: "Fin", shape: "extremo" }, { id: "D", text: "D", shape: "paso" }],
      arrows: [{ from: "A", to: "B", label: "" }, { from: "B", to: "C", label: "Sí" }, { from: "B", to: "D", label: "No" }],
    });
  });
  it("con cualquier otra cosa de Mermaid no se entiende, y no se toca", () => {
    for (const text of ["", "sequenceDiagram\nA->>B: hola", "flowchart TD", "flowchart BT\nA-->B", ...["A---B", "A-.->B", "A==>B", "A & B-->C", "subgraph x\nA-->B\nend", "%% nota\nA-->B", "style A fill:#f00", "A[uno]-->B\nA[dos]", "A-->A", "A[[doble]]", "A-->", "click A \"https://x.mx\"", "A:::rojo-->B"].map((body) => `flowchart TD\n${body}`)]) assert.equal(readKbVisual("mermaid", text), null, text);
  });
  it("se cuenta en palabras", () => {
    assert.equal(describeKbVisual(flow("A[Uno] -->|sí| B[Dos]", "C[Suelto]")), "Diagrama. De «Uno» a «Dos» (sí); «Suelto».");
  });
});

/** Nada fuera del dibujo, ningún número roto. */
function inside(scene: KbScene, what: string) {
  for (const shape of scene.shapes) {
    const points: [number, number][] =
      shape.kind === "path" ? shape.points
      : shape.kind === "rect" ? [[shape.x, shape.y], [shape.x + shape.w, shape.y + shape.h]]
      : shape.kind === "circle" ? [[shape.x, shape.y]]
      : [[shape.x - textWidth(shape.text, shape.size, shape.bold) * { start: 0, middle: 0.5, end: 1 }[shape.anchor], shape.y - shape.size], [shape.x + textWidth(shape.text, shape.size, shape.bold) * { start: 1, middle: 0.5, end: 0 }[shape.anchor], shape.y]];
    for (const [x, y] of points) assert.ok(x >= -1 && x <= scene.width + 1 && y >= -2 && y <= scene.height + 1, `${what}: ${JSON.stringify(shape)} fuera de ${scene.width}×${scene.height}`);
  }
}
type Rect = { x: number; y: number; w: number; h: number };
const boxes = (scene: KbScene): Rect[] =>
  scene.shapes.flatMap((shape) => (shape.kind === "rect" && shape.fill === "soft" ? [shape] : shape.kind === "path" && shape.fill === "soft" ? [{ x: Math.min(...shape.points.map(([x]) => x)), y: Math.min(...shape.points.map(([, y]) => y)), w: Math.max(...shape.points.map(([x]) => x)) - Math.min(...shape.points.map(([x]) => x)), h: Math.max(...shape.points.map(([, y]) => y)) - Math.min(...shape.points.map(([, y]) => y)) }] : []));

describe("dibujo", () => {
  const long = "Un nombre larguísimo que no cabe en una sola línea del teléfono ni queriendo";
  it("ningún gráfico se sale, ni en el teléfono ni con textos largos", () => {
    for (const width of [250, 330, 708]) {
      for (const type of ["barras", "lineas", "dona"] as const) {
        for (const rows of [[["a", "1"]], [["Instagram", "46"], [long, "$1,234,567.89"], ["Correo", "0"]], Array.from({ length: 24 }, (_, i) => [`Dato ${i}`, String(i * 37)])] as [string, string][][]) inside(kbScene(chart(type, ...rows), width), `${type} ${width} ${rows.length}`);
      }
      inside(kbScene(chart("barras", ["sube", "10"], ["baja", "-30"]), width), "negativos");
      inside(kbScene(chart("lineas", ["sube", "10"], ["baja", "-30"]), width), "negativos");
      inside(kbScene(chart("lineas", ["a", "0"], ["b", "0"]), width), "todo cero");
    }
  });
  it("las barras miden lo que dicen, desde el cero", () => {
    const bars = kbScene(chart("barras", ["a", "100"], ["b", "50"], ["c", "0"], ["d", "-100"]), 400).shapes.flatMap((shape) => (shape.kind === "path" && shape.fill === "main" ? [shape.points.map(([x]) => x)] : []));
    assert.deepEqual(bars.map((xs) => [Math.round(Math.min(...xs)), Math.round(Math.max(...xs))]), [[200, 400], [200, 300], [0, 200]]);
  });
  it("el eje siempre lleva el cero y marcas redondas", () => {
    assert.deepEqual(chartTicks([46, 24]), [0, 20, 40, 60]);
    assert.deepEqual(chartTicks([-30, 10]), [-40, -20, 0, 20]);
    assert.deepEqual(chartTicks([0]), [0, 1]);
    assert.ok(chartTicks([0.001, 0.0024]).length <= 6);
  });
  it("una dona de más de ocho partes junta las menores", () => {
    const scene = kbScene(chart("dona", ...Array.from({ length: 12 }, (_, i): [string, string] => [`P${i}`, `${i + 1} %`])), 708);
    const texts = scene.shapes.flatMap((shape) => (shape.kind === "text" ? [shape.text] : []));
    assert.ok(texts.includes("Otros (5)") && texts.includes("15 %"), texts.join());
    assert.equal(scene.shapes.filter((shape) => shape.kind === "path").length, 8);
  });
  it("los pasos no se pisan ni se salen, y las flechas no pasan por encima de ninguno", () => {
    const cases = [
      flow("A --> B --> C"),
      flow(`A[Llega un contacto] --> B{¿Tiene presupuesto?}`, "B -->|Sí| C[Agendar cita]", `B -->|No| D["${long}"]`, "C --> E([Fin])", "D --> E", "E -->|repetir| A"),
      flow("A --> B", "A --> C", "A --> D", "A --> E", "B --> F", "E --> F", "A -->|directo| F"),
      flow("A --> B", "B --> A", "C[solo]"),
      flow("A --> C", "A --> D", "B --> C", "B -->|b| D", "D --> B"),
    ];
    for (const width of [250, 330, 708]) {
      for (const [n, diagram] of cases.entries()) {
        const scene = kbScene(diagram, width);
        inside(scene, `diagrama ${n} ${width}`);
        const all = boxes(scene);
        assert.equal(all.length, diagram.steps.length);
        all.forEach((a, i) => all.slice(i + 1).forEach((b) => assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `se pisan en ${n}`)));
        for (const shape of scene.shapes) {
          if (shape.kind !== "path" || shape.closed) continue;
          shape.points.slice(1).forEach(([x2, y2], i) => {
            const [x1, y1] = shape.points[i];
            for (let t = 0; t <= 1; t += 0.1) for (const box of all) assert.ok(!(x1 + (x2 - x1) * t > box.x + 1 && x1 + (x2 - x1) * t < box.x + box.w - 1 && y1 + (y2 - y1) * t > box.y + 1 && y1 + (y2 - y1) * t < box.y + box.h - 1), `una flecha cruza un paso en ${n}`);
          });
        }
      }
    }
  });
  it("cabe en el teléfono con dos caminos; con más, se ensancha", () => {
    assert.equal(kbScene(flow("A --> B", "A --> C"), 330).width, 330);
    assert.ok(kbScene(flow("A --> B", "A --> C", "A --> D", "A --> E"), 330).width > 330);
  });
  it("parte las palabras larguísimas y no pierde letras", () => {
    const text = "x".repeat(90);
    const lines = wrapText(text, 100, 14);
    assert.equal(lines.join(""), text);
    assert.ok(lines.every((line) => textWidth(line, 14) <= 100));
  });
  it("un texto enorme sin espacios se dibuja enseguida", () => {
    const text = "https://noxy.mx/" + "a".repeat(20_000);
    const start = performance.now();
    kbScene(flow(`A["${text}"] --> B`), 330);
    for (const type of ["barras", "lineas", "dona"] as const) kbScene(chart(type, [text, "1"], ["b", "2"]), 330);
    assert.ok(performance.now() - start < 1000);
  });
  it("ningún texto preparado cuelga la lectura, el buscador ni el contador", () => {
    const gap = " ".repeat(200_000);
    const start = performance.now();
    for (const line of [`a[${gap}(`, `a -- ${gap}(`, `a${gap};x`, "a --> ".repeat(30_000), "a[" + "x ".repeat(90_000)]) assert.equal(readKbVisual("mermaid", `flowchart TD\n${line}`), null);
    for (const text of [`a${"\n".repeat(200_000)}b`, ">".repeat(200_000), `>${gap}[!`, "- ".repeat(100_000)]) {
      stripMarkdown(text);
      kbWordCount(text);
      markdownToNotionBlocks(text);
    }
    assert.ok(performance.now() - start < 2000, String(performance.now() - start));
  });
  it("«0,500» es medio y «1,500» son mil quinientos", () => {
    assert.deepEqual(["0,500", "1,500", "0.500", "12,500", "-0,250"].map(kbNumber), [0.5, 1500, 0.5, 12500, -0.25]);
  });
  it("un diagrama horizontal va de izquierda a derecha si cabe; en el teléfono, de arriba abajo", () => {
    const read = (code: string) => kbScene(readKbVisual("mermaid", code)!, 700);
    const boxes = (scene: ReturnType<typeof kbScene>) => scene.shapes.flatMap((shape) => (shape.kind === "rect" && shape.stroke ? [shape] : []));
    const code = "flowchart LR\n  a[Uno] -->|sí| b[Dos]\n  a --> c[Tres]\n  b --> d[Cuatro]\n  c --> d";
    const [a, b, c, d] = boxes(read(code));
    assert.ok(a.x + a.w < b.x && b.x === c.x && b.y + b.h < c.y && c.x + c.w < d.x);
    const phone = boxes(kbScene(readKbVisual("mermaid", code)!, 330));
    assert.ok(phone[0].y + phone[0].h < phone[1].y);
    // Sin flechas no hay columnas que ordenar: en fila, como siempre.
    const loose = boxes(read("flowchart LR\n  a[Uno]\n  b[Dos]"));
    assert.equal(loose[0].y, loose[1].y);
    // Una flecha que vuelve, o que salta una columna, necesita el otro dibujo.
    for (const more of ["\n  d --> a", "\n  a --> d"]) assert.ok(boxes(read(code + more))[0].y < boxes(read(code + more))[1].y);
    assert.ok(boxes(read(code.replace("LR", "TD")))[0].y < boxes(read(code.replace("LR", "TD")))[1].y);
  });
  it("el PDF no corta un diagrama por los textos de sus flechas", () => {
    const scene = kbScene(flow("a -->|sí| c\na -->|no| d\nb -->|sí| c\nb -->|no| d"), 660);
    const texts = scene.shapes.flatMap((shape) => (shape.kind === "text" && shape.size === 12 ? [shape] : []));
    assert.equal(texts.length, 4);
    for (const at of scene.breaks) for (const { y } of texts) assert.ok(at < y - 12 || at > y + 4, `${at} ${y}`);
  });
  it("un texto de varios megas en una caja no agota la memoria", () => {
    const text = "hola ".repeat(800_000);
    kbScene(flow(`a["${text}"] -->|"${text}"| b`), 660);
    kbScene(chart("barras", [text, "1"]), 660);
  });
  it("todos los temas dan colores completos", () => {
    for (const theme of KB_MARKDOWN_THEMES) for (const ink of ["text", "main", "soft", "edge", "grid", "page", 0, 9] as const) assert.match(kbInk(theme)(ink), /^#[0-9a-f]{6}$/i, `${theme.id} ${ink}`);
    assert.notEqual(kbInk(getMarkdownTheme("midnight"))(0), kbInk(getMarkdownTheme("minimal"))(0));
  });
});

describe("recuadros", () => {
  const read = (source: string) => readKbCallout(parseKbMarkdown(source).children[0] as Blockquote, source);
  it("reconoce los de GitHub y no una cita normal", () => {
    assert.equal(read("> [!NOTE]\n> hola")?.kind, "NOTE");
    assert.equal(read("> [!tip]\n>\n> - uno")?.kind, "TIP");
    assert.equal(read("> [!WARNING]")?.children.length, 0);
    for (const text of ["> hola", "> [!NOTE] en la misma línea", "> \\[!NOTE]\n> hola", "> [!OTRO]\n> hola", "> [!constructor]\n> hola"]) assert.equal(read(text), null, text);
  });
});

describe("en el editor y en Notion", () => {
  const visual = "```grafico\ntipo: barras\n\n| Canal | Contactos |\n| --- | ---: |\n| Instagram | 46 |\n```";
  const MD = ["Antes", "> [!NOTE]\n> **Acuerdo.** Tres videos.\n>\n> - uno", visual, "```mermaid\nflowchart TD\n  A --> B\n```", "```mermaid\npie\n  \"a\" : 1\n```", "Después"].join("\n\n");
  it("son piezas propias; lo que no se entiende sigue siendo código; y nada cambia al abrir ni al editar otro párrafo", () => {
    const { doc, source } = readKbDoc(MD);
    assert.deepEqual(doc.children.map((node) => node.type.name), ["paragraph", "callout", "visual", "visual", "code_block", "paragraph"]);
    assert.equal(writeKbDoc(doc, source), MD);
    const other = doc.type.create(null, [readKbDoc("Cambiado").doc.firstChild!, ...doc.children.slice(1)]);
    assert.equal(writeKbDoc(other, source), MD.replace("Antes", "Cambiado"));
  });
  it("un recuadro escrito de nuevo se vuelve a leer igual", () => {
    for (const text of ["> [!NOTE]\n> hola", "> [!TIP]\n>\n> - uno\n> - dos", "> [!CAUTION]\n> uno\n>\n> 1. dos", "> [!NOTE]\n> **a** b\n>\n> > cita", "> [!NOTE]\n> \\# no es título", "> [!NOTE]\n> 1\\. no es lista"]) {
      const { doc } = readKbDoc(text);
      const again = writeKbDoc(doc, readKbDoc("").source);
      assert.equal(again, text);
      assert.ok(readKbDoc(again).doc.eq(doc));
    }
    // Quien escribe «[!NOTE]» en una cita normal escribe texto.
    const quote = readKbDoc("> \\[!NOTE]\n> hola").doc;
    assert.equal(quote.firstChild!.type.name, "blockquote");
    assert.ok(readKbDoc(writeKbDoc(quote, readKbDoc("").source)).doc.eq(quote));
  });
  it("el contador cuenta lo que se lee, no el texto de los dibujos", () => {
    assert.equal(kbWordCount("Hola a todos\n\n> [!NOTE]\n> un aviso\n\n```grafico\ntipo: barras\n```\n\n- fin | 3\n\n```js\ncódigo\n```"), 8);
  });
  it("tampoco cuenta los dibujos de dentro de un recuadro ni con otra valla", () => {
    assert.equal(kbWordCount("uno\n\n> [!NOTE]\n> ```grafico\n> tipo: barras\n> | x | 1 |\n> ```\n> dos"), 2);
    assert.equal(kbWordCount("uno\n\n~~~mermaid\nflowchart TD\n a[x]\n~~~"), 1);
  });
  it("un gráfico dentro de un recuadro llega a Notion como tabla, detrás", () => {
    const blocks = markdownToNotionBlocks(`> [!TIP]\n> Mira\n>\n${visual.replace(/^/gm, "> ")}\n\nfin`);
    assert.deepEqual(blocks.map((block) => block.type), ["callout", "table", "paragraph"]);
    assert.doesNotMatch(JSON.stringify(blocks), /grafico/);
  });
  it("a Notion van el recuadro, los datos en una tabla y el diagrama", () => {
    const blocks = markdownToNotionBlocks(MD);
    assert.deepEqual(blocks.map((block) => block.type), ["paragraph", "callout", "table", "code", "code", "paragraph"]);
    assert.equal((blocks[2].table as { children: unknown[] }).children.length, 2);
    assert.equal((blocks[3].code as { language: string }).language, "mermaid");
    assert.match(JSON.stringify(blocks[1]), /Acuerdo\. Tres videos\./);
  });
});

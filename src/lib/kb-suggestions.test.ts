import test from "node:test";
import { JSDOM } from "jsdom";
import { applySuggestionHighlights, readProseSelection } from "./kb-suggestion-anchors.ts";
import assert from "node:assert/strict";
import { rebaseAnchors } from "./kb-anchor-rebase.ts";
import { buildMarkdownIndex as readIndex, compactText } from "./kb-markdown-index.ts";
import { anchorSuggestion, applySuggestionToContent, shiftAnchor } from "./kb-suggestions.ts";
import { kbNewExposure, type KbListRow } from "./kb-list.ts";

const buildMarkdownIndex = (content: string) => {
  const index = readIndex(content);
  assert.ok(index);
  return index;
};
const suggestionChangeProblem = (content: string, selectedText: string, startOffset: number) => {
  const result = applySuggestionToContent(content, { type: "DELETE", selectedText, startOffset, suggestedText: null });
  return result.ok ? null : result.reason;
};

type Type = "REPLACE" | "DELETE" | "COMMENT";
/** Elige la aparición número `nth` de un texto visible y propone un cambio, como hace la vista del cliente. */
function propose(content: string, selectedText: string, suggestedText: string | null, nth = 0, type: Type = suggestedText === null ? "DELETE" : "REPLACE") {
  const index = buildMarkdownIndex(content);
  let at = -1;
  for (let i = 0; i <= nth; i++) at = index.chars.indexOf(compactText(selectedText), at + 1);
  assert.notEqual(at, -1, "el texto elegido no se ve en la página");
  return { type, selectedText, suggestedText, startOffset: index.start[at] };
}
function apply(content: string, selected: string, suggested: string | null, nth = 0): string {
  const result = applySuggestionToContent(content, propose(content, selected, suggested, nth));
  assert.ok(result.ok, result.ok ? "" : result.reason);
  return result.content;
}

test("cambia la aparición elegida, no la primera", () => {
  assert.equal(apply("El pago es mensual.\nEl plazo es mensual.", "mensual", "anual", 1), "El pago es mensual.\nEl plazo es anual.");
});

test("lo que se ve coincide con el Markdown: marcas, escapes, entidades, citas, código e iconos", () => {
  const seen = (md: string) => buildMarkdownIndex(md).chars;
  assert.equal(seen("# Hola **mundo**\n\n- [un](https://a.b) *dos*\n- [ ] tres"), "Holamundoundostres");
  assert.equal(seen("a \\* b &amp; c & d"), "a*b&c&d");
  assert.equal(seen("> uno\n> dos"), "unodos");
  assert.equal(seen("`npm test` `icon:Home01` fin"), "npmtestfin");
  assert.equal(seen("```js\nconst j = 1\n```"), "constj=1");
  assert.equal(seen("| a | b |\n|---|---|\n| 1 | **2** |"), "ab12");
});

test("un cambio que cruza formato no deja marcas sueltas", () => {
  const md = "Texto con **negrita**, un [enlace](https://a.b) y fin";
  assert.equal(apply(md, "Texto con negrita", "Texto con fuerza"), "Texto con fuerza, un [enlace](https://a.b) y fin");
  assert.equal(apply(md, "un enlace", "un botón"), "Texto con **negrita**, un botón y fin");
  assert.equal(apply("a **bcd efg** h", "a bcd", "x"), "x **efg** h");
  assert.equal(apply("a **bcd efg** h", "efg h", "x"), "a **bcd** x");
  assert.equal(apply("**a *b c* d**", "a b", "z"), "**z *c* d**");
});

test("lo que no cambia conserva su negrita, su enlace y su lista", () => {
  assert.equal(apply("- **uno**\n- dos\n- tres", "uno\ndos", "uno\ncuatro"), "- **uno**\n- cuatro\n- tres");
  assert.equal(apply("ver [la guía](u) hoy", "ver la guía hoy", "ver la guía mañana"), "ver [la guía](u) mañana");
  assert.equal(apply("uno dos", "uno dos", "uno nuevo dos"), "uno nuevo dos");
});

test("quitar texto no deja dos espacios ni rompe la lista", () => {
  assert.equal(apply("uno dos tres", "dos", null), "uno tres");
  assert.equal(apply("- uno\n- dos\n- tres", "uno\ndos", null).includes("tres"), true);
  assert.equal(apply("a **b** c", "b", null), "a c");
});

test("dentro de una celda se puede; entre celdas o a medio bloque de código, no", () => {
  const md = "| a | b |\n|---|---|\n| uno | dos |\n\nfin";
  assert.equal(apply(md, "uno", "x|y\nz"), "| a | b |\n|---|---|\n| x\\|y z | dos |\n\nfin");
  assert.match(suggestionChangeProblem(md, "uno dos", propose(md, "uno dos", null).startOffset) ?? "", /rompería el formato/);
  const code = "antes\n\n```\nuno\ndos\n```";
  assert.equal(apply(code, "uno", "tres"), "antes\n\n```\ntres\ndos\n```");
  assert.notEqual(suggestionChangeProblem(code, "antes uno", propose(code, "antes uno", null).startOffset), null);
});

test("si el texto se movió vale cuando es único; si hay varios, no se adivina", () => {
  const moved = applySuggestionToContent("Nuevo inicio. El plazo es mensual.", { type: "REPLACE", selectedText: "mensual", suggestedText: "anual", startOffset: 12 });
  assert.ok(moved.ok && moved.content === "Nuevo inicio. El plazo es anual.");
  const several = applySuggestionToContent("Nuevo. Pago mensual, plazo mensual.", { type: "REPLACE", selectedText: "mensual", suggestedText: "anual", startOffset: 1 });
  assert.ok(!several.ok && /varias veces/.test(several.reason));
  // «pago» ya no está: no vale el que hay dentro de «pagos».
  const inside = applySuggestionToContent("Hay pagos.", { type: "DELETE", selectedText: "pago", suggestedText: null, startOffset: 0 });
  assert.equal(inside.ok, false);
});

test("una tanda de sugerencias se aplica en cualquier orden", () => {
  const md = "Pago **mensual** y plazo mensual, con revisión mensual.";
  const batch = [propose(md, "mensual", "trimestral", 0), propose(md, "mensual", "anual", 1), propose(md, "mensual", null, 2)];
  for (const order of [[0, 1, 2], [2, 1, 0], [1, 0, 2], [1, 2, 0]]) {
    const pending = batch.map((item) => ({ ...item }));
    let content = md;
    for (const i of order) {
      const result = applySuggestionToContent(content, pending[i]);
      assert.ok(result.ok, `orden ${order}, paso ${i}`);
      content = result.content;
      // Lo mismo que hace la ruta al aplicar.
      pending.forEach((item, j) => { if (j !== i) item.startOffset = shiftAnchor({ startOffset: item.startOffset, endOffset: item.startOffset + "mensual".length }, result.edits).startOffset ?? 0; });
    }
    assert.equal(content, "Pago trimestral y plazo anual, con revisión.");
  }
});

test("una nota se guarda y se resuelve aunque no se encuentre su texto", () => {
  const input = { type: "COMMENT" as const, selectedText: "no existe", suggestedText: null, startOffset: null };
  assert.deepEqual(anchorSuggestion("hola", input), { ok: true, startOffset: null, endOffset: null });
  assert.equal(applySuggestionToContent("hola", input).ok, true);
  assert.equal(anchorSuggestion("hola", { ...input, type: "DELETE" }).ok, false);
});

const row = (id: string, parentId: string | null, link = false, sharesChildren = link): KbListRow => ({ id, title: id, parentId, isFolder: true, updatedAt: "2026-01-01", isShared: link, sharesChildren });

test("mover avisa solo si alguien nuevo podrá abrir la página", () => {
  const rows = new Map([row("publica", null, true), row("dentro", "publica"), row("sola", null, true, false), row("privada", null), row("p", "privada"), row("q", "dentro")].map((r) => [r.id, r]));
  assert.equal(kbNewExposure(rows, "p", "dentro")?.id, "publica");
  assert.equal(kbNewExposure(rows, "p", "sola"), null);
  assert.equal(kbNewExposure(rows, "q", "publica"), null);
  assert.equal(kbNewExposure(rows, "q", null), null);
});

test("dos sugerencias sobre la misma palabra: la segunda no salta a otra frase", () => {
  const md = "Pago mensual.\n\nRevisión mensual.";
  const first = propose(md, "mensual", "anual");
  const done = applySuggestionToContent(md, first);
  assert.ok(done.ok);
  const second = { ...propose(md, "mensual", "trimestral"), ...shiftAnchor({ startOffset: first.startOffset, endOffset: first.startOffset + 7 }, done.edits) };
  assert.equal(applySuggestionToContent(done.content, second as typeof first).ok, false);
});

test("si el equipo edita a mano, la sugerencia sigue a su frase", () => {
  const table = (rows: string[]) => `| a | b |\n|---|---|\n${rows.map((r) => `| ${r} | Sí |`).join("\n")}`;
  const before = table(["A1", "A2", "A3"]);
  const at = before.indexOf("Sí", before.indexOf("A2"));
  const [moved] = rebaseAnchors(before, table(["A2", "A3"]), [{ startOffset: at, endOffset: at + 2 }]);
  const result = applySuggestionToContent(table(["A2", "A3"]), { type: "REPLACE", selectedText: "Sí", suggestedText: "No", startOffset: moved.startOffset });
  assert.ok(result.ok && /A2 \| No/.test(result.content));
  // Poner en negrita no cambia lo que se lee; cambiar la palabra, sí.
  const [bold] = rebaseAnchors("un plazo corto", "un **plazo** corto", [{ startOffset: 3, endOffset: 8 }]);
  assert.deepEqual(bold, { startOffset: 5, endOffset: 10 });
  assert.equal(rebaseAnchors("un plazo corto", "un pago corto", [{ startOffset: 3, endOffset: 8 }])[0].startOffset! < 0, true);
});

test("quitar la primera o la última palabra de una negrita no deja asteriscos", () => {
  assert.equal(apply("**Entrega final:** lunes", "final:", null), "**Entrega** lunes");
  assert.equal(apply("Ver **plazo de entrega** hoy", "plazo", null), "Ver **de entrega** hoy");
  assert.equal(apply("*muy importante*.", "importante", null), "*muy*.");
  assert.equal(apply("[**a b**](u)", "b", null), "[**a**](u)");
});

test("varios cambios en una selección respetan la lista y el formato de en medio", () => {
  assert.equal(apply("- uno\n- dos\n- tres", "uno\ndos\ntres", "UNO\ndos\nTRES"), "- UNO\n- dos\n- TRES");
  assert.equal(apply("ver la [guía](https://a.b) hoy", "ver la guía hoy", "ver la guía nueva hoy"), "ver la [guía](https://a.b) nueva hoy");
  assert.equal(apply("**uno** dos", "uno dos", "uno nuevo dos"), "**uno** nuevo dos");
  assert.equal(apply("- uno\n- dos", "uno\ndos", "uno\nnuevo\ndos"), "- uno\n- nuevo\n- dos");
  assert.equal(apply("- uno\n- dos\n- tres", "dos", null), "- uno\n- tres");
  assert.equal(apply("- [ ] tarea\n- [ ] otra", "tarea", null), "- [ ] otra");
});

test("lo que escribe el cliente se ve tal cual, no se interpreta", () => {
  assert.equal(apply("el total es", "total", "5*3*2 m"), "el 5\\*3\\*2 m es");
  assert.equal(apply("Fecha", "Fecha", "1. Fecha"), "1\\. Fecha");
  assert.equal(apply("Cuesta", "Cuesta", "- Cuesta"), "\\- Cuesta");
  assert.equal(apply("nombre x", "x", "snake_case"), "nombre snake_case");
  assert.equal(apply("- *uno mensual plazo*", "mensual", "mensual\nZZ"), "- *uno mensual*\n- *ZZ plazo*");
  assert.equal(apply("> uno dos", "dos", "dos\n\ntres"), "> uno dos\n>\n> tres");
});

test("una página pensada para bloquear el servidor no se analiza", () => {
  assert.equal(readIndex("*a_ ".repeat(20_000)), null);
  assert.equal(anchorSuggestion("*a_ ".repeat(20_000), { type: "COMMENT", selectedText: "a", suggestedText: null, startOffset: 1 }).ok, true);
});

/** Marca `word` dentro de la línea `line`, guarda `after` y devuelve la línea en la que queda; `null` si se da por perdida. */
function follow(before: string, after: string, line: string, word: string) {
  const start = before.indexOf(line) + line.indexOf(word);
  const [moved] = rebaseAnchors(before, after, [{ startOffset: start, endOffset: start + word.length, selectedText: word }]);
  if (moved.startOffset! < 0) return null;
  assert.equal(after.slice(moved.startOffset!, moved.endOffset!), word);
  return after.slice(0, moved.startOffset!).split("\n").pop() + after.slice(moved.startOffset!).split("\n")[0];
}

test("una sugerencia no pasa a otra línea parecida al borrar, mover o añadir", () => {
  const luz = "Pago mensual de luz.";
  const agua = "Pago mensual de agua.";
  assert.equal(follow(`${luz}\n\n${agua}`, agua, luz, "mensual"), null);
  assert.equal(follow(`${luz}\n\n${agua}`, agua, agua, "mensual"), agua);
  assert.equal(follow("- mensual: pago\n- mensual: plazo", "- mensual: plazo\n- mensual: pago", "- mensual: pago", "mensual"), "- mensual: pago");
  assert.equal(follow("- mensual: pago", "- mensual: plazo\n- mensual: pago", "- mensual: pago", "mensual"), "- mensual: pago");
  assert.equal(follow("- mensual\n- mensual", "- mensual", "- mensual", "mensual"), null);
});

test("retocar otras partes no pierde la sugerencia, y deshacer la recupera", () => {
  assert.equal(follow("Ola.\n\nPlazo corto.\n\nAdios.", "Hola.\n\nPlazo corto.\n\nAdiós.", "Plazo corto.", "Plazo"), "Plazo corto.");
  assert.equal(follow("Un plazo corto.", "El plazo es corto.", "Un plazo corto.", "plazo"), "El plazo es corto.");
  const before = "El plazo es corto.";
  const lost = rebaseAnchors(before, "El es corto.", [{ startOffset: 3, endOffset: 8, selectedText: "plazo" }]);
  assert.equal(lost[0].startOffset! < 0, true);
  assert.deepEqual(rebaseAnchors("El es corto.", before, lost)[0], { startOffset: 3, endOffset: 8, selectedText: "plazo" });
});

const CHART = "```grafico\ntipo: barras\ntitulo: Contactos por canal\n\n| Canal | Contactos |\n| --- | ---: |\n| Instagram | 46 |\n| Correo | 24 |\n```";

test("con gráficos y recuadros, lo elegido se guarda en su frase y no en otra igual", () => {
  const content = `El pago vence.\n\n${CHART}\n\n> [!IMPORTANT]\n> an\n\nEl pago vence.\n\nEl pago vence.`;
  // Lo que pinta la página: el dibujo lleva letras que no están en el texto, y la marca del recuadro no se ve.
  const { window } = new JSDOM(`<div id="doc"><p>El pago vence.</p>\n<figure class="kb-visual"><figcaption>Contactos por canal</figcaption><svg><text>Instagram</text><text>46</text><text>El pago vence.</text></svg><button>Ver datos</button></figure>\n<aside><p>an</p></aside>\n<p>El pago vence.</p>\n<p>El pago vence.</p></div>`);
  for (const name of ["document", "Node", "NodeFilter", "CSS"] as const) Object.defineProperty(globalThis, name, { value: window[name as "document"] ?? { escape: String }, configurable: true });
  const prose = window.document.getElementById("doc")!;
  const pick = (start: Element, end = start) => {
    const range = window.document.createRange();
    range.setStart(start.firstChild!, 0);
    range.setEnd(end.lastChild!, end.lastChild!.textContent!.length);
    return readProseSelection(prose, { rangeCount: 1, isCollapsed: false, getRangeAt: () => range, toString: () => range.toString() } as unknown as Selection, buildMarkdownIndex(content));
  };
  const same = [...prose.querySelectorAll("p")].filter((p) => p.textContent === "El pago vence.");
  const places = [...content.matchAll(/El pago vence\./g)].map((match) => match.index);
  assert.deepEqual(same.map((p) => pick(p)?.startOffset), places);
  assert.equal(pick(prose.querySelector("aside p")!)?.startOffset, content.indexOf("an\n", content.indexOf("IMPORTANT")));
  // Las letras del dibujo no son texto del documento.
  assert.equal(pick(prose.querySelector("svg text")!), null);

  places.forEach((startOffset, i) => {
    applySuggestionHighlights(prose, [{ id: "n", selectedText: "El pago vence.", startOffset }], undefined, content);
    assert.equal(prose.querySelector("mark")!.parentElement, same[i]);
  });

  // De un lado al otro del dibujo: una nota sí; un cambio se lo llevaría por delante.
  const across = pick(same[0], same[1])!;
  assert.doesNotMatch(across.text, /Instagram/);
  assert.equal(anchorSuggestion(content, { type: "COMMENT", selectedText: across.text, suggestedText: null, startOffset: across.startOffset }).ok, true);
  for (const suggestedText of [null, "Otra cosa"]) assert.equal(applySuggestionToContent(content, { type: suggestedText ? "REPLACE" : "DELETE", selectedText: across.text, suggestedText, startOffset: across.startOffset }).ok, false);
});

test("quitar texto de un recuadro no quita el recuadro", () => {
  assert.equal(apply("> [!CAUTION]\n> No borrar la base.\n>\n> Avisar antes.", "No borrar la base.", null).startsWith("> [!CAUTION]\n"), true);
  assert.equal(buildMarkdownIndex(apply("> [!CAUTION]\n> No borrar la base.\n>\n> Avisar antes.", "No borrar la base.", null)).hidden.length, 1);
  assert.equal(apply("> [!TIP]\n> uno dos", "uno", null), "> [!TIP]\n> dos");
  assert.ok(suggestionChangeProblem("antes\n\n> [!TIP]\n> uno dos", "antes uno", 0));
});

test("una nota puesta sobre el código de un diagrama no salta a otra frase", () => {
  const content = "```mermaid\nflowchart TD\na[Inicio]\n```\n\nInicio del contrato.";
  assert.ok(suggestionChangeProblem(content, "Inicio", content.indexOf("Inicio")));
  assert.equal(suggestionChangeProblem(content, "Inicio", content.lastIndexOf("Inicio")), null);
});

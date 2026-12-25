import test from "node:test";
import assert from "node:assert/strict";
import { buildMarkdownIndex, compactText } from "./kb-markdown-index.ts";
import { anchorSuggestion, applySuggestionToContent, suggestionChangeProblem } from "./kb-suggestions.ts";
import { kbNewExposure, type KbListRow } from "./kb-list.ts";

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
  assert.match(suggestionChangeProblem(md, "uno dos", propose(md, "uno dos", null).startOffset) ?? "", /una sola celda/);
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
      assert.ok(result.ok && result.edit, `orden ${order}, paso ${i}`);
      content = result.content;
      const { end, delta } = result.edit;
      // Lo mismo que hace la ruta al aplicar.
      pending.forEach((item, j) => { if (j !== i && item.startOffset >= end) item.startOffset += delta; });
    }
    assert.equal(content, "Pago trimestral y plazo anual, con revisión .");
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

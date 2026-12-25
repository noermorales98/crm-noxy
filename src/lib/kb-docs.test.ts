import test from "node:test";
import assert from "node:assert/strict";
import { clearKbDraft, draftDecision, loadKbDraft, loadOldKbDraft, saveKbDraft, saveOldKbDraft, type KbDocFields, type KbDraft } from "./kb-draft.ts";
import { kbTextVersion } from "./kb-version.ts";
import { kbAncestors, kbIsShared, kbMoveTargets, sortKbRows, type KbListRow } from "./kb-list.ts";
import { applyKbFormat } from "./kb-text-format.ts";
import { groupKbRevisions, type KbRevisionListItem } from "./kb-revision-groups.ts";
import { kbTimeAgo } from "./kb-time.ts";
import { KB_MARKDOWN_THEMES } from "./kb-markdown-themes.ts";

const fields: KbDocFields = { title: "A", emoji: "", iconColor: null, iconBg: null, content: "uno", markdownTheme: "minimal", isPublished: false };
const draft = (extra: Partial<KbDraft>): KbDraft => ({ ...fields, content: "dos", savedAt: 1, serverUpdatedAt: "t1", ...extra });

test("un borrador nunca pisa un texto del servidor que cambió después", () => {
  const server = { ...fields, version: kbTextVersion(fields), updatedAt: "t1" };
  assert.equal(draftDecision(draft({ content: "uno" }), server), "discard");
  assert.equal(draftDecision(draft({ baseVersion: server.version }), server), "restore");
  assert.equal(draftDecision(draft({ baseVersion: "otra" }), server), "ask");
  assert.equal(draftDecision(draft({ savedAt: Date.now(), serverUpdatedAt: "t0" }), server), "ask");
});

test("la huella cambia con el título y con el texto, y trata nulo como vacío", () => {
  assert.equal(kbTextVersion({ title: "a", content: null }), kbTextVersion({ title: "a", content: "" }));
  assert.notEqual(kbTextVersion({ title: "a", content: "b" }), kbTextVersion({ title: "ab", content: "" }));
  assert.notEqual(kbTextVersion({ title: "a", content: "b" }), kbTextVersion({ title: "a", content: "c" }));
});

test("un borrador antiguo apartado no se mezcla con el actual", () => {
  const store = new Map<string, string>();
  const g = globalThis as unknown as { window?: unknown; localStorage?: unknown };
  g.window = {};
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) } });
  saveOldKbDraft("p", draft({ content: "viejo" }));
  saveKbDraft("p", draft({ content: "nuevo" }));
  clearKbDraft("p");
  assert.equal(loadKbDraft("p"), null);
  assert.equal(loadOldKbDraft("p")?.content, "viejo");
  delete g.window;
});

const row = (id: string, parentId: string | null, isFolder = false, extra: Partial<KbListRow> = {}): KbListRow => ({ id, title: id, parentId, isFolder, updatedAt: "2026-01-01", ...extra });

test("compartir una carpeta con lo de dentro alcanza a las páginas; sin ello, no", () => {
  const rows = (sharesChildren: boolean) => new Map([row("f", null, true, { isShared: true, sharesChildren }), row("g", "f", true), row("p", "g")].map((r) => [r.id, r]));
  assert.equal(kbIsShared(rows(true), "p"), true);
  assert.equal(kbIsShared(rows(false), "p"), false);
  assert.deepEqual(kbAncestors(rows(true), "p").map((r) => r.id), ["f", "g"]);
});

test("una carpeta no se puede mover dentro de sí misma, y los ciclos no cuelgan", () => {
  const rows = [row("a", null, true), row("b", "a", true), row("c", null, true), row("p", "a")];
  assert.deepEqual(kbMoveTargets(rows, "a").map((t) => t.page.id), ["c"]);
  const loop = new Map([row("x", "y", true), row("y", "x", true)].map((r) => [r.id, r]));
  assert.equal(kbAncestors(loop, "x").length, 1);
});

test("ordena por título o por fecha sin cambiar la lista original", () => {
  const rows = [row("b", null, false, { updatedAt: "2026-01-02" }), row("a", null, false, { updatedAt: "2026-01-01" })];
  assert.deepEqual(sortKbRows(rows, "title").map((r) => r.id), ["a", "b"]);
  assert.deepEqual(sortKbRows(rows, "recent").map((r) => r.id), ["b", "a"]);
  assert.equal(rows[0].id, "b");
});

test("los formatos respetan la selección y todas sus líneas", () => {
  assert.deepEqual(applyKbFormat("hola mundo", 5, 10, { kind: "wrap", before: "**" }), { value: "hola **mundo**", start: 7, end: 12 });
  assert.equal(applyKbFormat("a\nb\nc", 0, 3, { kind: "line", prefix: "- " }).value, "- a\n- b\nc");
  assert.equal(applyKbFormat("a\nb", 0, 3, { kind: "line", prefix: "1. " }).value, "1. a\n2. b");
  assert.equal(applyKbFormat("# a", 1, 1, { kind: "line", prefix: "## " }).value, "## a");
  assert.equal(applyKbFormat("ab", 1, 1, { kind: "block", text: "---" }).value, "a\n\n---\n\nb");
});

test("el historial junta una sesión de escritura y separa personas y pausas largas", () => {
  const rev = (id: string, minute: number, authorName: string): KbRevisionListItem => ({ id, title: "", createdAt: new Date(Date.UTC(2026, 0, 1, 10, 0) - minute * 60000).toISOString(), authorName, isPublished: false, preview: "" });
  const groups = groupKbRevisions([rev("1", 0, "A"), rev("2", 10, "A"), rev("3", 35, "A"), rev("4", 40, "B"), rev("5", 90, "B")]);
  assert.deepEqual(groups.map((g) => [g.latest.id, ...g.older.map((o) => o.id)]), [["1", "2", "3"], ["4"], ["5"]]);
});

test("tiempo relativo", () => {
  const now = new Date(2026, 5, 10, 12).getTime();
  assert.equal(kbTimeAgo(now - 5000, now), "hace un momento");
  assert.equal(kbTimeAgo(now - 3 * 3600000, now), "hace 3 h");
});

test("los temas se leen: texto, enlaces y código a 4.5:1 o más sobre su fondo", () => {
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a: string, b: string) => {
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  for (const t of KB_MARKDOWN_THEMES) {
    const quote = t.quoteBg === "transparent" ? t.bg : t.quoteBg;
    const pairs: Array<[string, string, string]> = [["texto", t.text, t.bg], ["cita", t.text, quote], ["bloque", t.text, t.preBg], ["tabla", t.text, t.tableHead], ["enlace", t.link, t.bg], ["enlace en cita", t.link, quote], ["enlace al pasar", t.linkHover, t.bg], ["código", t.codeText, t.codeBg]];
    for (const [name, fg, bg] of pairs) assert.ok(ratio(fg, bg) >= 4.5, `${t.id}: ${name} ${ratio(fg, bg).toFixed(2)}`);
  }
});

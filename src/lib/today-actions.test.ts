import assert from "node:assert/strict";
import test from "node:test";
import { initialState, reduce, visibleRows, NOT_SAVED } from "./today-actions.ts";
import type { TodayRow } from "./today.ts";

const row = (id: string, source: TodayRow["source"] = "task"): TodayRow => ({
  key: `${source}:${id}`, source, id, title: id, when: "hoy", overdue: false,
  sortAt: new Date(0), href: "/", canComplete: true,
});
const rows = [row("a"), row("b"), row("c")];
const keys = (s: ReturnType<typeof initialState>) => visibleRows(s).map((r) => r.id);

test("markStart quita la fila de forma optimista y la marca pendiente", () => {
  const s = reduce(initialState(rows), { type: "markStart", key: "task:b" });
  assert.deepEqual(keys(s), ["a", "c"]);
  assert.deepEqual(s.pending, ["task:b"]);
});

test("markStart repetido sobre la misma fila se ignora", () => {
  const once = reduce(initialState(rows), { type: "markStart", key: "task:b" });
  const twice = reduce(once, { type: "markStart", key: "task:b" });
  assert.equal(twice, once);
});

test("markOk anuncia el mensaje y guarda los datos para deshacer", () => {
  let s = reduce(initialState(rows), { type: "markStart", key: "task:b" });
  s = reduce(s, { type: "markOk", key: "task:b", message: "Tarea hecha", undo: { activityId: "x" } });
  assert.deepEqual(s.pending, []);
  assert.equal(s.notice, "Tarea hecha");
  assert.equal(s.last?.key, "task:b");
  assert.equal(s.last?.undo.activityId, "x");
  assert.deepEqual(keys(s), ["a", "c"]);
});

test("markFail devuelve la fila a su posición original y avisa «No se guardó»", () => {
  let s = reduce(initialState(rows), { type: "markStart", key: "task:a" });
  s = reduce(s, { type: "markStart", key: "task:b" });
  s = reduce(s, { type: "markFail", key: "task:a" });
  assert.deepEqual(keys(s), ["a", "c"]);
  s = reduce(s, { type: "markFail", key: "task:b" });
  assert.deepEqual(keys(s), ["a", "b", "c"]);
  assert.equal(s.notice, NOT_SAVED);
  assert.deepEqual(s.pending, []);
});

test("deshacer devuelve la fila a su posición original", () => {
  let s = reduce(initialState(rows), { type: "markStart", key: "task:b" });
  s = reduce(s, { type: "markOk", key: "task:b", message: "Tarea hecha", undo: {} });
  s = reduce(s, { type: "undoStart", key: "task:b" });
  assert.equal(s.last?.busy, true);
  s = reduce(s, { type: "undoOk", key: "task:b" });
  assert.deepEqual(keys(s), ["a", "b", "c"]);
  assert.equal(s.last, null);
});

test("undoFail conserva el deshacer y avisa «No se guardó»", () => {
  let s = reduce(initialState(rows), { type: "markStart", key: "task:b" });
  s = reduce(s, { type: "markOk", key: "task:b", message: "Tarea hecha", undo: {} });
  s = reduce(s, { type: "undoStart", key: "task:b" });
  s = reduce(s, { type: "undoFail", key: "task:b" });
  assert.equal(s.last?.busy, false);
  assert.equal(s.notice, NOT_SAVED);
  assert.deepEqual(keys(s), ["a", "c"]);
});

test("expire quita el botón pero conserva el texto; un expire viejo no afecta al nuevo", () => {
  let s = reduce(initialState(rows), { type: "markStart", key: "task:a" });
  s = reduce(s, { type: "markOk", key: "task:a", message: "Tarea hecha", undo: {} });
  const oldSeq = s.last!.seq;
  s = reduce(s, { type: "markStart", key: "task:b" });
  s = reduce(s, { type: "markOk", key: "task:b", message: "Tarea hecha", undo: {} });
  assert.equal(reduce(s, { type: "expire", seq: oldSeq }), s);
  const done = reduce(s, { type: "expire", seq: s.last!.seq });
  assert.equal(done.last, null);
  assert.equal(done.notice, "Tarea hecha");
  assert.deepEqual(keys(done), ["c"]);
});

test("expire no cierra un deshacer en curso", () => {
  let s = reduce(initialState(rows), { type: "markStart", key: "task:a" });
  s = reduce(s, { type: "markOk", key: "task:a", message: "Tarea hecha", undo: {} });
  s = reduce(s, { type: "undoStart", key: "task:a" });
  assert.equal(reduce(s, { type: "expire", seq: s.last!.seq }), s);
});

const mark = (s: ReturnType<typeof initialState>, key: string) => {
  const started = reduce(s, { type: "markStart", key });
  return reduce(started, { type: "markOk", key, message: "Tarea hecha", undo: {} });
};

test("carrera: deshacer A en vuelo + marcar B; el OK del deshacer devuelve A, no B", () => {
  let s = mark(initialState(rows), "task:a");
  s = reduce(s, { type: "undoStart", key: "task:a" });
  s = mark(s, "task:b");
  s = reduce(s, { type: "undoOk", key: "task:a" });
  assert.deepEqual(keys(s), ["a", "c"]);
  assert.equal(s.notice, "Deshecho");
  assert.equal(s.last, null);
});

test("carrera: markOk de B no pisa el deshacer ocupado de A", () => {
  let s = mark(initialState(rows), "task:a");
  s = reduce(s, { type: "undoStart", key: "task:a" });
  s = mark(s, "task:b");
  assert.equal(s.last?.key, "task:a");
  assert.equal(s.last?.busy, true);
  assert.deepEqual(keys(s), ["c"]);
});

test("carrera: undoFail de A tras marcar B deja A oculta y su deshacer disponible", () => {
  let s = mark(initialState(rows), "task:a");
  s = reduce(s, { type: "undoStart", key: "task:a" });
  s = mark(s, "task:b");
  s = reduce(s, { type: "undoFail", key: "task:a" });
  assert.equal(s.last?.key, "task:a");
  assert.equal(s.last?.busy, false);
  assert.deepEqual(keys(s), ["c"]);
  assert.equal(s.notice, NOT_SAVED);
});

test("undoOk/undoFail de una clave distinta a la actual se ignoran", () => {
  let s = mark(initialState(rows), "task:a");
  s = reduce(s, { type: "undoStart", key: "task:a" });
  assert.equal(reduce(s, { type: "undoOk", key: "task:b" }), s);
  assert.equal(reduce(s, { type: "undoFail", key: "task:b" }), s);
});

test("undoOk sin deshacer activo se ignora", () => {
  const s = initialState(rows);
  assert.equal(reduce(s, { type: "undoOk", key: "task:a" }), s);
  assert.equal(reduce(s, { type: "undoFail", key: "task:a" }), s);
});

test("reset limpia todo el estado (M9) y descarta respuestas tardías", () => {
  let s = reduce(initialState(rows), { type: "markStart", key: "task:a" });
  s = reduce(s, { type: "markStart", key: "task:b" });
  s = reduce(s, { type: "markOk", key: "task:a", message: "Tarea hecha", undo: {} });
  s = reduce(s, { type: "reset", rows: [row("x")] });
  assert.deepEqual(s, initialState([row("x")]));
  assert.equal(reduce(s, { type: "markOk", key: "task:b", message: "m", undo: {} }), s);
  assert.equal(reduce(s, { type: "markFail", key: "task:b" }), s);
});

test("markOk sin pendiente se ignora (M3)", () => {
  const s = initialState(rows);
  assert.equal(reduce(s, { type: "markOk", key: "task:a", message: "m", undo: {} }), s);
});

test("markFail sin pendiente se ignora", () => {
  const s = initialState(rows);
  assert.equal(reduce(s, { type: "markFail", key: "task:a" }), s);
});

test("undoStart con deshacer ocupado se ignora (M5)", () => {
  let s = mark(initialState(rows), "task:a");
  s = reduce(s, { type: "undoStart", key: "task:a" });
  assert.equal(reduce(s, { type: "undoStart", key: "task:a" }), s);
});

test("undoStart de una clave que no es la última se ignora", () => {
  const s = mark(initialState(rows), "task:a");
  assert.equal(reduce(s, { type: "undoStart", key: "task:b" }), s);
});

test("undoOk anuncia «Deshecho» (M7)", () => {
  let s = mark(initialState(rows), "task:a");
  s = reduce(s, { type: "undoStart", key: "task:a" });
  s = reduce(s, { type: "undoOk", key: "task:a" });
  assert.equal(s.notice, "Deshecho");
});

test("markStart de una fila oculta o inexistente se ignora (M1, M2)", () => {
  const s = mark(initialState(rows), "task:a");
  assert.equal(reduce(s, { type: "markStart", key: "task:a" }), s);
  assert.equal(reduce(s, { type: "markStart", key: "task:zzz" }), s);
});

test("cada aviso incrementa noticeSeq, también si el texto se repite", () => {
  let s = mark(initialState(rows), "task:a");
  const first = s.noticeSeq;
  s = mark(s, "task:b");
  assert.equal(s.notice, "Tarea hecha");
  assert.ok(s.noticeSeq > first);
});

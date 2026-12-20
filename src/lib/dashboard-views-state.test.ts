import assert from "node:assert/strict";
import test from "node:test";
import {
  afterCreate,
  failureNotice,
  rememberView,
  resolveViewId,
  shouldApply,
  shouldRecordFailure,
  stateAfterCreate,
  stateAfterDelete,
  viewKey,
  withLocalLayout,
} from "./dashboard-views-state.ts";
import { applyViewResult, type ViewOutcome } from "./dashboard-views-client.ts";
import type { DashboardViewDTO, ViewResult } from "./dashboard-views.ts";

const view = (id: string, name: string, preset: DashboardViewDTO["preset"] = null, position = 0): DashboardViewDTO => ({
  id,
  name,
  preset,
  widgets: [],
  tabs: [],
  position,
});

test("withLocalLayout pone widgets y pestañas locales solo en la vista indicada", () => {
  const state = { views: [view("a", "A"), view("b", "B", null, 1)], activeId: "a" };
  const next = withLocalLayout(state, "a", { widgets: ["w1"], tabs: ["t1"] });
  assert.deepEqual(next.views[0].widgets, ["w1"]);
  assert.deepEqual(next.views[0].tabs, ["t1"]);
  assert.deepEqual(next.views[1], state.views[1]);
  assert.equal(next.activeId, "a");
  assert.deepEqual(state.views[0].widgets, [], "no muta el estado original");
});

test("withLocalLayout con un id desconocido devuelve el estado igual", () => {
  const state = { views: [view("a", "A")], activeId: "a" };
  assert.deepEqual(withLocalLayout(state, "zzz", { widgets: ["w"], tabs: [] }), state);
});

test("shouldApply: una respuesta más vieja que la última aplicada no reemplaza la lista", () => {
  assert.equal(shouldApply(1, 0), true);
  assert.equal(shouldApply(2, 2), true);
  assert.equal(shouldApply(3, 5), false);
});

test("respuestas desordenadas: un PATCH viejo que llega tras el POST nuevo no hace desaparecer la vista creada", () => {
  const before = [view("a", "A")];
  const afterPost: ViewResult = { views: [view("a", "A"), view("n", "Nueva", null, 1)], activeId: "a" };
  const latePatch: ViewResult = { views: before, activeId: "a" };
  let state = { views: before, activeId: "a" };
  let applied = 0;
  const arrive = (seq: number, result: ViewResult) => {
    if (!shouldApply(seq, applied)) return;
    applied = seq;
    state = applyViewResult(state, result);
  };
  arrive(2, afterPost); // el POST (enviado después) responde primero
  arrive(1, latePatch); // el PATCH viejo llega tarde
  assert.deepEqual(state.views.map((v) => v.id), ["a", "n"]);
});

test("afterCreate devuelve el id de la vista creada por nombre normalizado", () => {
  const result: ViewResult = { views: [view("a", "A"), view("n", "Ventas Norte", null, 1)], activeId: "a" };
  assert.equal(afterCreate(result, "  ventas norte "), "n");
  assert.equal(afterCreate(result, "VENTAS NORTE\u202E"), "n");
  assert.equal(afterCreate(result, "No existe"), null);
});

test("stateAfterCreate abre la vista creada y sustituye los ids preset", () => {
  const state = { views: [view("preset:mi-dia", "Mi día", "mi-dia")], activeId: "preset:mi-dia" };
  const result: ViewResult = { views: [view("r1", "Mi día", "mi-dia"), view("n", "Otra", null, 1)], activeId: "r1" };
  const next = stateAfterCreate(state, result, "Otra");
  assert.equal(next.activeId, "n");
  assert.deepEqual(next.views.map((v) => v.id), ["r1", "n"]);
});

test("stateAfterCreate sin coincidencia conserva la vista en pantalla", () => {
  const state = { views: [view("a", "A")], activeId: "a" };
  const result: ViewResult = { views: [view("a", "A"), view("n", "Otra", null, 1)], activeId: "a" };
  assert.equal(stateAfterCreate(state, result, "Sin match").activeId, "a");
});

test("stateAfterDelete elige la anterior a la vista en pantalla y no adopta la activa del servidor", () => {
  const state = { views: [view("a", "A"), view("b", "B", null, 1), view("c", "C", null, 2)], activeId: "b" };
  const result: ViewResult = { views: [view("a", "A"), view("c", "C", null, 1)], activeId: "c" };
  assert.equal(stateAfterDelete(state, result, "b").activeId, "a");
});

test("stateAfterDelete de la primera abre la siguiente y traduce ids preset", () => {
  const state = { views: [view("preset:mi-dia", "Mi día", "mi-dia"), view("preset:ventas", "Ventas", "ventas", 1)], activeId: "preset:mi-dia" };
  const result: ViewResult = { views: [view("r2", "Ventas", "ventas")], activeId: "r2" };
  assert.equal(stateAfterDelete(state, result, "preset:mi-dia").activeId, "r2");
});

test("resolveViewId: id existente, preset materializado o nada", () => {
  const views = [view("r1", "Ventas", "ventas")];
  assert.equal(resolveViewId(views, "r1"), "r1");
  assert.equal(resolveViewId(views, "preset:ventas"), "r1");
  assert.equal(resolveViewId(views, "preset:contenido"), null);
  assert.equal(resolveViewId(views, "otro"), null);
});

test("viewKey es estable entre preset:ventas y su id real", () => {
  assert.equal(viewKey(view("preset:ventas", "Ventas", "ventas")), viewKey(view("r2", "Ventas", "ventas")));
  assert.notEqual(viewKey(view("x", "Ventas", "ventas")), viewKey(view("y", "Otra", null)));
  assert.equal(viewKey(view("abc", "Propia", null)), "abc");
});

test("shouldRecordFailure: el último siempre; uno viejo solo si es de otra vista que el nuevo", () => {
  assert.equal(shouldRecordFailure({ failedViewId: "a", isLatest: true, latestViewId: "a" }), true);
  assert.equal(shouldRecordFailure({ failedViewId: "a", isLatest: false, latestViewId: "a" }), false);
  assert.equal(shouldRecordFailure({ failedViewId: "a", isLatest: false, latestViewId: "b" }), true);
});

test("failureNotice nombra la vista solo cuando no es la que se ve", () => {
  const views = [view("a", "Ventas"), view("b", "Otra", null, 1)];
  const failed = { viewId: "a", layout: { widgets: [], tabs: [] } };
  assert.equal(failureNotice(failed, views, "a"), "No se guardó tu cambio");
  assert.equal(failureNotice(failed, views, "b"), "No se guardó tu cambio en «Ventas»");
  assert.equal(failureNotice({ ...failed, viewId: "preset:x" }, views, "b"), "No se guardó tu cambio");
  assert.equal(failureNotice(null, views, "a"), "No se guardó tu cambio");
});

const okOutcome: ViewOutcome = { views: [view("a", "A")], activeId: "a" };

test("rememberView reintenta una vez si falla y devuelve el segundo intento", async () => {
  const calls: string[] = [];
  let n = 0;
  const outcome = await rememberView(async (id) => {
    calls.push(id);
    return ++n === 1 ? { error: "x" } : okOutcome;
  }, "a");
  assert.deepEqual(calls, ["a", "a"]);
  assert.deepEqual(outcome, okOutcome);
});

test("rememberView no insiste más de una vez y no lanza", async () => {
  let n = 0;
  const outcome = await rememberView(async () => {
    n++;
    return { error: "x" };
  }, "a");
  assert.equal(n, 2);
  assert.deepEqual(outcome, { error: "x" });
  const thrown = await rememberView(async () => {
    throw new Error("boom");
  }, "a");
  assert.ok("error" in thrown);
});

test("rememberView con éxito a la primera no repite", async () => {
  let n = 0;
  await rememberView(async () => {
    n++;
    return okOutcome;
  }, "a");
  assert.equal(n, 1);
});

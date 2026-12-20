import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const src = readFileSync(new URL("./DashboardCustomizer.tsx", import.meta.url), "utf8");

test("el selector solo se monta con vistas", () => {
  assert.match(src, /\{viewsState && \(\s*<Enter index=\{1\}>\s*<DashboardViewSwitcher/);
  assert.match(src, /views: initialViews = null/);
  assert.match(src, /initialViews && initialViews\.length > 0 \?/);
});

test("el orden es saludo, selector, Hoy y widgets", () => {
  const header = src.indexOf("<PageHeader");
  const switcher = src.indexOf("<DashboardViewSwitcher");
  const today = src.indexOf("<TodayStrip");
  const grid = src.indexOf("<DashboardGrid");
  assert.ok(header >= 0 && header < switcher && switcher < today && today < grid);
  assert.doesNotMatch(src, /<TodayStrip[^>]*key=/);
});

test("con vistas se guarda en la vista activa con keepalive y sin ellas en el diseño antiguo", () => {
  assert.match(src, /viewsClient\.saveLayout\(viewId, layout, keepalive\)/);
  assert.match(src, /if \(viewsRef\.current && viewId\)/);
  assert.match(src, /fetch\("\/api\/dashboard-preferences\?legacy=1", \{\s*method: "PATCH"/);
  assert.match(src, /void saveRef\.current\(true\)/);
  assert.match(src, /setTimeout\(\(\) => void save\(\), 500\)/);
});

test("el guardado conserva el aviso, el reintento y la región de estado", () => {
  assert.match(src, /failureNotice\(failedSave/);
  assert.match(src, /Reintentar/);
  assert.match(src, /role="status"/);
});

test("los datos de la vista nueva se piden solo lo que falta (las tandas las hace loadDataKeys)", () => {
  assert.match(src, /missingDataKeys\(view\.widgets, dataRef\.current, WIDGET_MAP, view\.tabs, TAB_MAP\)/);
});

/** Cuerpo de una función `function nombre(` hasta su cierre a dos espacios de sangría. */
function fnBody(name: string): string {
  const m = src.match(new RegExp(`\\n  (?:async )?function ${name}\\([\\s\\S]*?\\n  \\}\\n`));
  assert.ok(m, `existe la función ${name}`);
  return m[0];
}

test("la vista elegida se recuerda con PUT active y antirrebote de 500 ms", () => {
  assert.match(src, /const REMEMBER_MS = 500\b/);
  assert.match(fnBody("scheduleRemember"), /clearTimeout\(rememberTimeout\.current\)/);
  assert.match(fnBody("scheduleRemember"), /\}, REMEMBER_MS\)/);
  assert.match(fnBody("scheduleRemember"), /rememberView\(\(id\) => viewsClient\.setActive\(id\), target\)/);
  assert.match(fnBody("handleSelectView"), /scheduleRemember\(id\)/);
  assert.match(src, /viewsClient\.setActive\(rememberId\.current, true\)/);
});

test("un fallo de «recordar» no deja rememberId colgado: se limpia antes de enviar", () => {
  const body = fnBody("scheduleRemember");
  assert.ok(body.indexOf("rememberId.current = null") < body.indexOf("rememberView("));
});

test("el estado de vistas se actualiza con las funciones puras y se ordena por secuencia", () => {
  assert.doesNotMatch(src, /adoptActive/);
  assert.match(fnBody("commit"), /withLocalLayout\(/);
  assert.match(fnBody("commitViews"), /shouldApply\(seq, appliedSeq\.current\)/);
  assert.match(fnBody("handleCreateView"), /stateAfterCreate\(/);
  assert.match(fnBody("handleDeleteView"), /stateAfterDelete\(/);
  assert.match(fnBody("handleDeleteView"), /scheduleRemember\(/);
  assert.match(fnBody("handleCreateView"), /scheduleRemember\(/);
});

test("el reintento reenvía el diseño fallido a su vista y el aviso nombra la vista", () => {
  assert.match(src, /failureNotice\(failedSave, viewsState\?\.views \?\? \[\], viewsState\?\.activeId \?\? ""\)/);
  assert.match(src, /void send\(retryId, failed\.layout\)/);
  assert.match(fnBody("send"), /shouldRecordFailure\(/);
});

test("al borrar se cancela el guardado pendiente, se restablece el estado y, si falla, se reprograma", () => {
  const body = fnBody("handleDeleteView");
  assert.match(body, /setSaveStatus\(\(s\) => \(s === "saving" \? "idle" : s\)\)/);
  assert.match(body, /if \("error" in outcome && hadPending\) scheduleSave\(\)/);
});

test("al mostrar una vista se piden sus datos y, si falla, aparece «Reintentar» con role=status", () => {
  assert.match(fnBody("showView"), /void loadViewData\(view\)/);
  assert.match(src, /dataFailed && \(\s*<div role="status"/);
  assert.match(src, /No se pudieron cargar algunos datos de esta vista/);
  assert.match(src, /void loadViewData\(\{ widgets: widgetsRef\.current, tabs: tabsRef\.current \}\)/);
  assert.match(fnBody("loadViewData"), /loadDataKeys\(/);
});

test("cambiar de vista vacía lo pendiente, mantiene la edición (F16 de la crítica) y no recarga la página", () => {
  assert.match(fnBody("handleSelectView"), /void flushPendingSave\(\);\s*const next = \{ \.\.\.current, activeId: id \}/);
  assert.doesNotMatch(fnBody("showView"), /setEditMode\(false\)/);
  assert.doesNotMatch(src, /router\.refresh\(\)|useRouter|location\.reload/);
});

test("crear, renombrar, restaurar y borrar pasan por el cliente de vistas", () => {
  for (const call of ["create(input)", "rename(id, name)", "restore(id)", "remove(id)"]) {
    assert.ok(src.includes(`viewsClient.${call}`), call);
  }
  assert.match(src, /onCreate=\{handleCreateView\}/);
  assert.match(src, /onDelete=\{handleDeleteView\}/);
});

test("sin vistas (lectura caída) se muestra un aviso discreto con role=status y no el selector (spec: Error)", () => {
  assert.match(src, /\{!viewsState && \(\s*<p role="status"[^>]*text-xs/);
  assert.match(src, /Las vistas no están disponibles ahora/);
});

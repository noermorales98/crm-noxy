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
  assert.match(src, /fetch\("\/api\/dashboard-preferences", \{\s*method: "PATCH"/);
  assert.match(src, /void saveRef\.current\(true\)/);
  assert.match(src, /setTimeout\(\(\) => void save\(\), 500\)/);
});

test("el guardado conserva el aviso, el reintento y la región de estado", () => {
  assert.match(src, /No se guardó tu cambio/);
  assert.match(src, /Reintentar/);
  assert.match(src, /role="status"/);
});

test("los datos de la vista nueva se piden en tandas con chunk y solo lo que falta", () => {
  assert.match(src, /missingDataKeys\(view\.widgets, dataRef\.current, WIDGET_MAP, view\.tabs, TAB_MAP\)/);
  assert.match(src, /chunk\(keys\)\.map/);
  assert.match(src, /\/api\/dashboard-data\?keys=\$\{batch\.join\(","\)\}/);
});

test("la vista elegida se recuerda con PUT active y antirrebote de 500 ms", () => {
  assert.match(src, /const REMEMBER_MS = 500/);
  assert.match(src, /clearTimeout\(rememberTimeout\.current\)/);
  assert.match(src, /viewsClient\.setActive\(target\)/);
  assert.match(src, /viewsClient\.setActive\(rememberId\.current, true\)/);
});

test("cambiar de vista vacía lo pendiente, sale de edición y no recarga la página", () => {
  assert.match(src, /void flushPendingSave\(\);\s*const next = \{ \.\.\.current, activeId: id \}/);
  assert.match(src, /setEditMode\(false\)/);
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

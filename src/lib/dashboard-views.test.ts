import assert from "node:assert/strict";
import test from "node:test";
import {
  MAX_VIEWS,
  NAME_MAX_LENGTH,
  ViewError,
  canCreateView,
  canDeleteView,
  nameErrorMessage,
  nameKey,
  nextActiveAfterDelete,
  normalizeName,
  pickActiveView,
  presetName,
  resolveViews,
  startingLayout,
  validateViewName,
  type Catalog,
  type DashboardViewDTO,
  type NameError,
  type ViewRow,
} from "./dashboard-views.ts";

const TABS = ["resumen", "extra"] as const;
const MI_DIA = ["tasks_pending", "appointments_upcoming", "followups_overdue", "google_calendar_events", "followups_overdue_list"];
const VENTAS = ["pipeline_value", "closing_rate", "revenue_month", "payments_pending", "deals_by_stage", "followups_overdue_list", "recent_payments_widget"];
const CONTENIDO = ["campaigns_active", "projects_active", "client_payments_pending", "week_content", "latest_campaigns_widget", "recent_projects_widget"];

const catalog: Catalog = {
  widgetIds: new Set([...MI_DIA, ...VENTAS, ...CONTENIDO]),
  tabIds: new Set(TABS),
  defaultWidgets: ["tasks_pending"],
  defaultTabs: TABS,
};

test("MAX_VIEWS es 8", () => assert.equal(MAX_VIEWS, 8));

test("diseños de partida con los ids literales", () => {
  assert.deepEqual(startingLayout("mi-dia", TABS), { widgets: MI_DIA, tabs: [...TABS] });
  assert.deepEqual(startingLayout("ventas", TABS).widgets, VENTAS);
  assert.deepEqual(startingLayout("contenido", TABS).widgets, CONTENIDO);
});

test("startingLayout vacía => [] y []", () => {
  assert.deepEqual(startingLayout("empty", TABS), { widgets: [], tabs: [] });
});

test("startingLayout no comparte arrays con el diseño de partida ni con las pestañas", () => {
  const a = startingLayout("ventas", TABS);
  a.widgets.push("x");
  a.tabs.push("y");
  assert.deepEqual(startingLayout("ventas", TABS).widgets, VENTAS);
  const tabs = ["t"];
  const b = startingLayout("mi-dia", tabs);
  assert.notEqual(b.tabs, tabs);
});

test("presetName", () => {
  assert.equal(presetName("mi-dia"), "Mi día");
  assert.equal(presetName("ventas"), "Ventas");
  assert.equal(presetName("contenido"), "Contenido");
});

test("normalizeName recorta espacios", () => assert.equal(normalizeName("  Ventas  "), "Ventas"));

test("nameKey quita acentos, pasa a minúsculas y recorta", () => {
  assert.equal(nameKey(" Mi día "), "mi dia");
  assert.equal(nameKey("VENTAS"), "ventas");
  assert.equal(nameKey("각".repeat(30)).length, 90);
});

const existing = [
  { id: "1", name: "Ventas" },
  { id: "2", name: "Mi día" },
];

test("validateViewName: vacío y solo espacios", () => {
  assert.deepEqual(validateViewName("", existing), { ok: false, reason: "empty" });
  assert.deepEqual(validateViewName("   ", existing), { ok: false, reason: "empty" });
});

test("validateViewName: 30 caracteres sí, 31 no", () => {
  assert.deepEqual(validateViewName("a".repeat(30), existing), { ok: true, name: "a".repeat(30) });
  assert.deepEqual(validateViewName("a".repeat(31), existing), { ok: false, reason: "too-long" });
});

test("validateViewName: duplicados ignorando mayúsculas, espacios y acentos", () => {
  assert.deepEqual(validateViewName("ventas", existing), { ok: false, reason: "duplicate" });
  assert.deepEqual(validateViewName(" Ventas ", existing), { ok: false, reason: "duplicate" });
  assert.deepEqual(validateViewName("Mi dia", existing), { ok: false, reason: "duplicate" });
});

test("validateViewName: devuelve el nombre recortado y excluye selfId", () => {
  assert.deepEqual(validateViewName("  Nueva ", existing), { ok: true, name: "Nueva" });
  assert.deepEqual(validateViewName("ventas", existing, "1"), { ok: true, name: "ventas" });
  assert.deepEqual(validateViewName("ventas", existing, "2"), { ok: false, reason: "duplicate" });
});

test("validateViewName: nameKey de 30 jamos Hangul <= 90", () => {
  const r = validateViewName("각".repeat(30), []);
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(nameKey(r.name).length, 90);
});

test("nameErrorMessage en español por cada razón", () => {
  const reasons: NameError[] = ["empty", "too-long", "duplicate"];
  assert.deepEqual(reasons.map(nameErrorMessage), [
    "Escribe un nombre",
    "Máximo 30 caracteres",
    "Ya tienes una vista con ese nombre",
  ]);
});

test("canCreateView / canDeleteView en los límites", () => {
  assert.equal(canCreateView(0), true);
  assert.equal(canCreateView(MAX_VIEWS - 1), true);
  assert.equal(canCreateView(MAX_VIEWS), false);
  assert.equal(canDeleteView(1), false);
  assert.equal(canDeleteView(2), true);
});

test("ViewError lleva code", () => {
  const e = new ViewError("limit");
  assert.ok(e instanceof Error);
  assert.equal(e.code, "limit");
});

test("resolveViews sin filas ni diseño antiguo => tres vistas de partida", () => {
  const v = resolveViews([], null, catalog);
  assert.deepEqual(v.map((x) => x.id), ["preset:mi-dia", "preset:ventas", "preset:contenido"]);
  assert.deepEqual(v.map((x) => x.name), ["Mi día", "Ventas", "Contenido"]);
  assert.deepEqual(v.map((x) => x.preset), ["mi-dia", "ventas", "contenido"]);
  assert.deepEqual(v.map((x) => x.position), [0, 1, 2]);
  assert.deepEqual(v[0].widgets, MI_DIA);
  assert.deepEqual(v[1].widgets, VENTAS);
  assert.deepEqual(v[2].widgets, CONTENIDO);
  assert.deepEqual(v[0].tabs, [...TABS]);
});

test("resolveViews con diseño antiguo: Mi día lo usa y descarta ids fuera del catálogo", () => {
  const v = resolveViews([], { widgets: ["pipeline_value", "zzz", "tasks_pending"], tabs: ["extra", "nope"] }, catalog);
  assert.deepEqual(v[0].widgets, ["pipeline_value", "tasks_pending"]);
  assert.deepEqual(v[0].tabs, ["extra"]);
  assert.deepEqual(v[1].widgets, VENTAS);
});

test("resolveViews respeta un [] guardado", () => {
  const v = resolveViews([], { widgets: [], tabs: [] }, catalog);
  assert.deepEqual(v[0].widgets, []);
  assert.deepEqual(v[0].tabs, []);
});

test("resolveViews con legacy no-arreglo => diseño de partida", () => {
  const v = resolveViews([], { widgets: null, tabs: "x" }, catalog);
  assert.deepEqual(v[0].widgets, MI_DIA);
  assert.deepEqual(v[0].tabs, [...TABS]);
  const w = resolveViews([], { widgets: {}, tabs: 3 }, catalog);
  assert.deepEqual(w[0].widgets, MI_DIA);
});

test("resolveViews con filas: usa las filas, filtra ids y ordena por posición", () => {
  const rows: ViewRow[] = [
    { id: "b", name: "B", preset: null, widgets: ["tasks_pending"], tabs: [], position: 1 },
    { id: "a", name: "Ventas", preset: "ventas", widgets: ["zzz", "pipeline_value"], tabs: ["resumen", "zzz"], position: 0 },
  ];
  const v = resolveViews(rows, { widgets: ["tasks_pending"], tabs: [] }, catalog);
  assert.deepEqual(v.map((x) => x.id), ["a", "b"]);
  assert.deepEqual(v[0], { id: "a", name: "Ventas", preset: "ventas", widgets: ["pipeline_value"], tabs: ["resumen"], position: 0 });
  assert.equal(v[1].preset, null);
});

const views: DashboardViewDTO[] = ["a", "b", "c"].map((id, i) => ({ id, name: id, preset: null, widgets: [], tabs: [], position: i }));

test("pickActiveView: válido, inválido y nulo", () => {
  assert.equal(pickActiveView(views, "b").id, "b");
  assert.equal(pickActiveView(views, "zzz").id, "a");
  assert.equal(pickActiveView(views, null).id, "a");
  assert.equal(pickActiveView(views, undefined).id, "a");
});

test("nextActiveAfterDelete: la anterior; si era la primera, la siguiente", () => {
  assert.equal(nextActiveAfterDelete(views, "c"), "b");
  assert.equal(nextActiveAfterDelete(views, "b"), "a");
  assert.equal(nextActiveAfterDelete(views, "a"), "b");
});

test("validateViewName: un nombre que queda vacío al quitar las marcas combinadas es «empty»", () => {
  assert.deepEqual(validateViewName("\u0301", []), { ok: false, reason: "empty" });
});

test("resolveViews: filas dañadas usan el diseño de partida de su preset o [] si no tienen", () => {
  const rows: ViewRow[] = [
    { id: "a", name: "Ventas", preset: "ventas", widgets: {}, tabs: null, position: 0 },
    { id: "b", name: "Mía", preset: "bogus", widgets: "x", tabs: 3, position: 1 },
  ];
  const [a, b] = resolveViews(rows, null, catalog);
  assert.deepEqual(a.widgets, VENTAS);
  assert.deepEqual(a.tabs, [...TABS]);
  assert.equal(a.preset, "ventas");
  assert.deepEqual(b.widgets, []);
  assert.deepEqual(b.tabs, []);
  assert.equal(b.preset, null);
});

test("NAME_MAX_LENGTH es 30 y es el máximo que aplica validateViewName", () => {
  assert.equal(NAME_MAX_LENGTH, 30);
  assert.deepEqual(validateViewName("a".repeat(NAME_MAX_LENGTH), []), { ok: true, name: "a".repeat(30) });
  assert.deepEqual(validateViewName("a".repeat(NAME_MAX_LENGTH + 1), []), { ok: false, reason: "too-long" });
});

test("un nombre sin ningún carácter visible es «empty» (espacio de ancho cero, marca bidi, control)", () => {
  for (const raw of ["\u200B", "\u202E", "\u2066\u2069", "\u200E\u200F", "\u0007", " \u200B\u00A0"]) {
    assert.deepEqual(validateViewName(raw, []), { ok: false, reason: "empty" }, JSON.stringify(raw));
  }
});

test("normalizeName quita controles y marcas de dirección, y recorta", () => {
  assert.equal(normalizeName("A\u202E"), "A");
  assert.equal(normalizeName("\u202AVen\u0000tas\u2069 "), "Ventas");
  assert.equal(normalizeName("a\u200Eb\u200Fc"), "abc");
  assert.deepEqual(validateViewName("A\u202E", []), { ok: true, name: "A" });
});

test("normalizeName conserva el ZWJ de los emojis compuestos", () => {
  const family = "👨\u200D👩\u200D👧";
  assert.equal(normalizeName(family), family);
  assert.deepEqual(validateViewName(family, []), { ok: true, name: family });
});

test("el máximo cuenta igual tras quitar caracteres invisibles", () => {
  assert.deepEqual(validateViewName("a".repeat(30) + "\u202E", []), { ok: true, name: "a".repeat(30) });
  assert.deepEqual(validateViewName("a".repeat(31) + "\u202E", []), { ok: false, reason: "too-long" });
});

import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error Node's native TypeScript runner requires an explicit extension.
import { ALL_PERMISSIONS } from "./permissions.ts";
import {
  MODE_STORAGE_KEY,
  MOBILE_TABS_STORAGE_KEY,
  DEFAULT_MOBILE_TAB_HREFS,
  MAX_CUSTOM_TABS,
  parseMobileTabs,
  toggleMobileTab,
  customMobileTabs,
  mobilePickableHrefs,
  CONTEXT_OWNER_HREF,
  modeHome,
  NAV_DESTINATIONS,
  NAV_MODES,
  PINNED_ITEMS,
  visiblePinned,
  isAssistantShortcut,
  modeShortcutIndex,
  contextPanelFor,
  modeForPath,
  modeGroups,
  parseMode,
  resolveMode,
  visibleModes,
  // @ts-expect-error Node's native TypeScript runner requires an explicit extension.
} from "./crm-navigation.ts";

// Modelo de navegación por modos (spec rediseno-obsidiana-estructural, Revisions «Ronda 3»).
type Entry = { kind?: string; href: string; label: string; permission: string; badge?: string };
type Group = { label: string; items: Entry[] };
const shape = (groups: readonly Group[]) => groups.map((g) => [g.label, g.items.map((i) => [i.label, i.href])]);
const mode = (key: string) => (NAV_MODES as unknown as Array<{ key: string; label: string; groups: Group[] }>).find((m) => m.key === key)!;

const ALL_HREFS = ['/', '/tasks', '/projects', '/contacts', '/companies', '/pipeline', '/forms', '/emails', '/kb', '/boveda', '/contenido', '/appointments'];

test("five modes (Trabajo, Ventas, Correo, Biblioteca, Contenido) with their short flat lists, in order", () => {
  assert.deepEqual(
    (NAV_MODES as unknown as Array<{ key: string; label: string }>).map((m) => [m.key, m.label]),
    [["work", "Trabajo"], ["sales", "Ventas"], ["spaces", "Correo"], ["knowledge", "Biblioteca"], ["content", "Contenido"]],
  );
  assert.deepEqual(shape(mode("work").groups), [
    ["Principal", [["Entregas", "/projects"], ["Empresas", "/companies"], ["Marcas", "/clientes"]]],
    ["Agenda", [["Citas agendadas", "/appointments"], ["Tipos de cita", "/appointment-types"], ["Disponibilidad", "/availability"]]],
  ]);
  assert.deepEqual(shape(mode("sales").groups), [
    ["Ventas", [["Pipeline de ventas", "/pipeline"], ["Suscripciones", "/pipeline/clientes"], ["Historial de deals", "/pipeline/historial"], ["Cotizaciones", "/cotizaciones"], ["Formularios", "/forms"]]],
  ]);
  assert.deepEqual(shape(mode("spaces").groups), [["Correo", [["Correo", "/emails"]]]]);
  assert.deepEqual(shape(mode("knowledge").groups), [["Biblioteca", [["Docs", "/kb"], ["Bóveda", "/boveda"]]]]);
  assert.deepEqual(shape(mode("content").groups), [
    ["Contenido", [["Resumen", "/contenido"], ["Clientes", "/contenido/clientes"], ["Calendario", "/contenido/general"], ["Redes sociales", "/contenido/social"], ["Rendimiento", "/contenido/videos"], ["Recordatorios", "/contenido/recordatorios"]]],
  ]);
});

test("zona fija: Inicio, Tareas, Contactos y Asistente, por permiso, fuera de los modos; ⌘J abre el Asistente", () => {
  assert.deepEqual(PINNED_ITEMS.map((i) => [i.label, i.href]), [["Inicio", "/"], ["Tareas", "/tasks"], ["Contactos", "/contacts"], ["Asistente", "/assistant"]]);
  assert.deepEqual(visiblePinned("OWNER", ALL_PERMISSIONS).length, 4);
  const noCrm = { ...ALL_PERMISSIONS, crm: false };
  assert.deepEqual(visiblePinned("MEMBER", noCrm).map((i) => i.href), ["/assistant"]);
  const key = (k: string, extra: Partial<{ metaKey: boolean; ctrlKey: boolean; altKey: boolean; shiftKey: boolean; editable: boolean }> = {}) =>
    isAssistantShortcut({ key: k, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, editable: false, ...extra });
  assert.equal(key("j", { metaKey: true }), true);
  assert.equal(key("J", { ctrlKey: true }), true);
  assert.equal(key("j"), false);
  assert.equal(key("j", { metaKey: true, editable: true }), false, "no se roba ⌘J mientras se escribe");
  assert.equal(key("j", { metaKey: true, shiftKey: true }), false);
});

test("no mode has a branch: every entry is a plain link and no mode lists more than 9 entries", () => {
  for (const m of NAV_MODES as unknown as Array<{ key: string; groups: Group[] }>) {
    const entries = m.groups.flatMap((g) => g.items);
    assert.ok(entries.every((e) => e.kind !== "area"), `${m.key}: no area entries`);
    assert.ok(entries.length <= 9, `${m.key}: ${entries.length} entries`);
  }
});

test("every destination lives in exactly one mode (plus the new Contenido screens), with the same permission as before", () => {
  const all = [...(NAV_MODES as unknown as Array<{ groups: Group[] }>).flatMap((m) => m.groups.flatMap((g) => g.items)), ...(PINNED_ITEMS as unknown as Entry[])];
  const hrefs = all.map((e) => e.href);
  assert.equal(new Set(hrefs).size, hrefs.length, "no destination in two places (modes + zona fija)");
  const extra = ["/contenido", "/contenido/clientes", "/contenido/recordatorios", "/contenido/social", "/contenido/videos"];
  assert.deepEqual([...hrefs].sort(), [...(NAV_DESTINATIONS as Entry[]).map((d) => d.href), ...extra].sort(), "same destinations as the flat model plus the Contenido screens");
  const byHref = new Map((NAV_DESTINATIONS as Entry[]).map((d) => [d.href, d]));
  for (const e of all) assert.equal(e.permission, byHref.get(e.href)?.permission ?? "content", e.label);
  assert.deepEqual(all.filter((e) => e.badge).map((e) => [e.href, e.badge]), [["/emails", "unread-mail"]], "only Correo keeps the unread counter");
});

test("visibleModes and modeGroups filter by permission and hide a mode with nothing to show", () => {
  assert.deepEqual((visibleModes("OWNER", ALL_PERMISSIONS) as Array<{ key: string }>).map((m) => m.key), ["work", "sales", "spaces", "knowledge", "content"]);
  assert.deepEqual((visibleModes(undefined, undefined) as Array<{ key: string }>).map((m) => m.key), ["work", "sales", "spaces", "knowledge", "content"], "legacy session keeps everything");
  const noCrm = { ...ALL_PERMISSIONS, crm: false };
  assert.deepEqual((visibleModes("MEMBER", noCrm) as Array<{ key: string }>).map((m) => m.key), ["spaces", "knowledge", "content"]);
  const mailOnly = { ...Object.fromEntries(Object.keys(ALL_PERMISSIONS).map((k) => [k, false])), mail: true };
  const spaces = visibleModes("MEMBER", mailOnly) as Array<{ key: string; groups: Group[] }>;
  assert.deepEqual(spaces.map((m) => m.key), ["spaces"]);
  assert.deepEqual(spaces[0].groups.flatMap((g) => g.items.map((i) => i.href)), ["/emails"]);
  assert.deepEqual(modeGroups("sales", "MEMBER", noCrm), [], "an empty mode has no groups");
  assert.equal((modeGroups("work", "OWNER", ALL_PERMISSIONS) as Group[]).length, 2);
});

test("modeForPath picks the mode that owns the route (most specific match, sections included)", () => {
  const cases: Array<[string, string | null]> = [
    ["/", null],
    ["/tasks", null],
    ["/projects/42", "work"],
    ["/contacts/9", null],
    ["/companies", "work"],
    ["/appointments", "work"],
    ["/appointment-types", "work"],
    ["/availability", "work"],
    ["/pipeline", "sales"],
    ["/pipeline/123", "sales"],
    ["/pipeline/clientes", "sales"],
    ["/pipeline/historial", "sales"],
    ["/cotizaciones/nueva", "sales"],
    ["/forms/7", "sales"],
    ["/emails", "spaces"],
    ["/campaigns", "spaces"],
    ["/kb/page-1", "knowledge"],
    ["/assistant/new", null],
    ["/boveda/client-1", "knowledge"],
    ["/contenido", "content"],
    ["/contenido/clientes", "content"],
    ["/contenido/recordatorios", "content"],
    ["/contenido/general", "content"],
    ["/contenido/client-7", "content"],
    ["/settings", null],
    ["/settings/equipo", null],
    ["/profile", null],
    ["/tasksx", null],
  ];
  for (const [path, expected] of cases) assert.equal(modeForPath(path), expected, path);
});

test("resolveMode: the route wins, then the stored mode, then Trabajo; parseMode rejects junk", () => {
  assert.equal(resolveMode("/pipeline", "work"), "sales", "a route in another mode switches the mode");
  assert.equal(resolveMode("/settings", "sales"), "sales", "a route with no mode keeps the stored one");
  assert.equal(resolveMode("/settings", null), "work");
  assert.equal(resolveMode("/profile", "nope"), "work", "junk storage falls back");
  assert.equal(parseMode("spaces"), "spaces");
  assert.equal(parseMode("content"), "content");
  assert.equal(parseMode("Ventas"), null);
  assert.equal(parseMode(null), null);
  assert.equal(parseMode(undefined), null);
});

test("each context list opens under exactly one sidebar item", () => {
  assert.deepEqual(CONTEXT_OWNER_HREF, { mail: "/emails", kb: "/kb", vault: "/boveda" });
});

test("contextPanelFor: only Correo (incl. campañas), Docs and Bóveda have their own list (Contenido has none)", () => {
  const cases: Array<[string, string | null]> = [
    ["/emails", "mail"],
    ["/campaigns", "mail"],
    ["/campaigns/abc", "mail"],
    ["/kb", "kb"],
    ["/kb/page-1", "kb"],
    ["/boveda/client-1", "vault"],
    ["/contenido/general", null],
    ["/contenido/client-7", null],
    ["/assistant/new", null],
    ["/", null],
    ["/tasks", null],
    ["/contacts", null],
    ["/pipeline", null],
    ["/kbase", null],
  ];
  for (const [path, expected] of cases) assert.equal(contextPanelFor(path), expected, path);
});

test("storage keys are stable and distinct from the old tree keys", () => {
  assert.equal(MODE_STORAGE_KEY, "noxy.sidebar.mode");
});

test("modeHome is the first visible screen of a mode (clicking a mode opens it)", () => {
  assert.equal(modeHome(visibleModes("OWNER", ALL_PERMISSIONS).find((m) => m.key === "work")!), "/projects", "Inicio vive en la zona fija");
  const sales = visibleModes("OWNER", ALL_PERMISSIONS).find((m) => m.key === "sales")!;
  assert.equal(modeHome(sales), "/pipeline");
  const spaces = visibleModes("OWNER", ALL_PERMISSIONS).find((m) => m.key === "spaces")!;
  assert.equal(modeHome(spaces), "/emails");
  assert.equal(modeHome({ key: "work", label: "Trabajo", groups: [] }), null);
});

test("the mobile bar: Inicio and Más are fixed, three slots are yours, stored and validated", () => {
  assert.equal(MOBILE_TABS_STORAGE_KEY, "noxy.mobile.tabs");
  assert.deepEqual(DEFAULT_MOBILE_TAB_HREFS, ["/appointments", "/contenido", "/emails"]);
  // Sin permiso para contenido ni correo, la barra se rellena con lo comercial y sigue teniendo tres destinos.
  assert.deepEqual(parseMobileTabs(null, ["/appointments", "/pipeline", "/tasks", "/contacts"]), ["/appointments", "/pipeline", "/tasks"]);
  assert.equal(MAX_CUSTOM_TABS, 3);
  // parseMobileTabs: JSON válido, destinos conocidos y sin Inicio, sin repetidos, máximo 3.
  assert.deepEqual(parseMobileTabs('["/emails","/kb"]', ALL_HREFS), ["/emails", "/kb"]);
  assert.deepEqual(parseMobileTabs('["/","/emails","/emails","/nope","/kb","/tasks","/projects"]', ALL_HREFS), ["/emails", "/kb", "/tasks"]);
  assert.deepEqual(parseMobileTabs(null, ALL_HREFS), DEFAULT_MOBILE_TAB_HREFS, "no preference → defaults");
  assert.deepEqual(parseMobileTabs("not json", ALL_HREFS), DEFAULT_MOBILE_TAB_HREFS);
  assert.deepEqual(parseMobileTabs("[]", ALL_HREFS), [], "an empty choice is allowed (only Inicio and Más)");
  // toggleMobileTab: añade hasta 3, quita, y no deja pasar de 3 ni añadir Inicio.
  assert.deepEqual(toggleMobileTab(["/emails"], "/kb", ALL_HREFS), ["/emails", "/kb"]);
  assert.deepEqual(toggleMobileTab(["/emails", "/kb"], "/emails", ALL_HREFS), ["/kb"]);
  assert.deepEqual(toggleMobileTab(["/emails", "/kb", "/tasks"], "/projects", ALL_HREFS), ["/emails", "/kb", "/tasks"], "full: no more");
  assert.deepEqual(toggleMobileTab(["/emails"], "/", ALL_HREFS), ["/emails"], "Inicio is not a slot");
  // customMobileTabs: Inicio primero, luego tus secciones permitidas con su nombre corto.
  const tabs = customMobileTabs(["/contenido", "/boveda", "/forms"], "OWNER", ALL_PERMISSIONS) as Array<{ href: string; label: string }>;
  assert.deepEqual(tabs.map((t) => [t.href, t.label]), [["/", "Inicio"], ["/contenido", "Contenido"], ["/boveda", "Bóveda"], ["/forms", "Formularios"]]);
  const noContent = customMobileTabs(["/contenido", "/forms"], "MEMBER", { ...ALL_PERMISSIONS, content: false }) as Array<{ href: string }>;
  assert.deepEqual(noContent.map((t) => t.href), ["/", "/forms"], "a section you cannot open is skipped");
  assert.deepEqual(mobilePickableHrefs("OWNER", ALL_PERMISSIONS).includes("/"), false, "Inicio is never pickable");
  assert.ok(mobilePickableHrefs("OWNER", ALL_PERMISSIONS).includes("/emails"));
});

test("⌥1…⌥5 eligen el modo por posición; no con otras teclas ni escribiendo", () => {
  const ev = (code: string, extra: Partial<{ metaKey: boolean; ctrlKey: boolean; altKey: boolean; shiftKey: boolean; editable: boolean }> = {}) =>
    modeShortcutIndex({ code, metaKey: false, ctrlKey: false, altKey: true, shiftKey: false, editable: false, ...extra });
  assert.equal(ev("Digit1"), 0);
  assert.equal(ev("Digit5"), 4);
  assert.equal(ev("Digit6"), null);
  assert.equal(ev("Digit1", { altKey: false }), null);
  assert.equal(ev("Digit1", { metaKey: true }), null);
  assert.equal(ev("Digit2", { editable: true }), null);
});

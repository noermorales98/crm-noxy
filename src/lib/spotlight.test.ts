import assert from "node:assert/strict";
import test from "node:test";
import { ALL_PERMISSIONS, MEMBER_DEFAULT_PERMISSIONS, type ModulePermissions } from "./permissions.ts";
import { recentsOfOrg } from "./recent-visits.ts";
import type { SearchHit } from "./search-types.ts";
import { COMMANDS, actionsFor, canOpen, createFromText, groupHits, highlight, isQuestion, matchCommands, matchPages, nextIndex, parseOrder, stillMatching, todayItems, visibleCommands, type Access } from "./spotlight.ts";

const owner: Access = { role: "OWNER", permissions: ALL_PERMISSIONS };
const member: Access = { role: "MEMBER", permissions: MEMBER_DEFAULT_PERMISSIONS };
const none: Access = { role: "MEMBER", permissions: Object.fromEntries(Object.keys(ALL_PERMISSIONS).map((k) => [k, false])) as ModulePermissions };
const ana: SearchHit = { id: "c1", type: "contact", title: "Ana López", href: "/contacts/c1", email: "ana@x.mx", phone: "55" };

test("las acciones siguen los permisos", () => {
  assert.equal(visibleCommands(owner).length, COMMANDS.length);
  const ids = visibleCommands(member).map((c) => c.id);
  assert.ok(!ids.includes("correo") && !ids.includes("pieza") && ids.includes("tarea"));
  assert.deepEqual(visibleCommands(none).map((c) => c.id), ["aviso"]);
});

test("cada acción pide el mismo permiso que la pantalla que abre", () => {
  for (const command of COMMANDS.filter((c) => c.page)) {
    const access: Access = { role: "MEMBER", permissions: { [command.permission!]: true } };
    assert.ok(canOpen(command.page, access), command.id);
    assert.ok(!canOpen(command.page, none), command.id);
  }
});

test("no se ofrece ninguna pantalla que no se pueda abrir", () => {
  const titles = (q: string, access: Access) => matchPages(q, access).map((p) => p.item.title);
  assert.ok(titles("boveda", owner).includes("Bóveda"));
  assert.deepEqual(titles("boveda", member), []);
  assert.deepEqual(titles("equipo", member), []);
  assert.deepEqual(titles("inicio", none), []);
  assert.ok(titles("perfil", none).includes("Perfil"));
  assert.deepEqual(titles("nueva cotizacion", owner).filter((t) => t === "Nueva cotización"), [], "ya es una acción");
});

test("coincide por inicio de palabra: «ana» no encuentra «semana»", () => {
  assert.equal(matchCommands("ana", owner).length, 0);
  assert.equal(matchCommands("añadir contacto", owner)[0].item.id, "contacto");
  assert.deepEqual(parseOrder("añadir empresa Acme", owner)?.prefill, { name: "Acme" });
  assert.equal(matchCommands("cotizacion", owner)[0].item.id, "cotizacion");
  assert.equal(matchCommands("tarea", owner)[0].score, 0);
  assert.ok(matchCommands("mandar", owner).some((c) => c.item.id === "correo"));
});

test("órdenes escritas: solo rellenan la ventana y respetan permisos", () => {
  assert.deepEqual(parseOrder("tarea llamar a Juan", owner)?.prefill, { title: "llamar a Juan" });
  assert.deepEqual(parseOrder("crear contacto Ana López", owner)?.prefill, { name: "Ana López" });
  assert.deepEqual(parseOrder("avisar que mañana cerramos", owner)?.prefill, { title: "mañana cerramos" });
  assert.deepEqual(parseOrder("escribir a ana@x.mx", owner)?.prefill, { to: "ana@x.mx" });
  assert.equal(parseOrder("correo de la semana", owner), null, "sin dirección no se inventa destinatario");
  assert.equal(parseOrder("tarea", owner), null);
  assert.equal(parseOrder("correo ana@x.mx", member), null);
});

test("sin resultados ofrece crear con lo escrito", () => {
  assert.deepEqual(createFromText("Rosa Gil", owner).map((c) => c.command.id), ["contacto", "tarea"]);
  assert.deepEqual(createFromText("cuántas citas tengo con Rosa", owner).map((c) => c.command.id), ["tarea"]);
  assert.deepEqual(createFromText("rosa@x.mx", owner).map((c) => c.command.id), ["correo", "contacto"]);
  assert.deepEqual(createFromText("rosa@x.mx", member).map((c) => c.command.id), ["contacto"]);
  assert.deepEqual(createFromText("Rosa", none), []);
});

test("acciones de un contacto: escribirle solo con permiso y con correo", () => {
  const titles = (hit: SearchHit, access: Access) => actionsFor(hit, access).map((a) => a.title);
  assert.deepEqual(titles(ana, owner), ["Abrir", "Escribirle un correo", "Crear tarea vinculada", "Agendar cita", "Avisar al equipo", "Copiar su correo", "Copiar su teléfono"]);
  assert.ok(!titles(ana, member).includes("Escribirle un correo"));
  assert.ok(!titles({ ...ana, email: undefined }, owner).includes("Escribirle un correo"));
  const task = actionsFor(ana, owner).find((a) => a.title === "Crear tarea vinculada");
  assert.ok(task?.id === "command" && task.prefill.link?.id === "c1" && task.prefill.link.type === "contact");
  assert.deepEqual(titles({ id: "m", type: "email", title: "Hola", href: "/emails" }, owner), ["Abrir"]);
});

test("grupos: la mejor coincidencia primero; lo viejo que ya no coincide se quita", () => {
  const deal: SearchHit = { id: "d", type: "deal", title: "Ana", href: "/pipeline/d" };
  assert.deepEqual(groupHits([ana, deal], "ana").map((g) => g.type), ["deal", "contact"]);
  assert.deepEqual(stillMatching([ana, deal], "ana lop"), [ana]);
  const chat: SearchHit = { id: "h", type: "chat", title: "Cobros", href: "/assistant/h" };
  assert.deepEqual(groupHits([deal, chat], "ana").map((g) => g.type), ["deal", "chat"]);
  assert.deepEqual(groupHits([deal, chat], "ana", "chat").map((g) => g.type), ["chat", "deal"], "en el asistente, los chats delante");
});

test("marca lo que coincide sin perder tildes", () => {
  assert.deepEqual(highlight("Ana López", "lopez"), [{ text: "Ana ", hit: false }, { text: "López", hit: true }]);
  assert.equal(highlight("Mariana y Ana", "ana").find((p) => p.hit)?.text, "Ana");
  for (const text of ["Clínica Ñandú", "a  b", "🎉 fiesta", "ﬁn (x)"]) assert.equal(highlight(text, "(x").map((p) => p.text).join(""), text);
});

test("flechas: cuadrícula de tres y luego lista, sin quedarse atrapado", () => {
  assert.equal(nextIndex("ArrowRight", 0, 12, 9), 1);
  assert.equal(nextIndex("ArrowDown", 1, 12, 9), 4);
  assert.equal(nextIndex("ArrowDown", 7, 12, 9), 9);
  assert.equal(nextIndex("ArrowDown", 4, 12, 8), 7);
  assert.equal(nextIndex("ArrowUp", 9, 12, 9), 8);
  assert.equal(nextIndex("ArrowDown", 11, 12, 9), 0);
  assert.equal(nextIndex("ArrowUp", 0, 12, 9), 11);
  assert.equal(nextIndex("ArrowUp", 0, 3, 0), 2);
  assert.equal(nextIndex("ArrowRight", 9, 12, 9), null);
  assert.equal(nextIndex("ArrowDown", -1, 0, 0), null);
  assert.equal(nextIndex("ArrowDown", 0, 1, 1), 0);
  // Bajando se llega a la última fila desde cualquier columna.
  for (const tiles of [1, 2, 3, 5, 9]) for (let start = 0; start < tiles; start++) {
    let at = start;
    for (let step = 0; step < 20 && at !== tiles + 2; step++) at = nextIndex("ArrowDown", at, tiles + 3, tiles)!;
    assert.equal(at, tiles + 2);
  }
});

test("flechas con una fila suelta antes de la cuadrícula", () => {
  // 0 = asistente, 1-9 = cuadrícula, 10-11 = lista.
  const at = (key: "ArrowDown" | "ArrowUp" | "ArrowLeft" | "ArrowRight", index: number) => nextIndex(key, index, 12, 9, 1);
  assert.deepEqual([at("ArrowDown", 0), at("ArrowDown", 1), at("ArrowDown", 9), at("ArrowDown", 11)], [1, 4, 10, 0]);
  assert.deepEqual([at("ArrowUp", 0), at("ArrowUp", 2), at("ArrowUp", 5), at("ArrowUp", 10)], [11, 0, 2, 9]);
  assert.deepEqual([at("ArrowLeft", 0), at("ArrowRight", 0), at("ArrowLeft", 1), at("ArrowRight", 9)], [null, null, 1, 9]);
  for (const tiles of [1, 2, 3, 5, 9]) {
    const seen = new Set<number>();
    for (let step = 0, i = 0; step < 20; step++) { seen.add(i); i = nextIndex("ArrowDown", i, tiles + 3, tiles, 1)!; }
    assert.ok(seen.has(1) && seen.has(tiles + 1) && seen.has(tiles + 2));
  }
});

test("solo cuenta como pregunta lo que lo es claramente", () => {
  for (const yes of ["¿qué tengo hoy", "tengo citas hoy?", "cuánto debe Ana", "Por qué bajó el mes", "CÓMO va el mes"]) assert.ok(isQuestion(yes), yes);
  for (const no of ["", "?", "¿", "¿?", "Ana López", "Como en casa", "que", "qué", "cotización", "Quesos Ana", "Qué Rico"]) assert.ok(!isQuestion(no), no);
});

test("para hoy: máximo tres y solo lo que se puede abrir", () => {
  const summary = { timeZone: "America/Mexico_City", deals: { overdue: 2, top: [] }, quotes: { expiring: 1, top: [] }, tasks: { overdue: 1, today: 0, top: { id: "t1", title: "Llamar" } }, appointments: { today: [{ id: "a1", startTime: "2026-12-25T18:00:00Z", label: "Juan" }] }, content: { todayPending: 0, overdue: 4 } };
  const items = todayItems(summary, owner);
  assert.equal(items.length, 3);
  assert.deepEqual([items[0].title, items[0].href], ["Llamar", "/tasks?task=t1"]);
  assert.deepEqual(todayItems(summary, none), []);
  assert.deepEqual(todayItems(null, owner), []);
});

test("recientes: las fichas de otra cuenta no salen", () => {
  const list = [
    { href: "/contacts/a", label: "A", root: "/contacts", org: "orgA" },
    { href: "/contacts/b", label: "B", root: "/contacts", org: "orgB" },
    { href: "/contacts/vieja", label: "Sin cuenta", root: "/contacts" },
    { href: "/tasks", label: "Tareas", root: "/tasks" },
  ];
  assert.deepEqual(recentsOfOrg(list, "orgA").map((v) => v.label), ["A", "Tareas"]);
  assert.deepEqual(recentsOfOrg(list, null).map((v) => v.label), ["Tareas"]);
});

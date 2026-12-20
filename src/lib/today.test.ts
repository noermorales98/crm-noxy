import assert from "node:assert/strict";
import test from "node:test";
import { buildToday, todayMoreTotal, todaySummaryLabel, type TodayInput } from "./today.ts";

const TZ = "America/Cancun"; // UTC-5 todo el año
const d = (iso: string) => new Date(iso);
const NOW = d("2026-12-18T14:00:00Z"); // 09:00 locales del 18
const base = (o: Partial<TodayInput> = {}): TodayInput => ({
  now: NOW, timeZone: TZ, totals: { tasks: 0, followUps: 0, content: 0, appointments: 0 }, failed: [], ...o,
});

/** Sin el tope de 3 filas: para las pruebas que miran orden, textos o enlaces de cuatro o más filas a la vez. */
const wide = (o: Partial<TodayInput> = {}): TodayInput => base({ maxRows: 20, ...o });

test("AC1: order task, task, content, appointment", () => {
  const m = buildToday(wide({
    tasks: [
      { id: "t2", title: "B", dueDate: d("2026-12-16T15:00:00Z") },
      { id: "t3", title: "A", dueDate: d("2026-12-15T15:00:00Z") },
    ],
    content: [{ id: "c1", clientId: "cl1", title: "Post", date: d("2026-12-17T00:00:00Z") }],
    appointments: [{ id: "a1", title: "Cita", startTime: d("2026-12-18T17:00:00Z"), endTime: d("2026-12-18T18:00:00Z") }],
    totals: { tasks: 2, followUps: 0, content: 1, appointments: 1 },
  }));
  assert.deepEqual(m.rows.map((r) => r.id), ["t3", "t2", "c1", "a1"]);
  assert.deepEqual(m.rows.map((r) => r.when), ["venció hace 3 d", "venció hace 2 d", "atrasada 1 d", "12:00"]);
  assert.deepEqual(m.rows.map((r) => r.overdue), [true, true, true, false]);
  assert.deepEqual(m.rows.map((r) => r.href), ["/tasks?task=t3", "/tasks?task=t2", "/contenido/cl1", "/appointments/a1"]);
  assert.equal(m.empty, false);
  assert.deepEqual(m.more, []);
});

test("near midnight in Cancún: UTC is already next day but local day is still the 18th", () => {
  const now = d("2026-12-19T03:30:00Z"); // 22:30 del 18 en Cancún
  const m = buildToday(base({
    now,
    tasks: [
      { id: "hoy", title: "H", dueDate: d("2026-12-18T20:00:00Z") }, // 15:00 del 18
      { id: "ayer", title: "Y", dueDate: d("2026-12-17T20:00:00Z") },
    ],
    totals: { tasks: 2, followUps: 0, content: 0, appointments: 0 },
  }));
  assert.deepEqual(m.rows.map((r) => [r.id, r.overdue, r.when]), [["ayer", true, "vence ayer"], ["hoy", false, "hoy"]]);
});

test("content uses its UTC day as the day key", () => {
  const now = d("2026-12-19T03:30:00Z"); // hoy local = 18
  const m = buildToday(base({
    now,
    content: [{ id: "c", clientId: "k", title: "P", date: d("2026-12-17T00:00:00Z") }],
    totals: { tasks: 0, followUps: 0, content: 1, appointments: 0 },
  }));
  // hoy local = 18 (en UTC ya sería 19 → "2 d")
  assert.equal(m.rows[0].when, "atrasada 1 d");
});

test("tope de 3 filas (crítica F1: «Hoy» ocupaba el primer pliegue) con 8 elementos: los «Ver N más» suman 5 y cada destino usa sus totales", () => {
  const tasks = Array.from({ length: 6 }, (_, i) => ({ id: `t${i}`, title: "T", dueDate: d(`2026-12-1${i}T15:00:00Z`) }));
  const followUps = [
    { id: "f1", title: "F", followUpAt: d("2026-12-17T15:00:00Z") },
    { id: "f2", title: "F", followUpAt: d("2026-12-18T15:00:00Z") },
  ];
  const m = buildToday(base({ tasks, followUps, totals: { tasks: 6, followUps: 2, content: 0, appointments: 0 } }));
  assert.equal(m.rows.length, 3);
  assert.equal(m.more.reduce((n, x) => n + x.count, 0), 5);
  const visibleTasks = m.rows.filter((r) => r.source === "task").length;
  const mt = m.more.find((x) => x.source === "task");
  assert.equal(mt?.count, 6 - visibleTasks);
  assert.equal(mt?.href, "/tasks");
});

test("con tope de 3 filas, more uses totals even when source arrays are truncated", () => {
  const tasks = Array.from({ length: 6 }, (_, i) => ({ id: `t${i}`, title: "T", dueDate: d("2026-12-10T15:00:00Z") }));
  const m = buildToday(base({ tasks, totals: { tasks: 20, followUps: 0, content: 0, appointments: 0 } }));
  assert.equal(m.rows.length, 3);
  assert.deepEqual(m.more, [{ source: "task", href: "/tasks", label: "Ver 17 más en Tareas", count: 17 }]);
});

test("con tope de 3 filas (F1), exactamente 4 elementos muestran 3 filas y UN «Ver 1 más»", () => {
  const tasks = Array.from({ length: 4 }, (_, i) => ({ id: `t${i}`, title: "T", dueDate: d(`2026-12-1${i}T15:00:00Z`) }));
  const m = buildToday(base({ tasks, totals: { tasks: 4, followUps: 0, content: 0, appointments: 0 } }));
  assert.equal(m.rows.length, 3);
  assert.deepEqual(m.more, [{ source: "task", href: "/tasks", label: "Ver 1 más en Tareas", count: 1 }]);
});

test("more hrefs and labels per source", () => {
  const m = buildToday(wide({
    tasks: [{ id: "t", title: "T", dueDate: d("2026-12-01T15:00:00Z") }],
    followUps: [{ id: "f", title: "F", followUpAt: d("2026-12-02T15:00:00Z") }],
    content: [{ id: "c", clientId: "k", title: "C", date: d("2026-12-03T00:00:00Z") }],
    appointments: [{ id: "a", title: "A", startTime: d("2026-12-18T17:00:00Z"), endTime: d("2026-12-18T18:00:00Z") }],
    totals: { tasks: 5, followUps: 5, content: 5, appointments: 5 },
  }));
  const by = Object.fromEntries(m.more.map((x) => [x.source, x]));
  assert.equal(by.followUp.href, "/pipeline");
  assert.equal(by.followUp.label, "Ver 4 más en Seguimientos");
  assert.equal(by.content.href, "/contenido/general");
  assert.equal(by.content.label, "Ver 4 más en Contenido");
  assert.equal(by.appointment.href, "/appointments");
  assert.equal(by.appointment.label, "Ver 4 más en Citas");
});

test("absent content source contributes no rows and no more", () => {
  const m = buildToday(base({
    tasks: [{ id: "t", title: "T", dueDate: d("2026-12-18T15:00:00Z") }],
    totals: { tasks: 1, followUps: 0, content: 9, appointments: 0 },
  }));
  assert.equal(m.rows.length, 1);
  assert.deepEqual(m.more, []);
});

test("canComplete only for task and followUp", () => {
  const m = buildToday(wide({
    tasks: [{ id: "t", title: "T", dueDate: d("2026-12-18T15:00:00Z") }],
    followUps: [{ id: "f", title: "F", followUpAt: d("2026-12-18T15:00:00Z") }],
    content: [{ id: "c", clientId: "k", title: "C", date: d("2026-12-10T00:00:00Z") }],
    appointments: [{ id: "a", title: "A", startTime: d("2026-12-18T17:00:00Z"), endTime: d("2026-12-18T18:00:00Z") }],
    totals: { tasks: 1, followUps: 1, content: 1, appointments: 1 },
  }));
  const by = Object.fromEntries(m.rows.map((r) => [r.source, r.canComplete]));
  assert.deepEqual(by, { task: true, followUp: true, content: false, appointment: false });
  const f = m.rows.find((r) => r.source === "followUp")!;
  assert.equal(f.href, "/pipeline/f");
});

test("today ordering: appointments by time first, then the rest by source order, then id", () => {
  const m = buildToday(wide({
    tasks: [{ id: "tb", title: "T", dueDate: d("2026-12-18T15:00:00Z") }, { id: "ta", title: "T", dueDate: d("2026-12-18T16:00:00Z") }],
    followUps: [{ id: "f", title: "F", followUpAt: d("2026-12-18T15:00:00Z") }],
    appointments: [
      { id: "a2", title: "A", startTime: d("2026-12-18T19:00:00Z"), endTime: d("2026-12-18T20:00:00Z") },
      { id: "a1", title: "A", startTime: d("2026-12-18T15:00:00Z"), endTime: d("2026-12-18T20:00:00Z") },
    ],
    totals: { tasks: 2, followUps: 1, content: 0, appointments: 2 },
  }));
  assert.deepEqual(m.rows.map((r) => r.id), ["a1", "a2", "ta", "tb", "f"]);
  assert.deepEqual(m.rows.map((r) => r.when).slice(0, 2), ["10:00", "14:00"]);
});

test("empty with nextAppointment", () => {
  const m = buildToday(base({
    nextAppointment: { id: "n", title: "Demo", startTime: d("2026-12-19T15:00:00Z"), endTime: d("2026-12-19T16:00:00Z") },
  }));
  assert.equal(m.empty, true);
  assert.deepEqual(m.rows, []);
  assert.deepEqual(m.nextAppointment, { title: "Demo", when: "mañana 10:00", href: "/appointments/n" });
});

test("nextAppointment further away shows weekday and date", () => {
  const m = buildToday(base({
    nextAppointment: { id: "n", title: "Demo", startTime: d("2026-12-21T15:00:00Z"), endTime: d("2026-12-21T16:00:00Z") },
  }));
  assert.equal(m.nextAppointment?.when, "lun 21 dic 10:00");
});

test("failed sources: labeled, and not empty", () => {
  const m = buildToday(base({ failed: ["task", "followUp", "content", "appointment"] }));
  assert.equal(m.empty, false);
  assert.deepEqual(m.failed, [
    { source: "task", label: "Tareas" },
    { source: "followUp", label: "Seguimientos" },
    { source: "content", label: "Contenido" },
    { source: "appointment", label: "Citas" },
  ]);
});

test("when texts: 'vence ayer', 'venció hace N d', 'hoy', 'atrasada N d'", () => {
  const m = buildToday(wide({
    tasks: [
      { id: "t1", title: "T", dueDate: d("2026-12-17T15:00:00Z") },
      { id: "t2", title: "T", dueDate: d("2026-12-14T15:00:00Z") },
      { id: "t3", title: "T", dueDate: d("2026-12-18T15:00:00Z") },
    ],
    followUps: [{ id: "f1", title: "F", followUpAt: d("2026-12-17T15:00:00Z") }],
    content: [{ id: "c4", clientId: "k", title: "C", date: d("2026-12-14T00:00:00Z") }],
    totals: { tasks: 3, followUps: 1, content: 1, appointments: 0 },
  }));
  const w = Object.fromEntries(m.rows.map((r) => [r.id, r.when]));
  assert.deepEqual(w, { t1: "vence ayer", t2: "venció hace 4 d", t3: "hoy", f1: "vence ayer", c4: "atrasada 4 d" });
});

test("tareas solo con fecha (medianoche UTC) cuentan por su día de calendario, no por la zona", () => {
  // El formulario de Tareas guarda «2026-12-18» como 2026-12-18T00:00Z, que en Cancún es la tarde del 17.
  const m = buildToday(base({
    tasks: [
      { id: "hoy", title: "H", dueDate: d("2026-12-18T00:00:00Z") },
      { id: "ayer", title: "Y", dueDate: d("2026-12-17T00:00:00Z") },
      { id: "manana", title: "M", dueDate: d("2026-12-19T00:00:00Z") },
    ],
    totals: { tasks: 3, followUps: 0, content: 0, appointments: 0 },
  }));
  assert.deepEqual(m.rows.map((r) => [r.id, r.overdue, r.when]), [["ayer", true, "vence ayer"], ["hoy", false, "hoy"]]);
});

test("tareas solo con fecha en una zona al este de UTC (Madrid) también cuentan por su día", () => {
  const m = buildToday(base({
    timeZone: "Europe/Madrid",
    now: d("2026-12-18T23:30:00Z"), // 00:30 del 19 en Madrid
    tasks: [
      { id: "hoy", title: "H", dueDate: d("2026-12-19T00:00:00Z") },
      { id: "ayer", title: "Y", dueDate: d("2026-12-18T00:00:00Z") },
      { id: "manana", title: "M", dueDate: d("2026-12-20T00:00:00Z") },
    ],
    totals: { tasks: 3, followUps: 0, content: 0, appointments: 0 },
  }));
  assert.deepEqual(m.rows.map((r) => [r.id, r.overdue, r.when]), [["ayer", true, "vence ayer"], ["hoy", false, "hoy"]]);
});

test("F21 la cabecera resume lo que se ve: atrasadas, para hoy y «más»; vacía si no hay nada", () => {
  const late = { overdue: true };
  const now = { overdue: false };
  assert.equal(todaySummaryLabel([], 0), "");
  assert.equal(todaySummaryLabel([late], 0), "1 atrasada");
  assert.equal(todaySummaryLabel([late, late, late], 0), "3 atrasadas");
  assert.equal(todaySummaryLabel([now], 0), "1 para hoy");
  assert.equal(todaySummaryLabel([now, now], 0), "2 para hoy");
  assert.equal(todaySummaryLabel([late, now, now], 0), "1 atrasada · 2 para hoy");
  // Si todo lo visible es atrasado, lo oculto puede serlo o no: se dice «más», no se adivina.
  assert.equal(todaySummaryLabel([late, late, late], 2), "3 atrasadas · 2 más");
  assert.equal(todaySummaryLabel([late, now, now], 3), "1 atrasada · 2 para hoy · 3 más");
  assert.equal(todaySummaryLabel([], 2), "2 más");
});

test("F23 todayMoreTotal suma los elementos ocultos de todas las fuentes", () => {
  assert.equal(todayMoreTotal([]), 0);
  assert.equal(todayMoreTotal([{ count: 2 }, { count: 3 }]), 5);
});

test("F3 contenido y citas llevan etiqueta de acción; tareas y seguimientos no (ya se completan)", () => {
  const m = buildToday(wide({
    tasks: [{ id: "t", title: "T", dueDate: d("2026-12-17T15:00:00Z") }],
    followUps: [{ id: "f", title: "F", followUpAt: d("2026-12-17T15:00:00Z") }],
    content: [{ id: "c", clientId: "k", title: "P", date: d("2026-12-17T00:00:00Z") }],
    appointments: [{ id: "a", title: "A", startTime: d("2026-12-18T17:00:00Z"), endTime: d("2026-12-18T18:00:00Z") }],
    totals: { tasks: 1, followUps: 1, content: 1, appointments: 1 },
  }));
  const label = Object.fromEntries(m.rows.map((r) => [r.id, r.actionLabel]));
  assert.deepEqual(label, { t: undefined, f: undefined, c: "Abrir pieza", a: "Abrir cita" });
});

test("F3 una cita con enlace propio (evento de Google) usa ese enlace, no /appointments/<id>", () => {
  const m = buildToday(base({
    appointments: [{ id: "g1", title: "Configurar correos", startTime: d("2026-12-19T01:00:00Z"), endTime: d("2026-12-19T02:00:00Z"), href: "/appointments" }],
    totals: { tasks: 0, followUps: 0, content: 0, appointments: 1 },
  }));
  assert.equal(m.rows[0].href, "/appointments");
  assert.equal(m.rows[0].when, "20:00"); // 01:00Z = 20:00 del 18 en Cancún
});

test("F3 la acción de un evento de Google no promete una cita: «Ver agenda»", () => {
  const m = buildToday(base({
    appointments: [{ id: "g1", title: "Evento", startTime: d("2026-12-19T01:00:00Z"), endTime: d("2026-12-19T02:00:00Z"), href: "/appointments" }],
    totals: { tasks: 0, followUps: 0, content: 0, appointments: 1 },
  }));
  assert.equal(m.rows[0].actionLabel, "Ver agenda");
});

// F22 (decidido por la dueña): las piezas de contenido de una misma clienta se agrupan en una sola fila.
const piece = (id: string, clientId: string, day: string, clientName = "Angie Lomeli") =>
  ({ id, clientId, clientName, title: `${clientName} — ${id}`, date: d(`${day}T00:00:00Z`) });

test("F22 dos o más piezas de la misma clienta son una fila con el atraso mayor y el enlace a la clienta", () => {
  const m = buildToday(base({
    content: [piece("a", "cl1", "2026-12-11"), piece("b", "cl1", "2026-12-15"), piece("c", "cl2", "2026-12-17", "Rosa Díaz")],
    totals: { tasks: 0, followUps: 0, content: 3, appointments: 0 },
  }));
  assert.equal(m.rows.length, 2);
  const g = m.rows[0];
  assert.equal(g.key, "content:client:cl1");
  assert.equal(g.title, "Angie Lomeli · 2 piezas");
  assert.equal(g.when, "atrasada 7 d");
  assert.equal(g.overdue, true);
  assert.equal(g.count, 2);
  assert.equal(g.href, "/contenido/cl1");
  assert.equal(g.canComplete, false);
  assert.equal(g.actionLabel, "Abrir clienta");
  assert.equal(m.rows[1].key, "content:c"); // una sola pieza: fila normal, sin agrupar
  assert.equal(m.rows[1].count, undefined);
  assert.deepEqual(m.more, []);
});

test("F22 «Ver N más» cuenta piezas, no filas: una fila agrupada de 3 descuenta 3", () => {
  const m = buildToday(base({
    content: [piece("a", "cl1", "2026-12-11"), piece("b", "cl1", "2026-12-15"), piece("c", "cl1", "2026-12-17")],
    totals: { tasks: 0, followUps: 0, content: 8, appointments: 0 },
  }));
  assert.equal(m.rows.length, 1);
  assert.equal(m.more[0].count, 5);
  assert.equal(m.more[0].label, "Ver 5 más en Contenido");
});

test("F22 un grupo solo de hoy dice «hoy» y no es atrasado; sin nombre de clienta usa «N piezas»", () => {
  const m = buildToday(base({
    content: [
      { id: "a", clientId: "cl1", title: "x", date: d("2026-12-18T00:00:00Z") },
      { id: "b", clientId: "cl1", title: "y", date: d("2026-12-18T00:00:00Z") },
    ],
    totals: { tasks: 0, followUps: 0, content: 2, appointments: 0 },
  }));
  assert.equal(m.rows[0].title, "2 piezas");
  assert.equal(m.rows[0].when, "hoy");
  assert.equal(m.rows[0].overdue, false);
});

test("F22 el grupo cuenta como una fila del tope de tres y no desplaza lo demás", () => {
  const m = buildToday(base({
    tasks: [{ id: "t", title: "T", dueDate: d("2026-12-10T20:00:00Z") }],
    content: [piece("a", "cl1", "2026-12-11"), piece("b", "cl1", "2026-12-12"), piece("c", "cl1", "2026-12-13")],
    appointments: [{ id: "p", title: "Cita", startTime: d("2026-12-18T16:00:00Z"), endTime: d("2026-12-18T17:00:00Z") }],
    totals: { tasks: 1, followUps: 0, content: 3, appointments: 1 },
  }));
  assert.deepEqual(m.rows.map((r) => r.source), ["task", "content", "appointment"]);
});

test("F22 el resumen de la cabecera cuenta piezas de las filas agrupadas", () => {
  assert.equal(todaySummaryLabel([{ overdue: true, count: 3 }, { overdue: false }], 0), "3 atrasadas · 1 para hoy");
});

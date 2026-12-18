import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error: node --test carga el .ts directo
import { createActionsFor, dayKey, listHints, modeAlert, nextAppointment, suggestions } from "./sidebar-insights.ts";

const NOW = new Date("2026-12-16T16:00:00Z"); // 11:00 en Cancún

const summary = {
  timeZone: "America/Cancun",
  deals: { overdue: 2, top: [{ id: "d1", title: "EnglishOn", followUpAt: "2026-12-14T15:00:00Z" }] },
  quotes: { expiring: 1, top: [{ folio: "COT-1", clientName: "UNBROKEN", validUntil: "2026-12-17T12:00:00Z" }] },
  tasks: { overdue: 1, today: 3, top: { id: "t1", title: "Llamar a Yaret" } },
  appointments: { today: [{ id: "a0", startTime: "2026-12-16T14:00:00Z", label: "Temprano" }, { id: "a1", startTime: "2026-12-16T16:30:00Z", label: "Demo" }] },
  content: { todayPending: 3 },
};

test("avisos: solo secciones visibles, urgentes primero y con tope de 2", () => {
  const hints = listHints(summary, ["/pipeline", "/cotizaciones", "/forms"]);
  assert.deepEqual(hints.map((h: { href: string }) => h.href), ["/pipeline", "/cotizaciones"]);
  assert.equal(hints[0].label, "2 vencidos");
  assert.equal(listHints(summary, ["/tasks", "/appointments", "/pipeline"]).length, 2);
  assert.deepEqual(listHints(null, ["/pipeline"]), []);
});

test("sugerencias: el modo abierto sube las suyas", () => {
  assert.equal(suggestions(summary, "sales", NOW)[0].id, "deal:d1");
  assert.match(suggestions(summary, "sales", NOW)[0].text, /vencido hace 2 días/);
  assert.equal(suggestions(summary, "content", NOW)[0].href, "/contenido/general");
  assert.equal(suggestions(summary, "work", NOW)[0].text, "Tienes pendiente «Llamar a Yaret».");
  assert.match(suggestions(summary, "sales", NOW)[1].text, /vence mañana/);
});

test("próxima cita: salta las que ya pasaron", () => {
  assert.equal(nextAppointment(summary, NOW)?.id, "a1");
});

test("dayKey cuenta el día en la zona de la organización", () => {
  assert.equal(dayKey(new Date("2026-12-17T03:00:00Z"), "America/Cancun"), "2026-12-16");
});

test("Nuevo: manda la pantalla, luego el modo, sin repetir", () => {
  const onQuotes = createActionsFor("/cotizaciones", "sales");
  assert.equal(onQuotes.primary.kind, "cotizacion");
  assert.ok(!onQuotes.more.some((a: { kind: string }) => a.kind === "cotizacion"));
  assert.equal(createActionsFor("/forms", "sales").primary.kind, "deal");
  assert.equal(createActionsFor("/kb/abc", "knowledge").primary.kind, "tarea");
  assert.equal(createActionsFor("/contenido/clientes", "content").primary.kind, "pieza");
  assert.ok(createActionsFor("/", "work").more.length <= 4);
});

test("aviso del modo: tono más urgente de sus secciones y correos sin leer", () => {
  const sales = modeAlert(summary, ["/pipeline", "/cotizaciones", "/forms"]);
  assert.equal(sales!.tone, "danger");
  assert.match(sales!.aria, /2 deals con seguimiento vencido, 1 cotización por vencer/);
  const mail = modeAlert(summary, ["/emails"], 12);
  assert.deepEqual([mail!.tone, mail!.count, mail!.aria], ["info", 12, "12 correos sin leer"]);
  assert.equal(modeAlert(summary, ["/kb", "/boveda"]), null);
  assert.equal(modeAlert(null, ["/pipeline"]), null);
});

test("contenido atrasado: aviso rojo en Calendario y manda sobre el de hoy", () => {
  const late = { ...summary, content: { todayPending: 3, overdue: 8 } };
  const [hint] = listHints(late, ["/contenido/general"]);
  assert.deepEqual([hint.tone, hint.label, hint.aria], ["danger", "8 atrasadas", "8 piezas de contenido atrasadas"]);
  assert.equal(modeAlert(late, ["/contenido", "/contenido/general"])!.tone, "danger");
  assert.equal(listHints(summary, ["/contenido/general"])[0].label, "3 hoy", "sin atrasadas sigue el aviso de hoy");
});

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { dayState, hoursOn, isDayOpen, openStarts, parseBlocked, parseExtra, readBlocked, weekErrors } from "./booking-hours.ts";
import { parseAppointmentType, slugify } from "./appointment-type-input.ts";
import { parseSchedule } from "./schedule-input.ts";
import { timezoneLabel, timezoneOptions, utcOffset } from "./timezones.ts";
import { weekSummary } from "./week-summary.ts";

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const CUN = "America/Cancun";
const NOW = new Date("2027-07-01T12:00:00Z");
const day = (dayOfWeek: number, startTime = "09:00", endTime = "12:00") => ({ dayOfWeek, startTime, endTime });
// 2027-07-05 es lunes; 2027-07-10, sábado.
const base = { date: "2027-07-05", timezone: CUN, hours: [{ startTime: "09:00", endTime: "12:00" }], duration: 60, buffer: 0, appointments: [], blocked: [], now: NOW };
const at = (starts: Date[]) => starts.map((start) => start.toISOString().slice(11, 16));

test("los huecos respetan la zona, las citas, los bloqueos y el descanso", () => {
  assert.deepEqual(at(openStarts(base)), ["14:00", "15:00", "16:00"]);
  const taken = [{ start: new Date("2027-07-05T14:00:00Z"), end: new Date("2027-07-05T15:00:00Z") }];
  assert.deepEqual(at(openStarts({ ...base, appointments: taken })), ["15:00", "16:00"]);
  // Con 30 min de descanso los inicios van cada 90, y el que queda pegado a la cita no se ofrece.
  assert.deepEqual(at(openStarts({ ...base, buffer: 30 })), ["14:00", "15:30"]);
  assert.deepEqual(at(openStarts({ ...base, buffer: 30, appointments: [{ start: new Date("2027-07-05T15:10:00Z"), end: new Date("2027-07-05T15:20:00Z") }] })), []);
  assert.deepEqual(at(openStarts({ ...base, blocked: taken })), ["15:00", "16:00"]);
  assert.deepEqual(openStarts({ ...base, duration: 0 }), []);
  assert.deepEqual(at(openStarts({ ...base, now: new Date("2027-07-05T14:30:00Z") })), ["15:00", "16:00"]);
});

test("un día puede tener varios tramos y un día extra abre un sábado cerrado", () => {
  const week = [day(1, "09:00", "14:00"), day(1, "16:00", "19:00")];
  assert.equal(hoursOn("2027-07-05", week, []).length, 2);
  const extra = [{ date: "2027-07-10", startTime: "10:00", endTime: "13:00" }];
  assert.deepEqual(hoursOn("2027-07-10", week, extra), [{ startTime: "10:00", endTime: "13:00" }]);
  // El extra que alarga la tarde se une: no repite huecos.
  assert.deepEqual(hoursOn("2027-07-05", week, [{ date: "2027-07-05", startTime: "18:00", endTime: "21:00" }])[1], { startTime: "16:00", endTime: "21:00" });
});

test("el calendario público deja elegir el día extra, y no el pasado ni lo demasiado lejano", () => {
  const type = { maxAdvanceDays: 30, schedule: { slots: [day(1)] }, extraDates: ["2027-07-10"] };
  const now = new Date(2027, 6, 1, 9);
  assert.equal(isDayOpen(type, new Date(2027, 6, 5), now), true);
  assert.equal(isDayOpen(type, new Date(2027, 6, 10), now), true);
  assert.equal(isDayOpen(type, new Date(2027, 6, 17), now), false);
  assert.equal(isDayOpen(type, new Date(2027, 5, 28), now), false);
  assert.equal(isDayOpen(type, new Date(2027, 7, 9), now), false);
  for (const page of ["app/schedule/[slug]/page.tsx", "app/book/[token]/page.tsx", "app/form/[id]/page.tsx"]) assert.match(read(page), /isDayOpen\(/, page);
  for (const route of ["app/api/public/appointment-types/[id]/route.ts", "app/api/public/book/[token]/route.ts", "app/api/public/forms/[id]/route.ts"]) assert.match(read(route), /upcomingExtraDates\(/, route);
});

test("reservar vuelve a hacer la cuenta de los huecos antes de guardar nada", () => {
  for (const [file, saves] of [["app/api/public/appointment-types/[id]/book/route.ts", "contact.create"], ["app/api/public/book/[token]/submit/route.ts", "contact.create"], ["app/api/public/forms/[id]/submit/route.ts", "deal.create"]]) {
    const src = read(file);
    const check = src.indexOf("await isStartOpen(");
    assert.ok(check > 0 && check < src.indexOf(saves), file);
    // Negada y con salida 409: ignorar el resultado o invertirlo rompe la prueba.
    assert.match(src, /if \(!\(await isStartOpen\([\s\S]{0,120}?\)\)\) \{\s*return [\s\S]{0,200}?409/, file);
  }
});

test("un bloqueo de varios días es un solo registro y se vuelve a leer igual", () => {
  const parsed = parseBlocked({ title: " Vacaciones ", from: "2027-12-20", to: "2028-01-02", allDay: true }, CUN, "2027-07-01");
  assert.ok(parsed.ok);
  assert.equal(parsed.value.start.toISOString(), "2027-12-20T05:00:00.000Z");
  const again = readBlocked(parsed.value, CUN);
  assert.deepEqual([again.title, again.from, again.to, again.allDay], ["Vacaciones", "2027-12-20", "2028-01-02", true]);
  // Si la marca cambia de zona, el bloqueo se lee por horas y en dos días: se tiene que poder volver a guardar igual.
  const moved = readBlocked(parsed.value, "America/Mexico_City");
  assert.equal(moved.allDay, false);
  const restored = parseBlocked(moved, "America/Mexico_City", "2027-07-01");
  assert.ok(restored.ok && restored.value.start.getTime() === parsed.value.start.getTime());
  const bad = (body: Record<string, unknown>) => parseBlocked({ from: "2027-07-05", ...body }, CUN, "2027-07-01").ok;
  assert.equal(bad({ startTime: "18:00", endTime: "09:00" }), false);
  assert.equal(bad({ to: "2027-07-01", allDay: true }), false);
  assert.equal(bad({ from: "2027-02-31", allDay: true }), false);
  assert.equal(bad({ from: "2027-06-01", allDay: true }), false);
  assert.equal(parseExtra({ date: "2027-07-10", startTime: "10:00", endTime: "" }, "2027-07-01").ok, false);
});

test("el calendario de la pantalla dice cómo queda cada día", () => {
  const week = [day(1, "09:00", "18:00")];
  const block = (start: string, end: string) => [{ start, end }];
  const state = (date: string, extras = [] as { date: string; startTime: string; endTime: string }[], blocked = [] as { start: string; end: string }[]) => dayState(date, week, CUN, extras, blocked).state;
  assert.equal(state("2027-07-05"), "open");
  assert.equal(state("2027-07-06"), "closed");
  assert.equal(state("2027-07-06", [{ date: "2027-07-06", startTime: "10:00", endTime: "12:00" }]), "extra");
  assert.equal(state("2027-07-05", [], block("2027-07-05T05:00:00Z", "2027-07-06T04:59:59Z")), "blocked");
  assert.equal(state("2027-07-05", [], block("2027-07-05T14:00:00Z", "2027-07-05T16:00:00Z")), "partial");
  // Dos bloqueos seguidos cierran el día entero; con un hueco entre medias, no.
  assert.equal(state("2027-07-05", [], [...block("2027-07-05T14:00:00Z", "2027-07-05T17:00:00Z"), ...block("2027-07-05T17:00:00Z", "2027-07-05T23:00:00Z")]), "blocked");
  assert.equal(state("2027-07-05", [], [...block("2027-07-05T14:00:00Z", "2027-07-05T16:00:00Z"), ...block("2027-07-05T17:00:00Z", "2027-07-05T23:00:00Z")]), "partial");
});

test("el horario rechaza horas vacías, al revés o empalmadas, y sin horas no las borra", () => {
  assert.deepEqual(Object.keys(weekErrors([day(1, "18:00", "09:00"), day(2, "", "09:00"), day(3)])), ["1", "2"]);
  assert.match(weekErrors([day(1, "09:00", "14:00"), day(1, "13:00", "18:00")])[1], /empalman/);
  assert.equal(parseSchedule({ name: "A", timezone: CUN, slots: [day(1, "18:00", "09:00")] }, false).ok, false);
  assert.equal(parseSchedule({ name: "A", timezone: "Marte/Base", slots: [] }, false).ok, false);
  const renamed = parseSchedule({ name: "Nuevo" }, true);
  assert.ok(renamed.ok && renamed.value.slots === undefined);
});

test("tipo de cita: dirección limpia, límites y edición parcial", () => {
  assert.equal(slugify("Asesoría de diseño"), "asesoria-de-diseno");
  const full = { name: "Consulta", duration: "30", slug: "consulta", scheduleId: "h1" };
  assert.ok(parseAppointmentType(full, false).ok);
  for (const wrong of [{ slug: "consulta 1/2" }, { duration: "0" }, { bufferAfter: -5 }, { name: " " }, { maxAdvanceDays: 0 }]) assert.equal(parseAppointmentType({ ...full, ...wrong }, false).ok, false, JSON.stringify(wrong));
  assert.deepEqual(parseAppointmentType({ isActive: false }, true), { ok: true, value: { isActive: false } });
});

test("borrar no arrastra citas y un horario ajeno no se toca", () => {
  assert.match(read("app/api/appointment-types/[id]/route.ts"), /deleteMany\(\{ where: \{ id, organizationId, appointments: \{ none: \{\} \} \} \}\)/);
  const schedule = read("app/api/availability/[id]/route.ts");
  assert.match(schedule, /deleteMany\(\{ where: \{ id, organizationId, appointmentTypes: \{ none: \{\} \} \} \}\)/);
  assert.ok(schedule.indexOf("updateMany({ where: { id, organizationId }") < schedule.indexOf("availabilitySlot.deleteMany"));
  assert.doesNotMatch(read("app/api/public/appointment-types/[id]/route.ts"), /\.\.\.safe|schedule: schedule/);
});

test("zonas: una opción por zona, desfase calculado y la desconocida se conserva", () => {
  assert.equal(timezoneLabel(CUN, NOW), "Cancún (UTC-5)");
  assert.notEqual(utcOffset("Europe/Madrid", new Date("2027-01-10")), utcOffset("Europe/Madrid", NOW));
  const zones = timezoneOptions(CUN).flatMap((group) => group.zones.map((item) => item.zone));
  assert.equal(new Set(zones).size, zones.length);
  assert.equal(timezoneOptions("Asia/Tokyo")[0].zones[0].zone, "Asia/Tokyo");
});

test("el resumen junta los días seguidos con las mismas horas", () => {
  assert.equal(weekSummary([1, 2, 3, 4, 5].map((d) => day(d)).concat(day(6, "10:00", "14:00"))), "Lun a vie 09:00 a 12:00 · sáb 10:00 a 14:00");
  assert.equal(weekSummary([]), "Sin días abiertos");
});

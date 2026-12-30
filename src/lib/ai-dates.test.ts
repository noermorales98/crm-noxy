import test from "node:test";
import assert from "node:assert/strict";
import { aiDates, appointmentLine, localizedJson } from "./ai-dates.ts";

// El servidor de producción corre en UTC.
process.env.TZ = "UTC";
const TZ = "America/Cancun";
const d = (iso: string) => new Date(iso);

test("la cita del 30 de diciembre a las 8 p. m. no se cuenta como jueves a la 1 a. m.", () => {
  const text = aiDates(TZ).dateTime(d("2026-12-31T01:00:00Z"));
  assert.match(text, /mié/);
  assert.match(text, /30/);
  assert.match(text, /08:00\s*p/);
});

test("una cita a las 7 p. m. (medianoche UTC exacta) sigue siendo un instante", () => {
  const text = aiDates(TZ).dateTime(d("2026-12-31T00:00:00Z"));
  assert.match(text, /30/);
  assert.match(text, /07:00\s*p/);
});

test("un vencimiento con solo fecha no se mueve al día anterior; con hora usa la zona", () => {
  const dates = aiDates(TZ);
  assert.match(dates.dueDay(d("2026-12-24T00:00:00Z")), /24/);
  assert.match(dates.dueDay(d("2026-12-24T02:30:00Z")), /23/);
  assert.match(dates.calendarDay(d("2026-12-24T00:00:00Z")), /24/);
});

test("por la noche, «hoy» sigue siendo el día de Cancún", () => {
  const now = d("2026-12-31T01:30:00Z"); // miércoles 30, 8:30 p. m.
  const dates = aiDates(TZ, now);
  assert.equal(dates.utcToday.toISOString(), "2026-12-30T00:00:00.000Z");
  assert.equal(dates.startOfWeek.toISOString(), "2026-12-27T05:00:00.000Z");
  assert.equal(dates.startOfMonth.toISOString(), "2026-12-01T05:00:00.000Z");
  assert.deepEqual(dates.dueToday, {
    OR: [
      { dueDate: d("2026-12-30T00:00:00Z") },
      { dueDate: { gte: d("2026-12-30T05:00:00Z"), lt: d("2026-12-31T05:00:00Z"), not: d("2026-12-31T00:00:00Z") } },
    ],
  });
  assert.deepEqual(dates.dueBeforeToday, { dueDate: { lt: d("2026-12-30T05:00:00Z"), not: d("2026-12-30T00:00:00Z") } });
  assert.deepEqual(dates.dueOverdue, { dueDate: { lt: now, notIn: [d("2026-12-30T00:00:00Z"), d("2026-12-31T00:00:00Z")] } });
});

test("lo que vence hoy no está vencido; lo de ayer sí", () => {
  const dates = aiDates(TZ, d("2026-12-31T01:30:00Z"));
  assert.equal(dates.isOverdue(d("2026-12-30T00:00:00Z")), false);
  assert.equal(dates.isOverdue(d("2026-12-29T00:00:00Z")), true);
});

test("la línea de la cita lleva su título y el invitado si no hay contacto", () => {
  const base = { id: "a1", title: "2da Sesión con Ana", startTime: d("2026-12-31T01:00:00Z"), status: "CONFIRMED", guestName: "Ana", appointmentType: null, contact: null };
  const { dateTime } = aiDates(TZ);
  assert.match(appointmentLine(base, dateTime), /\| 2da Sesión con Ana \| Ana \| CONFIRMED$/);
  assert.match(appointmentLine({ ...base, title: null, guestName: "" }, dateTime), /\| Cita \| sin contacto \|/);
  assert.match(appointmentLine({ ...base, title: null, appointmentType: { name: "Llamada" }, contact: { firstName: "Luz", lastName: null } }, dateTime), /\| Llamada \| Luz \|/);
});

test("una zona inválida cae en Cancún", () => {
  assert.equal(aiDates("Marte/Base").timeZone, TZ);
});

test("los datos de la pantalla abierta no llegan en UTC; el resto queda igual", () => {
  const out = JSON.parse(localizedJson({ value: 3000, stage: "Ganado", wonAt: "2026-12-31T01:00:00.000Z", due: "2026-12-24T00:00:00.000Z", raro: "2026-99-99T01:00:00Z" }, aiDates(TZ)));
  assert.match(out.wonAt, /30 de dic.*08:00\s*p/);
  assert.match(out.due, /24 de dic/);
  assert.deepEqual([out.value, out.stage, out.raro], [3000, "Ganado", "2026-99-99T01:00:00Z"]);
});

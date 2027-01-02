import assert from "node:assert/strict";
import test from "node:test";
import { appointmentTabCounts, filterAppointments, groupAppointmentsByDay, needsResult, searchAppointments, statusActionsFor, statusAfterReschedule, todaySummary } from "./appointment-groups.ts";
import { utcToZonedParts, zonedDateTimeToUtc } from "./manual-appointment.ts";

const at = (iso: string, status = "CONFIRMED", minutes = 30) => ({
  id: iso + status,
  status,
  startTime: iso,
  endTime: new Date(new Date(iso).getTime() + minutes * 60000).toISOString(),
});
// «Ahora»: 15 nov 2026, 12:00 en Cancún (UTC-5) = 17:00 UTC
const NOW = new Date("2026-11-15T17:00:00Z");
const TZ = "America/Cancun";

test("utcToZonedParts is the inverse of zonedDateTimeToUtc", () => {
  const utc = zonedDateTimeToUtc("2026-11-20", "10:30", TZ);
  assert.deepEqual(utcToZonedParts(utc as Date, TZ), { date: "2026-11-20", time: "10:30" });
  assert.deepEqual(utcToZonedParts(new Date("2026-11-15T04:30:00Z"), TZ), { date: "2026-11-14", time: "23:30" }, "the local day, not the UTC day");
  assert.deepEqual(utcToZonedParts(new Date("2026-01-01T00:00:00Z"), "UTC"), { date: "2026-01-01", time: "00:00" });
  assert.deepEqual(utcToZonedParts(new Date("2026-03-01T12:00:00Z"), "No/Zone"), { date: "2026-03-01", time: "12:00" }, "unknown zone falls back to UTC");
});

const rows = [
  at("2026-11-14T15:00:00Z"), // ayer, ya pasó, sin completar
  at("2026-11-15T18:00:00Z"), // hoy, falta
  at("2026-11-15T14:00:00Z"), // hoy, ya pasó
  at("2026-11-16T15:00:00Z"), // mañana
  at("2026-11-20T15:00:00Z"), // más adelante
  at("2026-11-10T15:00:00Z", "COMPLETED"),
  at("2026-11-18T15:00:00Z", "CANCELLED"),
];

test("filterAppointments separates upcoming, past and cancelled", () => {
  assert.equal(filterAppointments(rows, "upcoming", NOW).length, 3, "confirmed and not over yet");
  assert.equal(filterAppointments(rows, "past", NOW).length, 3, "over, or completed; never cancelled");
  assert.equal(filterAppointments(rows, "cancelled", NOW).length, 1);
  assert.equal(filterAppointments(rows, "all", NOW).length, 7);
  assert.deepEqual(appointmentTabCounts(rows, NOW), { upcoming: 3, past: 3, cancelled: 1, all: 7 });
});

test("upcoming is ordered soonest first and past most recent first", () => {
  const upcoming = filterAppointments(rows, "upcoming", NOW).map((r: { startTime: string }) => r.startTime);
  assert.deepEqual(upcoming, ["2026-11-15T18:00:00Z", "2026-11-16T15:00:00Z", "2026-11-20T15:00:00Z"]);
  const past = filterAppointments(rows, "past", NOW).map((r: { startTime: string }) => r.startTime);
  assert.deepEqual(past, ["2026-11-15T14:00:00Z", "2026-11-14T15:00:00Z", "2026-11-10T15:00:00Z"]);
});

test("groupAppointmentsByDay labels Hoy, Mañana and Ayer in the organisation's time zone", () => {
  const groups = groupAppointmentsByDay(filterAppointments(rows, "upcoming", NOW), TZ, NOW, "asc");
  assert.deepEqual(groups.map((g: { label: string }) => g.label), ["Hoy", "Mañana", "vie, 20 nov"]);
  assert.equal(groups[0].items.length, 1);
  const past = groupAppointmentsByDay(filterAppointments(rows, "past", NOW), TZ, NOW, "desc");
  assert.deepEqual(past.map((g: { label: string }) => g.label), ["Hoy", "Ayer", "mar, 10 nov"]);
});

test("a late-evening appointment belongs to its local day, not to the UTC day", () => {
  // 23:30 en Cancún del 15 de nov = 04:30 UTC del 16
  const groups = groupAppointmentsByDay([at("2026-11-16T04:30:00Z")], TZ, NOW, "asc");
  assert.equal(groups[0].label, "Hoy");
});

test("needsResult marks confirmed appointments that already ended", () => {
  assert.equal(needsResult(at("2026-11-14T15:00:00Z"), NOW), true);
  assert.equal(needsResult(at("2026-11-16T15:00:00Z"), NOW), false, "future");
  assert.equal(needsResult(at("2026-11-14T15:00:00Z", "COMPLETED"), NOW), false);
  assert.equal(needsResult(at("2026-11-14T15:00:00Z", "NO_SHOW"), NOW), false);
});

test("«No asistió» goes to Anteriores, even if the date is still ahead", () => {
  const list = [at("2026-11-14T15:00:00Z", "NO_SHOW"), at("2026-11-20T15:00:00Z", "NO_SHOW")];
  assert.equal(filterAppointments(list, "past", NOW).length, 2);
  assert.equal(filterAppointments(list, "upcoming", NOW).length, 0);
});

test("moving an appointment with a result to a future time confirms it again, so it shows in Próximas", () => {
  const when = (iso: string) => ({ startTime: new Date(iso), endTime: new Date(new Date(iso).getTime() + 3600000) });
  const old = "2026-11-14T15:00:00Z";
  const next = "2026-11-20T15:00:00Z";
  const run = (status: string, from: string, to: string) => statusAfterReschedule({ status, startTime: new Date(from) }, when(to), NOW);
  assert.equal(run("NO_SHOW", old, next), "CONFIRMED");
  assert.equal(run("COMPLETED", old, next), "CONFIRMED");
  assert.equal(filterAppointments([at(next, run("NO_SHOW", old, next) as string)], "upcoming", NOW).length, 1);
  assert.equal(run("NO_SHOW", old, "2026-11-13T15:00:00Z"), null, "correcting a past date keeps the result");
  assert.equal(run("NO_SHOW", next, next), null, "editing other fields keeps the result");
  assert.equal(run("CANCELLED", old, next), null, "a cancelled one is reactivated by hand");
  assert.equal(run("CONFIRMED", old, next), null);
});

test("todaySummary counts what is left today and names the next appointment", () => {
  const list = [
    { ...at("2026-11-15T14:00:00Z"), guestName: "Pasada" }, // hoy 09:00, ya terminó
    { ...at("2026-11-15T18:00:00Z"), guestName: "Ana" }, // hoy 13:00
    { ...at("2026-11-15T21:00:00Z"), guestName: "Luis" }, // hoy 16:00
    { ...at("2026-11-16T15:00:00Z"), guestName: "Mañana" },
  ];
  assert.deepEqual(todaySummary(list, TZ, NOW), { today: 2, next: { startTime: "2026-11-15T18:00:00Z", who: "Ana", day: "Hoy" } });
  assert.deepEqual(todaySummary([], TZ, NOW), { today: 0, next: null });
});

test("searchAppointments ignores accents and case and looks at person, title, type and email", () => {
  const list = [
    { id: "1", guestName: "José Pérez", guestEmail: "jose@x.com", title: null, appointmentType: { name: "Llamada" } },
    { id: "2", guestName: "Ana", guestEmail: "ana@x.com", title: "Revisión de marca", appointmentType: null },
  ];
  assert.deepEqual(searchAppointments(list, "jose").map((r) => r.id), ["1"]);
  assert.deepEqual(searchAppointments(list, "REVISION").map((r) => r.id), ["2"]);
  assert.deepEqual(searchAppointments(list, "llamada").map((r) => r.id), ["1"]);
  assert.deepEqual(searchAppointments(list, "ana@").map((r) => r.id), ["2"]);
  assert.equal(searchAppointments(list, "  ").length, 2, "an empty search shows everything");
});

test("statusActionsFor offers the right status actions for each moment of an appointment", () => {
  const keys = (row: { status: string; endTime: string }) => statusActionsFor(row, NOW).map((a) => a.label);
  assert.deepEqual(keys(at("2026-11-14T15:00:00Z")), ["Se hizo", "No asistió", "Cancelar cita"], "ended without a result");
  assert.deepEqual(keys(at("2026-11-16T15:00:00Z")), ["Marcar como completada", "Cancelar cita"], "still ahead");
  assert.deepEqual(keys(at("2026-11-14T15:00:00Z", "CANCELLED")), ["Reactivar cita"]);
  assert.deepEqual(keys(at("2026-11-14T15:00:00Z", "COMPLETED")), ["Reabrir cita"]);
  assert.deepEqual(keys(at("2026-11-14T15:00:00Z", "NO_SHOW")), ["Reabrir cita"]);
  assert.equal(statusActionsFor(at("2026-11-16T15:00:00Z"), NOW).at(-1)?.tone, "danger", "cancel goes last, in red");
});

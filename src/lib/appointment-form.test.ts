import assert from "node:assert/strict";
import test from "node:test";
import { appointmentErrors, findClashes, formRange, nextSlot } from "./appointment-form.ts";

const TZ = "America/Cancun"; // UTC−5
const form = { typeId: "", title: "Comida", date: "2026-12-28", time: "10:00", duration: "", name: "", email: "", phone: "", notes: "" };

test("propone la siguiente media hora y, fuera de horario, las 10:00", () => {
  assert.deepEqual(nextSlot(new Date("2026-12-28T18:05:00Z"), TZ), { date: "2026-12-28", time: "13:30" });
  assert.deepEqual(nextSlot(new Date("2026-12-28T18:30:00Z"), TZ), { date: "2026-12-28", time: "14:00" });
  assert.deepEqual(nextSlot(new Date("2026-12-28T09:00:00Z"), TZ), { date: "2026-12-28", time: "10:00" });
  assert.deepEqual(nextSlot(new Date("2026-12-29T00:45:00Z"), TZ), { date: "2026-12-29", time: "10:00" });
});

test("cada error va a su campo", () => {
  assert.deepEqual(appointmentErrors(form), {});
  assert.deepEqual(Object.keys(appointmentErrors({ ...form, title: " ", date: "", time: "", duration: "2", email: "ana@" })), ["title", "date", "time", "duration", "email"]);
  assert.deepEqual(Object.keys(appointmentErrors({ ...form, typeId: "t", title: "" })), ["name"]);
  assert.deepEqual(appointmentErrors({ ...form, typeId: "t", title: "", name: "Ana" }), {});
});

test("un empalme cuenta si se pisan, no si se tocan, y nunca con ella misma ni con canceladas", () => {
  const range = formRange(form, undefined, TZ)!;
  assert.equal(range.start.toISOString(), "2026-12-28T15:00:00.000Z");
  assert.equal(range.end.toISOString(), "2026-12-28T16:00:00.000Z");
  assert.equal(formRange({ ...form, date: "" }, 30, TZ), null);
  const row = (id: string, startTime: string, endTime: string, status = "CONFIRMED") => ({ id, status, startTime, endTime });
  const rows = [
    row("pisa", "2026-12-28T15:30:00Z", "2026-12-28T16:30:00Z"),
    row("toca", "2026-12-28T16:00:00Z", "2026-12-28T17:00:00Z"),
    row("cancelada", "2026-12-28T15:00:00Z", "2026-12-28T16:00:00Z", "CANCELLED"),
    row("misma", "2026-12-28T15:00:00Z", "2026-12-28T16:00:00Z"),
  ];
  assert.deepEqual(findClashes(rows, range, "misma").map((r) => r.id), ["pisa"]);
});

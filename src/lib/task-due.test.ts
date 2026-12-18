import assert from "node:assert/strict";
import test from "node:test";
import { isDateOnly, taskDayKey, taskDueChip } from "./task-due.ts";

const CANCUN = "America/Cancun"; // UTC-5
const MADRID = "Europe/Madrid"; // UTC+1 en diciembre

test("una fecha guardada a medianoche UTC exacta es de solo fecha", () => {
  assert.equal(isDateOnly(new Date("2026-12-18")), true);
  assert.equal(isDateOnly(new Date("2026-12-18T00:00:00.001Z")), false);
  assert.equal(isDateOnly(new Date("2026-12-18T15:00:00Z")), false);
});

test("taskDayKey: solo fecha es su día de calendario en cualquier zona", () => {
  assert.equal(taskDayKey(new Date("2026-12-18"), CANCUN), "2026-12-18");
  assert.equal(taskDayKey(new Date("2026-12-18"), MADRID), "2026-12-18");
});

test("taskDayKey: una tarea con hora usa el día en la zona", () => {
  // 03:00 UTC del 18 = 22:00 del 17 en Cancún
  assert.equal(taskDayKey(new Date("2026-12-18T03:00:00Z"), CANCUN), "2026-12-17");
});

test("chip: tarea de solo fecha de hoy no está vencida y muestra su día", () => {
  const now = new Date("2026-12-18T20:00:00Z"); // 15:00 del 18 en Cancún
  const chip = taskDueChip(new Date("2026-12-18"), now, CANCUN);
  assert.equal(chip.overdue, false);
  assert.match(chip.label, /^18\D/);
});

test("chip: la tarde anterior en Cancún una tarea de mañana no está vencida y muestra mañana", () => {
  const now = new Date("2026-12-18T01:00:00Z"); // 20:00 del 17 en Cancún
  const chip = taskDueChip(new Date("2026-12-18"), now, CANCUN);
  assert.equal(chip.overdue, false);
  assert.match(chip.label, /^18\D/);
});

test("chip: tarea de solo fecha de ayer está vencida", () => {
  const now = new Date("2026-12-18T20:00:00Z");
  assert.equal(taskDueChip(new Date("2026-12-17"), now, CANCUN).overdue, true);
});

test("chip: tarea con hora vence en su instante y muestra el día en la zona", () => {
  const due = new Date("2026-12-18T03:00:00Z"); // 22:00 del 17 en Cancún
  assert.equal(taskDueChip(due, new Date("2026-12-18T02:59:00Z"), CANCUN).overdue, false);
  const late = taskDueChip(due, new Date("2026-12-18T03:01:00Z"), CANCUN);
  assert.equal(late.overdue, true);
  assert.match(late.label, /^17\D/);
});

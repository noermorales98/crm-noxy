import assert from "node:assert/strict";
import test from "node:test";
import { dueDay, dueForDay, dueText, groupTasksByDue, isOverdue, searchTasks, sortCompleted, tomorrowOf } from "./task-list.ts";

const TZ = "America/Cancun";
const now = new Date("2026-12-25T18:00:00Z"); // 13:00 en Cancún
const task = (id: string, dueDate: string | null) => ({ id, title: id, dueDate });

test("la tarea de hoy con solo fecha no está vencida, aunque su medianoche UTC ya pasó", () => {
  assert.equal(isOverdue("2026-12-25T00:00:00.000Z", now, TZ), false);
  assert.equal(isOverdue("2026-12-24T00:00:00.000Z", now, TZ), true);
});

test("los grupos separan vencidas, hoy, 7 días, después y sin fecha, y omiten los vacíos", () => {
  const groups = groupTasksByDue(
    [task("nada", null), task("lejos", "2027-02-01T00:00:00.000Z"), task("semana", "2027-01-01T00:00:00.000Z"), task("hoy", "2026-12-25T00:00:00.000Z"), task("ayer", "2026-12-24T00:00:00.000Z"), task("esta-mañana", "2026-12-25T15:00:00.000Z"), task("esta-tarde", "2026-12-25T21:00:00.000Z")],
    now,
    TZ,
  );
  assert.deepEqual(groups.map((g) => [g.key, g.items.map((t) => t.id)]), [
    ["overdue", ["ayer", "esta-mañana"]],
    ["today", ["hoy", "esta-tarde"]],
    ["week", ["semana"]],
    ["later", ["lejos"]],
    ["none", ["nada"]],
  ]);
  assert.deepEqual(groupTasksByDue([], now, TZ), []);
});

test("el texto de la fecha dice Hoy o Mañana y añade la hora solo si la tarea la tiene", () => {
  assert.equal(dueText("2026-12-25T00:00:00.000Z", now, TZ), "Hoy");
  assert.equal(dueText("2026-12-26T00:00:00.000Z", now, TZ), "Mañana");
  assert.match(dueText("2026-12-25T21:00:00.000Z", now, TZ), /^Hoy, 0?4:00/);
});

test("mover de día conserva la hora si la había y si no guarda solo la fecha", () => {
  assert.equal(dueForDay(null, "2026-12-26"), "2026-12-26");
  assert.equal(dueForDay("2026-12-25T00:00:00.000Z", "2026-12-26"), "2026-12-26");
  assert.equal(dueForDay("2026-12-25T00:00:00.000Z", ""), null);
  const original = new Date(2026, 11, 25, 9, 30);
  assert.equal(dueForDay(original.toISOString(), "2027-01-31"), new Date(2027, 0, 31, 9, 30).toISOString());
  assert.equal(dueDay("2026-12-25T00:00:00.000Z", TZ), "2026-12-25");
  assert.equal(dueDay(null, TZ), "");
  assert.equal(tomorrowOf(now, TZ), "2026-12-26");
});

test("se busca en título, notas, proyecto y contacto, sin tildes", () => {
  const rows = [
    { title: "Llamar", contact: { firstName: "Inés", lastName: "Peña" } },
    { title: "Diseño", project: { name: "Web Sol" } },
  ];
  assert.deepEqual(searchTasks(rows, "ines pena").map((t) => t.title), ["Llamar"]);
  assert.deepEqual(searchTasks(rows, "sol").map((t) => t.title), ["Diseño"]);
  assert.equal(searchTasks(rows, " ").length, 2);
});

test("las completadas van de la más reciente a la más antigua", () => {
  assert.deepEqual(sortCompleted([{ updatedAt: "2026-01-01" }, { updatedAt: "2026-03-01" }]).map((t) => t.updatedAt), ["2026-03-01", "2026-01-01"]);
});

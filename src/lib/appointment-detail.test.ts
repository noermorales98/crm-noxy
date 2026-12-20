import { test } from "node:test";
import assert from "node:assert/strict";
import { formatDueDate, groupByKind, linkHost, localToday, meetingLink, resultHref } from "./appointment-detail.ts";

test("formatDueDate: fecha corta en español y marca de vencida", () => {
  assert.deepEqual(formatDueDate("2026-12-31", "2026-12-20"), { label: "31 dic", overdue: false });
  assert.deepEqual(formatDueDate("2026-12-19", "2026-12-20"), { label: "19 dic", overdue: true });
  assert.deepEqual(formatDueDate("2027-01-05", "2026-12-20"), { label: "5 ene 2027", overdue: false });
  assert.deepEqual(formatDueDate("2026-12-20", "2026-12-20"), { label: "20 dic", overdue: false }, "hoy no está vencida");
  assert.equal(formatDueDate("31/12/2026", "2026-12-20"), null);
  assert.equal(formatDueDate("2026-13-01", "2026-12-20"), null);
  assert.equal(formatDueDate("2026-02-31", "2026-12-20"), null, "día imposible");
});

test("localToday: YYYY-MM-DD local", () => {
  assert.equal(localToday(new Date(2026, 0, 5, 23, 59)), "2026-01-05");
});

test("meetingLink: solo http(s) sin espacios", () => {
  assert.equal(meetingLink("https://meet.google.com/abc-defg-hij"), "https://meet.google.com/abc-defg-hij");
  assert.equal(meetingLink("  https://zoom.us/j/1  "), "https://zoom.us/j/1");
  assert.equal(meetingLink("Oficina, Tijuana"), null);
  assert.equal(meetingLink("javascript:alert(1)"), null);
  assert.equal(meetingLink(null), null);
});

test("resultHref: lleva a la tarea, la cita o el contacto creado", () => {
  assert.equal(resultHref("Task", "t1"), "/tasks?task=t1");
  assert.equal(resultHref("Appointment", "a1"), "/appointments/a1");
  assert.equal(resultHref("Contact", "c1"), "/contacts/c1");
  assert.equal(resultHref(null, "x"), null);
  assert.equal(resultHref("Task", null), null);
});

test("groupByKind: tareas primero, orden estable dentro del grupo", () => {
  const items = [
    { id: "1", type: "SUGGESTION" as const },
    { id: "2", type: "TASK" as const },
    { id: "3", type: "TASK" as const },
    { id: "4", type: "CONTACT" as const },
  ];
  assert.deepEqual(groupByKind(items).map((g) => [g.type, g.items.map((i) => i.id)]), [["TASK", ["2", "3"]], ["CONTACT", ["4"]], ["SUGGESTION", ["1"]]]);
});

test("linkHost: muestra el dominio del enlace", () => {
  assert.equal(linkHost("https://meet.google.com/abc-defg-hij"), "meet.google.com");
  assert.equal(linkHost("https://www.zoom.us/j/1"), "zoom.us");
});

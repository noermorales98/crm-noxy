import assert from "node:assert/strict";
import test from "node:test";
import { todayCalendarEvents, withoutKnownEvents } from "./calendar-agenda.ts";

const ev = (id: string) => ({ id, summary: id });

test("quita los eventos cuyo id ya es una pieza de contenido", () => {
  const out = withoutKnownEvents([ev("a"), ev("b"), ev("c")], ["b"]);
  assert.deepEqual(out.map((e) => e.id), ["a", "c"]);
});

test("conserva el orden y no muta la lista original", () => {
  const input = [ev("a"), ev("b"), ev("c")];
  const out = withoutKnownEvents(input, ["a", "c"]);
  assert.deepEqual(out.map((e) => e.id), ["b"]);
  assert.equal(input.length, 3);
});

test("ignora ids nulos o vacíos y acepta cualquier iterable", () => {
  const out = withoutKnownEvents([ev("a"), ev("b")], new Set<string | null | undefined>([null, undefined, "", "a"]));
  assert.deepEqual(out.map((e) => e.id), ["b"]);
});

test("sin ids conocidos devuelve todo", () => {
  assert.equal(withoutKnownEvents([ev("a"), ev("b")], []).length, 2);
});

const D = (iso: string) => new Date(iso);
const bounds = { startOfDay: D("2026-12-18T05:00:00Z"), startOfNextDay: D("2026-12-19T05:00:00Z") };
const NOW = D("2026-12-18T14:00:00Z");
const g = (id: string, start: string, end: string) => ({ id, summary: `Evento ${id}`, start: D(start), end: D(end) });

test("todayCalendarEvents: deja solo los de hoy que no han terminado", () => {
  const out = todayCalendarEvents(
    [
      g("ayer", "2026-12-17T20:00:00Z", "2026-12-17T21:00:00Z"),
      g("acabado", "2026-12-18T10:00:00Z", "2026-12-18T11:00:00Z"),
      g("en-curso", "2026-12-18T13:30:00Z", "2026-12-18T15:00:00Z"),
      g("noche", "2026-12-19T01:00:00Z", "2026-12-19T02:00:00Z"),
      g("manana", "2026-12-19T15:00:00Z", "2026-12-19T16:00:00Z"),
    ],
    [],
    bounds,
    NOW,
  );
  assert.deepEqual(out.map((e) => e.id), ["en-curso", "noche"]);
});

test("todayCalendarEvents: quita ids conocidos (contenido, citas del CRM) y da título y enlace", () => {
  const out = todayCalendarEvents(
    [g("pieza", "2026-12-18T20:00:00Z", "2026-12-18T21:00:00Z"), g("sesion", "2026-12-18T22:00:00Z", "2026-12-18T23:00:00Z")],
    ["pieza", null],
    bounds,
    NOW,
  );
  assert.equal(out.length, 1);
  assert.deepEqual(out[0], { id: "sesion", title: "Evento sesion", startTime: D("2026-12-18T22:00:00Z"), endTime: D("2026-12-18T23:00:00Z"), href: "/appointments" });
});

test("todayCalendarEvents: un evento que empezó ayer y sigue en curso no es de hoy (igual que las citas del CRM)", () => {
  const out = todayCalendarEvents([g("noche-larga", "2026-12-18T04:00:00Z", "2026-12-18T16:00:00Z")], [], bounds, NOW);
  assert.deepEqual(out, []);
});

test("todayCalendarEvents: los eventos de todo el día quedan fuera (llegan como fecha sin hora y sin zona fiable)", () => {
  const out = todayCalendarEvents(
    [
      { ...g("todo-el-dia", "2026-12-18T05:00:00Z", "2026-12-19T05:00:00Z"), allDay: true },
      { ...g("de-manana", "2026-12-19T00:00:00Z", "2026-12-20T00:00:00Z"), allDay: true },
      g("con-hora", "2026-12-18T20:00:00Z", "2026-12-18T21:00:00Z"),
    ],
    [],
    bounds,
    NOW,
  );
  assert.deepEqual(out.map((e) => e.id), ["con-hora"]);
});

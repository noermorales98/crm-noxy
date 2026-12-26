import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const calendar = readFileSync(new URL("./ContentCalendar.tsx", import.meta.url), "utf8");
const publicView = readFileSync(new URL("./PublicCalendarView.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../../../app/globals.css", import.meta.url), "utf8");

test("el calendario se oscurece solo dentro del CRM; el público conserva sus colores", () => {
  const used = new Set([...calendar.matchAll(/var\((--ncc-(?!weeks|rows)[a-z-]+)/g)].map((m) => m[1]));
  assert.ok(used.size >= 5);
  for (const name of used) {
    // Con reserva: sin la variable (vista pública) sale el color de siempre.
    assert.doesNotMatch(calendar, new RegExp(`var\\(${name}\\)`), `${name} sin color de reserva`);
    const lines = css.split("\n").flatMap((line, i, all) => (line.includes(`${name}:`) ? [all.slice(0, i).findLast((l) => l.endsWith("{"))] : []));
    assert.ok(lines.length > 0, `${name} sin valor oscuro`);
    for (const rule of lines) assert.match(rule ?? "", /^html\[data-crm-scheme="dark"\]/, `${name} fuera del modo oscuro del CRM`);
  }
  assert.doesNotMatch(publicView, /data-crm-scheme|crmScheme/);
});

test("ni la rejilla ni los campos llevan blanco fijo de fondo", () => {
  assert.doesNotMatch(calendar, /background:\s*"?#fff/i);
});

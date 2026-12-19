import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

// Contrato de P2-2 sobre el código fuente: ambos módulos importan prisma/googleapis, que el runner de node no resuelve.
function read(path: string): string {
  const url = new URL(path, import.meta.url);
  assert.ok(existsSync(url), `falta ${path}`);
  return readFileSync(url, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}
const shared = read("./google-events-cache.ts");
const data = read("./dashboardData.ts");
const today = read("./today-data.ts");

test("P2-2 hay una caché de eventos de Google con límite de espera de 2,5 s", () => {
  assert.match(shared, /createTimedCache</);
  assert.match(shared, /GOOGLE_EVENTS_TIMEOUT_MS = 2500/);
});

test("P2-2 «Agenda de Google» y los eventos de «Hoy» pasan por la caché, no llaman a Google directamente", () => {
  for (const [name, src] of [["dashboardData", data], ["today-data", today]] as const) {
    assert.match(src, /googleEventsCache\.get\(/, `${name} usa la caché`);
    assert.match(src, /GOOGLE_EVENTS_TIMEOUT_MS/, `${name} usa el límite compartido`);
    assert.doesNotMatch(src, /withTimeout\(\s*listGoogleCalendarEvents/, `${name} ya no espera a Google sin caché`);
  }
});

test("P2-2 la agenda descarta lo ya terminado (la caché puede traer una ventana más antigua)", () => {
  const start = data.indexOf("googleCalendar: async");
  const body = data.slice(start, data.indexOf("\n  },\n", start));
  assert.match(body, /\.end\.getTime\(\) > now\.getTime\(\)|\.end > now/);
});

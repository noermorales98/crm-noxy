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
    assert.match(src, /googleEventsCache\s*\.get\(/, `${name} usa la caché`);
    assert.match(src, /GOOGLE_EVENTS_TIMEOUT_MS/, `${name} usa el límite compartido`);
    assert.doesNotMatch(src, /withTimeout\(\s*listGoogleCalendarEvents/, `${name} ya no espera a Google sin caché`);
  }
});

test("P2-2 la agenda pide a Google desde «ahora» (sin redondear) y descarta solo lo ya terminado que no es de día completo", () => {
  const start = data.indexOf("googleCalendar: async");
  const body = data.slice(start, data.indexOf("\n  },\n", start));
  assert.doesNotMatch(body, /HOUR_MS/, "la ventana no se redondea");
  assert.match(body, /e\.allDay \|\| e\.end\.getTime\(\) > now\.getTime\(\)/, "los de día completo los decide Google, no el huso del servidor");
  assert.match(body, /\.catch\(\(\) => null\)/, "un fallo de Google no tumba Inicio: sale como «no disponible»");
});

test("P2-2 un fallo de Google no se guarda en caché como «sin eventos»", () => {
  const cal = read("./google-calendar.ts");
  assert.match(cal, /strict\?: boolean/);
  assert.match(cal, /if \(options\?\.strict\) throw err/);
  assert.match(data, /listGoogleCalendarEvents\([\s\S]*?\{ strict: true \}\)/);
  assert.match(today, /listGoogleCalendarEvents\([\s\S]*?\{ strict: true \}\)/);
  assert.match(shared, /maxStaleMs/);
});

test("P2-2 crear, editar o borrar un evento en Google invalida la caché de esa organización", () => {
  const cal = read("./google-calendar.ts");
  const sync = cal.slice(cal.indexOf("export async function syncAppointmentToCalendar"), cal.indexOf("export async function deleteGoogleCalendarEvent"));
  assert.match(sync, /googleEventsCache\.invalidate\(organizationId\)/);
  const del = cal.slice(cal.indexOf("export async function deleteGoogleCalendarEvent"));
  assert.match(del, /googleEventsCache\.invalidate\(organizationId\)/);
  const content = cal.slice(cal.indexOf("export async function syncContentItemToCalendar"), cal.indexOf("export async function listGoogleCalendarEvents"));
  assert.ok((content.match(/googleEventsCache\.invalidate\(organizationId\)/g) ?? []).length >= 2, "tanto el insert como el update de una pieza invalidan");
  assert.match(content.slice(content.indexOf("events.update")), /googleEventsCache\.invalidate\(organizationId\);\s*return res\.data\.id \?\? item\.googleEventId/);
});

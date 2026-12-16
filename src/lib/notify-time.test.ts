import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error: node --test carga el .ts directo
import { formatNotifyDateTime, formatNotifyShort, notifyTimeZone } from "./notify-time.ts";

// 16:30 UTC = 11:30 en Cancún (UTC-5 todo el año) = 10:30 en Ciudad de México (UTC-6).
const at = new Date("2026-12-16T16:30:00.000Z");

test("usa la zona de la organización, no la del servidor", () => {
  assert.match(formatNotifyDateTime(at, "America/Cancun"), /11:30/);
  assert.match(formatNotifyDateTime(at, "America/Mexico_City"), /10:30/);
});

test("sin zona, o con una inválida, cae en Cancún", () => {
  assert.equal(notifyTimeZone(null), "America/Cancun");
  assert.equal(notifyTimeZone("Marte/Base"), "America/Cancun");
  assert.match(formatNotifyDateTime(at, undefined), /11:30/);
  assert.match(formatNotifyShort(at, "Nada/Valido"), /11:30/);
});

test("acepta la cadena ISO que guarda el formulario", () => {
  assert.match(formatNotifyDateTime("2026-12-16T16:30:00.000Z", "America/Cancun", "long"), /16 de diciembre de 2026.*11:30/);
});

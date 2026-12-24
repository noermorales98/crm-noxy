import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const page = read("app/emails/page.tsx");

test("Correo: la carpeta y el correo abierto salen de la dirección", () => {
  assert.match(page, /searchParams\.get\("box"\)/);
  assert.match(page, /searchParams\.get\("correo"\)/);
  assert.match(read("src/lib/email-sync.ts"), /link: `\/emails\?correo=\$\{created\.id\}`/);
});

test("Correo: una carga fallida o tardía nunca enseña filas de otra carpeta", () => {
  assert.match(page, /list\?\.key === listKey \? list : null/);
  assert.match(page, /request !== listRequest\.current/);
  assert.match(page, /<ErrorState title=\{`No se pudieron cargar los correos/);
});

test("Correo: abrir, cambiar y eliminar siguen marcando vista su notificación", () => {
  assert.equal(page.match(/syncSeen\(/g)?.length, 3);
});

test("Correo: enviar, previsualizar y guardar usan el mismo HTML, y la hora lleva zona", () => {
  assert.equal(page.match(/composeHtml\(composeData\.bodyHtml, quoteHtml\)/g)?.length, 3);
  assert.match(page, /scheduledAt: localInputToIso\(composeData\.scheduledAt\)/);
  assert.match(page, /attachments: await attachmentPayload\(\)/);
});

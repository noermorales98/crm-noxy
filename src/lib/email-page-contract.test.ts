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
  assert.equal(page.match(/composeHtml\(composeData\.bodyHtml, quoteHtml\)/g)?.length, 2);
  assert.match(page, /bodyHtml: composeHtml\(fields\.bodyHtml, quoteHtml\)/);
  assert.match(page, /scheduledAt: localInputToIso\(composeData\.scheduledAt\)/);
  assert.match(page, /attachments: await attachmentPayload\(files\)/);
});

test("Correo: enviar detiene antes el guardado automático y borra ese borrador", () => {
  assert.match(page, /const draftId = await saver\.pause\(\);[\s\S]*?"\/api\/emails\/send"[\s\S]*?draftId: draftId \|\| undefined/);
  assert.match(page, /if \(!sent\) saver\.resume\(\)/);
});

test("Correo: el contexto de la persona pide permiso de Ventas y la IA pide el de Correo para leer el original", () => {
  assert.match(read("app/api/emails/[id]/context/route.ts"), /hasPermission\(session\.role, session\.permissions, "crm"\)/);
  assert.match(read("app/api/ai/draft-email/route.ts"), /if \(replyToId\) \{\s*if \(!hasPermission\(session\.role, session\.permissions, "mail"\)\)/);
});

test("Marco: la barra lateral y los controles compactos cambian en el mismo punto", () => {
  const css = read("src/styles/crm-framed.css");
  assert.match(css, /@media \(max-width:1023\.98px\) \{\s*\.noxy-product-frame > \.hidden \{ display: none; \}/);
  assert.doesNotMatch(css, /1100px/);
});

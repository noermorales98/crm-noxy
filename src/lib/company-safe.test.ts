import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { OMIT_MAIL_SECRETS } from "./company-safe.ts";

const root = new URL("../../", import.meta.url).pathname;
const read = (path: string) => readFileSync(root + path, "utf8");
const filesIn = (dir: string, ending: RegExp) =>
  (readdirSync(root + dir, { recursive: true }) as string[]).filter((path) => ending.test(path)).map((path) => `${dir}/${path}`);

/** Argumentos completos de cada `prisma.company.<lectura o escritura que devuelve la fila>(…)`. */
function companyCalls(source: string): string[] {
  return [...source.matchAll(/\.company\.(?:find\w+|create|update|upsert)\(/g)].map((match) => {
    let depth = 1;
    let end = match.index + match[0].length;
    while (depth > 0 && end < source.length) {
      if (source[end] === "(") depth++;
      if (source[end] === ")") depth--;
      end++;
    }
    return source.slice(match.index, end);
  });
}
/** Trae la fila entera, contraseñas incluidas: ni elige columnas ni quita las secretas. */
const readsSecrets = (call: string) => !/^\s*(?:select: \{|omit: OMIT_MAIL_SECRETS)/m.test(call);

test("la comprobación distingue una consulta que filtra de una que no", () => {
  const [bad] = companyCalls("await prisma.company.findMany({\n  where: { id },\n});");
  const [good] = companyCalls("await prisma.company.findMany({\n  where: { id },\n  omit: OMIT_MAIL_SECRETS,\n});");
  assert.equal(readsSecrets(bad), true);
  assert.equal(readsSecrets(good), false);
});

test("/api/companies no lee las contraseñas de correo para responder", () => {
  assert.deepEqual(OMIT_MAIL_SECRETS, { smtpPass: true, imapPass: true });
  const routes = filesIn("app/api/companies", /route\.ts$/);
  assert.ok(routes.length >= 6);
  for (const route of routes) {
    const source = read(route);
    for (const call of companyCalls(source)) {
      // En `mail-account` la escritura no devuelve la fila a nadie.
      if (route.includes("mail-account") && call.includes("smtpPass: null")) continue;
      assert.equal(readsSecrets(call), false, `${route}: ${call}`);
      // La única que necesita la contraseña es la prueba de envío, y no la responde.
      if (!route.includes("smtp/test")) assert.doesNotMatch(call, /select: \{[^}]*(?:smtpPass|imapPass): true/, route);
    }
  }
  assert.doesNotMatch(read("app/api/companies/[id]/smtp/test/route.ts"), /json\([^)]*smtpPass/);
});

test("incluir la empresa entera solo se permite donde se usa para enviar", () => {
  const allowed = [
    "app/api/public/forms/[id]/submit/route.ts",
    "app/api/public/quotes/[token]/accept/route.ts",
    "app/api/public/quotes/[token]/receipt/route.ts",
    "app/api/public/quotes/[token]/reject/route.ts",
    "app/api/quotes/[id]/pago/route.ts",
    "app/api/quotes/[id]/send/route.ts",
    "app/api/webhooks/stripe/route.ts",
  ];
  const whole = filesIn("app", /\.tsx?$/).filter((path) => /\b(?:company|(?:defaultS|s)enderCompany|emailAccountCompany): true\b/.test(read(path)));
  assert.deepEqual(whole.sort(), allowed);
});

test("guardar con la contraseña en blanco conserva la anterior", () => {
  assert.match(read("app/api/companies/[id]/smtp/route.ts"), /if \(change === "replace"\) \{\s*dataToUpdate\.smtpPass = sealMailSecret/);
  assert.match(read("app/api/companies/[id]/imap/route.ts"), /if \(change === "replace"\) \{\s*dataToUpdate\.imapPass = sealMailSecret/);
});

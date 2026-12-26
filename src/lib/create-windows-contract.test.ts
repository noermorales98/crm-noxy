import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { ALL_PERMISSIONS } from "./permissions.ts";
import { parseOrder } from "./spotlight.ts";

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("deal, correo y proyecto se abren como ventana, sin cambiar de pantalla", () => {
  const host = read("src/components/spotlight/CreateHost.tsx");
  for (const kind of ["correo", "deal", "proyecto"]) assert.match(host, new RegExp(`kind === "${kind}"\\) return <`), kind);
  const search = read("src/components/SpotlightSearch.tsx");
  assert.match(search, /if \(command === "pieza" \|\| pathname === host\) requestCreate/);
  assert.match(search, /else onCreate\(\{ kind: command, prefill \}\)/);
});

test("«deal …» y «proyecto …» abren su ventana con el nombre puesto", () => {
  const owner = { role: "OWNER", permissions: ALL_PERMISSIONS } as const;
  assert.deepEqual(parseOrder("deal Web de Acme", owner)?.prefill, { title: "Web de Acme" });
  assert.deepEqual(parseOrder("crear proyecto Libro", owner)?.prefill, { title: "Libro" });
});

test("el correo del buscador usa el mismo redactor que Correo y nunca envía por su cuenta", () => {
  const dialog = read("src/components/email/EmailComposeDialog.tsx");
  assert.match(dialog, /useComposer\(/);
  assert.doesNotMatch(dialog, /api\/emails/);
  assert.equal(read("src/components/email/useComposer.tsx").match(/"\/api\/emails\/send"/g)?.length, 1);
  assert.doesNotMatch(read("app/emails/page.tsx"), /"\/api\/emails\/send"/);
});

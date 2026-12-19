import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Estos módulos importan prisma/React: el contrato se comprueba sobre el fuente sin comentarios.
const read = (path: string) =>
  readFileSync(new URL(path, import.meta.url), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");

const data = read("./dashboardData.ts");
const widgets = read("./dashboardWidgets.tsx");
const page = read("../../app/page.tsx");
const route = read("../../app/api/dashboard-data/route.ts");

function fetcher(name: string): string {
  const start = data.indexOf(`\n  ${name}: async`);
  assert.notEqual(start, -1, `no existe el fetcher ${name}`);
  const next = data.indexOf("\n  },\n", start);
  return data.slice(start, next === -1 ? undefined : next);
}

test("AC10: el fetcher weekContent lee la semana con tope de 100 filas", () => {
  const body = fetcher("weekContent");
  assert.match(body, /weekRange\(now, /);
  assert.match(body, /contentItem\.findMany\(/);
  assert.match(body, /date: \{ gte: start, lt: end \}/);
  assert.match(body, /take: 100/);
  assert.match(body, /notifyTimeZone\(await organizationTimeZone\(organizationId\)\)/);
  assert.match(body, /groupByClient\(/);
});

test("AC15: access.content gobierna el vacío del fetcher", () => {
  const body = fetcher("weekContent");
  assert.match(body, /access\.content/);
  assert.match(body, /clients: \[\]/);
  assert.match(data, /fetchDashboardData\(\s*keys: DataKey\[\],\s*organizationId: string,\s*now: Date,\s*access: \{ content: boolean \} = \{ content: false \}/);
  assert.match(data, /DATA_FETCHERS\[key\]\(organizationId, now, access\)/);
});

test("AC15: ambos llamadores pasan access calculado con el permiso content", () => {
  assert.match(page, /hasPermission\(role, permissions, "content"\)/);
  assert.match(page, /fetchDashboardData\(requiredKeys, organizationId, now, \{ content: canSeeContent \}\)/);
  assert.match(route, /hasPermission\(session\.role, session\.permissions, "content"\)/);
  assert.match(route, /fetchDashboardData\(keys, organizationId, new Date\(\), \{ content: canSeeContent \}\)/);
});

test("AC15: la clave de la caché del tablero lleva el permiso (:c0 / :c1)", () => {
  assert.match(page, /dashboard-data:\$\{organizationId\}:\$\{requiredKeys\.slice\(\)\.sort\(\)\.join\(","\)\}:c\$\{canSeeContent \? 1 : 0\}/);
});

test("el widget week_content existe con su rótulo exacto, de lista y con su clave de datos", () => {
  const start = widgets.indexOf('id: "week_content"');
  assert.notEqual(start, -1);
  const block = widgets.slice(start, widgets.indexOf("\n  },\n", start));
  assert.match(block, /label: "Publicaciones de la semana"/);
  assert.match(block, /dataKeys: \["weekContent"\]/);
  assert.doesNotMatch(block, /kind: "stat"/);
  assert.match(block, /\/contenido\/\$\{/);
});

test("las ayudas de fecha viven en week-content.ts y dashboardData.ts las importa", () => {
  assert.match(data, /from "@\/src\/lib\/week-content"/);
  assert.doesNotMatch(data, /^function (zonedDateKey|utcDayFromKey|shiftDateKey)/m);
});

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Guardas de código fuente: las consultas reales de Prisma no corren en las pruebas, así que se vigila que ninguna pierda su filtro.
const read = (p: string) => readFileSync(new URL(`../../../${p}`, import.meta.url), "utf8");

test("lectura: cada consulta de estadísticas filtra por organización y la de publicaciones también por marca", () => {
  const src = read("src/lib/social/metrics-read-db.prisma.ts");
  const wheres = [...src.matchAll(/where:\s*\{([^\n]*)\}/g)].map((m) => m[1]);
  assert.equal(wheres.length, 4);
  for (const w of wheres) assert.match(w, /organizationId: orgId/);
  assert.equal(wheres.filter((w) => /contentClientId: clientId/.test(w)).length, 4);
  assert.match(src, /post: \{ contentClientId: clientId \}/);
});

test("recolección: solo se miden cuentas CONNECTED y las escrituras de estado van atadas a la organización", () => {
  const src = read("src/lib/social/metrics-db.prisma.ts");
  assert.match(src, /status: "CONNECTED"/);
  assert.equal([...src.matchAll(/updateMany\(\{ where: \{ id: accountId, organizationId: orgId/g)].length, 2);
  assert.match(src, /accountId_day/);
  assert.match(src, /accountId_externalId/);
});

test("migración: las dos tablas caen en cascada con la cuenta (desconectar y avisos de eliminación de Meta las borran)", () => {
  const sql = read("prisma/sql/social-metrics-meta.up.sql");
  assert.equal([...sql.matchAll(/REFERENCES `SocialAccount`\(`id`\) ON DELETE CASCADE/g)].length, 2);
  assert.match(sql, /UNIQUE INDEX `SocialAccountDaily_accountId_day_key`/);
  assert.match(sql, /UNIQUE INDEX `SocialPostMetric_accountId_externalId_key`/);
});

test("solo lectura: el recolector y el lector no importan ningún módulo de publicar ni borrar", () => {
  for (const f of ["src/lib/social/metrics-collector.ts", "src/lib/social/providers/meta-insights.ts"]) {
    const src = read(f);
    assert.doesNotMatch(src, /publisher|MetaProvider|method:\s*"(POST|DELETE|PUT|PATCH)"|http\(\s*"(POST|DELETE)"|media_publish/, f);
  }
});

test("«actualizar ahora» en la base: el alcance por organización y marca, el claim atómico y el corte de tiempo no se pierden", () => {
  const src = read("src/lib/social/metrics-db.prisma.ts");
  assert.match(src, /\.\.\.\(scope \? \{ organizationId: scope\.orgId, contentClientId: scope\.clientId \} : \{\}\)/);
  const claim = src.slice(src.indexOf("async claim("), src.indexOf("async setStatus("));
  assert.match(claim, /updateMany/);
  assert.match(claim, /organizationId: orgId/);
  assert.match(claim, /status: "CONNECTED"/);
  assert.match(claim, /insightsCheckedAt: \{ lt: notCheckedSince \}/);
  assert.match(claim, /data: \{ insightsCheckedAt: at \}/);
  assert.match(claim, /r\.count === 1/);
});

test("rutas de estadísticas: validan la entrada, usan la sesión y refresh responde 429 con Retry-After", () => {
  const refresh = read("app/api/social/metrics/refresh/route.ts");
  assert.match(refresh, /clientId: z\.string\(\)\.min\(1\)\.max\(191\)/);
  assert.match(refresh, /req\.json\(\)\.catch\(\(\) => null\)/);
  assert.match(refresh, /status: 400/);
  assert.match(refresh, /runFor\(ctx\.orgId, parsed\.data\.clientId\)/);
  assert.match(refresh, /r\.accounts === 0[\s\S]*status: 429[\s\S]*"Retry-After": "600"/);
  const report = read("app/api/social/metrics/report/route.ts");
  assert.match(report, /clientId: z\.string\(\)\.min\(1\)\.max\(191\)/);
  assert.match(report, /isReportDays\(parsed\.data\.dias\) \? parsed\.data\.dias : 30/);
  assert.match(report, /ctx\.orgId/);
  for (const f of [refresh, report, read("app/api/social/metrics/ranking/route.ts")]) assert.match(f, /await requireOrg\(\)/);
});

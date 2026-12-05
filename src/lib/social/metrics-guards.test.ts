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

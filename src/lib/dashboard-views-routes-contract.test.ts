import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Las rutas importan prisma y .tsx, que el runner de node no resuelve: el contrato se comprueba sobre el fuente sin comentarios.
function source(path: string): string {
  return readFileSync(new URL(path, import.meta.url), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "")
    .replace(/([^:])\/\/.*$/gm, "$1");
}
const root = "../../app/api/dashboard-views/";
const routes = {
  create: source(`${root}route.ts`),
  item: source(`${root}[id]/route.ts`),
  active: source(`${root}active/route.ts`),
};
const shared = source(`${root}shared.ts`);
const prefs = source("../../app/api/dashboard-preferences/route.ts");
const store = source("./dashboard-views-store.ts");

test("cada ruta valida con los esquemas puros, exige sesión y usa la organización de la sesión", () => {
  for (const [name, src] of Object.entries(routes)) {
    assert.match(src, /@\/src\/lib\/dashboard-views-schemas"/, `${name}: esquemas puros`);
    assert.doesNotMatch(src, /from "zod"/, `${name}: sin esquemas en línea`);
    assert.match(src, /\.safeParse\(/, `${name}: safeParse`);
    assert.match(src, /viewsContext\(\)/, `${name}: contexto de sesión`);
    assert.match(src, /unauthorized\(\)/, `${name}: 401 con unauthorized`);
    assert.doesNotMatch(src, /organizationId\s*[:=]\s*(body|parsed)/, `${name}: la organización no sale del cuerpo`);
    assert.match(src, /invalidBody\(\)/, `${name}: 400 con cuerpo inválido`);
    assert.match(src, /respondError\(/, `${name}: errores centralizados`);
  }
});

test("shared usa los módulos puros, responde 401 y no-store", () => {
  assert.match(shared, /dashboard-views-http"/);
  assert.match(shared, /hasViewsSession\(/);
  assert.match(shared, /httpForViewError\(/);
  assert.match(shared, /jsonFromUnknownError\(/);
  assert.match(shared, /auth\(\)/);
  assert.match(shared, /status: 401/);
  assert.match(shared, /status: 400/);
  assert.match(shared, /"Cache-Control": "no-store"/);
});

test("POST crea con 201 y los métodos de las rutas existen", () => {
  assert.match(routes.create, /export async function POST/);
  assert.match(routes.create, /, 201\)/);
  assert.match(routes.item, /export async function PATCH/);
  assert.match(routes.item, /export async function DELETE/);
  assert.match(routes.active, /export async function PUT/);
  assert.match(routes.item, /restoreView\(/);
  assert.match(routes.item, /renameView\(/);
  assert.match(routes.item, /saveLayout\(/);
  assert.match(routes.item, /deleteView\(/);
});

test("el catálogo real se carga en la ruta, no en la lógica", () => {
  assert.match(shared, /WIDGET_MAP/);
  assert.match(shared, /TAB_MAP/);
  assert.match(shared, /DEFAULT_WIDGETS/);
  assert.match(shared, /DEFAULT_TABS/);
});

test("el almacén filtra toda escritura por id, usuario y organización y limita las listas", () => {
  assert.match(store, /where: \{ id, userId, organizationId: orgId \}/g);
  assert.equal((store.match(/where: \{ id, userId, organizationId: orgId \}/g) ?? []).length, 2);
  assert.match(store, /take: MAX_VIEWS/);
  assert.match(store, /orderBy: \[\{ position: "asc" \}, \{ createdAt: "asc" \}\]/);
  assert.match(store, /select: \{ widgets: true, tabs: true \}/);
  assert.match(store, /isMissingSchemaError\(/);
  assert.match(store, /P2002/);
  assert.match(store, /\$queryRaw`[^`]*FOR UPDATE`/, "el bloqueo usa plantilla parametrizada");
  assert.doesNotMatch(store, /queryRawUnsafe|executeRawUnsafe/);
  // Con REPEATABLE READ el SELECT del upsert fija la instantánea y `list` leería datos viejos tras ganar el bloqueo
  // (comprobado contra MySQL: 9 vistas con tope 8 y 0 vistas tras dos borrados a la vez).
  assert.match(store, /isolationLevel:\s*"ReadCommitted"/, "la transacción se abre en READ COMMITTED");
});

test("PATCH /api/dashboard-preferences escribe en la vista activa con respaldo al diseño antiguo", () => {
  assert.match(prefs, /saveToActiveView\(/);
  assert.match(prefs, /select: \{ widgets: true, tabs: true \}/);
  assert.doesNotMatch(prefs, /activeViewId/);
  const upsert = prefs.slice(prefs.indexOf("upsert("));
  assert.match(upsert, /select: \{ widgets: true, tabs: true \}/);
});

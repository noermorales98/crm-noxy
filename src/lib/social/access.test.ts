import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
// @ts-expect-error Node runner requires an explicit extension.
import { ALL_PERMISSIONS as ALL_PERMS, MEMBER_DEFAULT_PERMISSIONS, hasPermission, isPublicApiPath, normalizePermissions, parsePermissionsFromBody, resolveRouteAccess } from "../permissions.ts";

// Contrato de acceso del Social Hub (T020). Las rutas necesitan sesión y base reales para ejecutarse, así que esta
// prueba revisa el código (contrato) y la lógica de permisos (comportamiento). El aislamiento entre organizaciones a
// nivel de servicio vive junto a cada servicio: publisher, connect, disconnect y media-service tienen su prueba «otra organización → 404».

const ROOT = new URL("../../../", import.meta.url).pathname;
const read = (rel: string) => readFileSync(join(ROOT, rel), "utf8");
function routes(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(join(ROOT, dir))) {
    const rel = `${dir}/${name}`;
    if (statSync(join(ROOT, rel)).isDirectory()) out.push(...routes(rel));
    else if (name === "route.ts") out.push(rel);
  }
  return out.sort();
}
const urlOf = (file: string) => "/" + file.replace(/^app\//, "").replace(/\/route\.ts$/, "").replace(/\[(\w+)\]/g, "x");
const handlers = (src: string) => src.split(/(?=export async function (?:GET|POST|PATCH|PUT|DELETE)\b)/).slice(1);

const PRIVATE = routes("app/api/social");

test("inventario: si aparece una ruta nueva en /api/social, esta prueba obliga a clasificarla", () => {
  assert.deepEqual(PRIVATE, [
    "app/api/social/accounts/[id]/route.ts",
    "app/api/social/accounts/route.ts",
    "app/api/social/callback/meta/route.ts",
    "app/api/social/connect/meta/pages/route.ts",
    "app/api/social/connect/meta/route.ts",
    "app/api/social/explain/route.ts",
    "app/api/social/media/[id]/route.ts",
    "app/api/social/media/confirm/route.ts",
    "app/api/social/media/precheck/route.ts",
    "app/api/social/media/presign/route.ts",
    "app/api/social/metrics/ranking/route.ts",
    "app/api/social/metrics/refresh/route.ts",
    "app/api/social/metrics/report/route.ts",
    "app/api/social/metrics/thumbnail/[id]/route.ts",
    "app/api/social/posts/[id]/publish/route.ts",
    "app/api/social/posts/[id]/route.ts",
    "app/api/social/posts/[id]/targets/[targetId]/retry/route.ts",
    "app/api/social/posts/route.ts",
    "app/api/social/usage/route.ts",
  ]);
});

test("visitante: toda ruta privada de /api/social exige sesión (no es pública) y pertenece al módulo content (las estadísticas, a insights)", () => {
  for (const f of PRIVATE) {
    const url = urlOf(f);
    assert.equal(isPublicApiPath(url), false, `${url} no debe ser pública`);
    assert.deepEqual(resolveRouteAccess(url), { kind: "module", module: f.includes("/metrics/") ? "insights" : "content" }, url);
  }
});

test("sin el módulo content → sin permiso; con él, o siendo propietario/administrador → permiso", () => {
  const sin = normalizePermissions({ crm: true }, "MEMBER");
  const con = normalizePermissions({ content: true, insights: true }, "MEMBER");
  for (const f of PRIVATE) {
    const access = resolveRouteAccess(urlOf(f)) as { kind: string; module: string };
    assert.equal(hasPermission("MEMBER", sin, access.module as never), false, `${f}: miembro sin content`);
    assert.equal(hasPermission("MEMBER", con, access.module as never), true, `${f}: miembro con content`);
    assert.equal(hasPermission("ADMIN", normalizePermissions({}, "ADMIN"), access.module as never), true);
  }
});

test("estadísticas: el permiso insights es independiente de content (se asigna en /settings/equipo)", () => {
  const soloContenido = normalizePermissions({ content: true }, "MEMBER");
  const soloEstadisticas = normalizePermissions({ insights: true }, "MEMBER");
  assert.equal(hasPermission("MEMBER", soloContenido, "insights"), false);
  assert.equal(hasPermission("MEMBER", soloContenido, "content"), true);
  assert.equal(hasPermission("MEMBER", soloEstadisticas, "insights"), true);
  assert.equal(hasPermission("MEMBER", soloEstadisticas, "content"), false);
  assert.equal(hasPermission("OWNER", normalizePermissions({}, "OWNER"), "insights"), true);
  assert.equal(hasPermission("ADMIN", normalizePermissions({}, "ADMIN"), "insights"), true);
  assert.deepEqual(resolveRouteAccess("/api/social/metrics/refresh"), { kind: "module", module: "insights" });
  assert.deepEqual(resolveRouteAccess("/api/social/posts"), { kind: "module", module: "content" });
});

test("permiso insights: el dueño y los administradores lo tienen, el formulario de equipo no lo concede por omisión", () => {
  assert.equal(ALL_PERMS.insights, true);
  assert.equal(parsePermissionsFromBody({}).insights, false);
  assert.equal(parsePermissionsFromBody({ insights: true }).insights, true);
  assert.equal(parsePermissionsFromBody({ insights: "true" }).insights, false);
  assert.equal(MEMBER_DEFAULT_PERMISSIONS.insights, false);
});

test("el callback `authorized` responde 401 al visitante y 403 al que no tiene el módulo, en ese orden", () => {
  const src = read("auth.config.ts");
  const noLogin = src.indexOf('if (!isLoggedIn)');
  const mod = src.indexOf('access.kind === "module" && !hasPermission');
  assert.ok(noLogin > -1 && mod > noLogin, "primero se exige sesión y después el módulo");
  assert.match(src.slice(noLogin, mod), /status: 401/);
  assert.match(src.slice(mod, mod + 300), /status: 403/);
});

test("cada manejador privado lee la sesión y la organización (requireOrg) antes de tocar datos", () => {
  for (const f of PRIVATE) {
    const parts = handlers(read(f));
    assert.ok(parts.length > 0, `${f}: sin manejadores`);
    for (const part of parts) {
      const head = part.slice(0, part.indexOf("{", part.indexOf(")")));
      const guard = part.indexOf("await requireOrg()");
      assert.ok(guard > -1, `${f}: ${head} no llama a requireOrg()`);
      assert.match(part.slice(guard, guard + 120), /if \(ctx instanceof NextResponse\) return ctx;/, `${f}: no devuelve la respuesta 401/400`);
      const firstUse = part.search(/\b(connectService|disconnectService|publisher|mediaService|quotaService|prisma)\b\s*[.(]/);
      assert.ok(firstUse === -1 || guard < firstUse, `${f}: usa datos antes de comprobar la sesión`);
    }
  }
});

test("todo servicio se consulta con la organización de la sesión, nunca con una enviada por el cliente", () => {
  for (const f of PRIVATE) {
    const src = read(f);
    const rest = src.replace(/\b(organizationId|orgId): ctx\.orgId/g, "").replace(/ctx\.orgId/g, "");
    assert.equal(/\borganizationId\b|\borgId\b/.test(rest), false, `${f}: toma la organización de la petición`);
  }
});

test("solo tres rutas aceptan petición sin sesión: los dos avisos de Meta y el cron (que exige secreto)", () => {
  const social = [...routes("app/api/public/social"), "app/api/cron/social-publish/route.ts"].sort();
  assert.deepEqual(social, [
    "app/api/cron/social-publish/route.ts",
    "app/api/public/social/meta/data-deletion/route.ts",
    "app/api/public/social/meta/deauthorize/route.ts",
  ]);
  for (const f of social) assert.deepEqual(resolveRouteAccess(urlOf(f)), { kind: "public" }, f);
  assert.match(read("app/api/cron/social-publish/route.ts"), /handleCron\(/, "el cron autoriza con handleCron");
  for (const f of ["app/api/public/social/meta/data-deletion/route.ts", "app/api/public/social/meta/deauthorize/route.ts"]) {
    assert.match(read(f), /metaCallbacks\(\)/, `${f}: valida la firma de Meta en el servicio`);
  }
  // Los prefijos /api/public/ y /api/cron/ son públicos enteros por diseño del proyecto: por eso el cron se autoriza solo (handleCron).
  for (const p of ["/api/social/usage", "/api/social/posts", "/api/social/explain", "/api/socialx"]) {
    assert.notDeepEqual(resolveRouteAccess(p), { kind: "public" }, p);
  }
});

test("ninguna ruta ni respuesta toca el token cifrado: solo los archivos de datos de conexión, avisos y publicación lo manejan", () => {
  const ALLOWED = new Set([
    "src/lib/social/connect-db.prisma.ts",
    "src/lib/social/connect.ts",
    "src/lib/social/meta-callbacks-db.prisma.ts",
    "src/lib/social/publisher-db.prisma.ts",
    "src/lib/social/access-db.factory.ts", // fase 2: la revisión diaria lee el token para preguntarle a Meta si sigue vigente; nunca sale en una respuesta
    "src/lib/social/metrics-db.factory.ts", // métricas: lee el token cifrado para medir la cuenta con su propio acceso; nunca sale en una respuesta
    "src/lib/social/connect.test.ts",
    "src/lib/social/meta-regression.test.ts", // fase 0 multi-red: filas simuladas de la consulta de cuentas
    "src/lib/social/network-filter.test.ts", // fase 0 multi-red: filas simuladas de la consulta de cuentas
    "src/lib/social/access.test.ts", // este mismo archivo nombra el campo para vigilarlo
  ]);
  const hits: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(join(ROOT, dir))) {
      const rel = `${dir}/${name}`;
      if (statSync(join(ROOT, rel)).isDirectory()) walk(rel);
      else if (/\.(ts|tsx)$/.test(name) && read(rel).includes("accessTokenEnc")) hits.push(rel);
    }
  };
  walk("app");
  walk("src");
  assert.deepEqual(hits.filter((h) => !ALLOWED.has(h)), [], "otro archivo lee o devuelve el token");
  assert.equal(hits.some((h) => h.startsWith("app/") || h.startsWith("src/components/")), false, "rutas y pantallas no tocan el token");
});

test("las lecturas que alimentan respuestas eligen campos con `select` y ninguno es el token", () => {
  const db = read("src/lib/social/connect-db.prisma.ts");
  const list = db.slice(db.indexOf("findMany"), db.indexOf("findMany") + 300);
  assert.match(list, /select: \{ id: true, network: true, name: true, status: true, contentClientId: true \}/);
  assert.equal(list.includes("accessTokenEnc"), false);
  const ui = read("src/components/social/social-api.ts");
  assert.equal(/token/i.test(ui.replace(/Tokens?\b.*\n/g, "")), false, "los tipos de la pantalla no incluyen token");
});

test("un error de configuración solo expone nombres de variables, nunca valores", () => {
  const server = read("src/lib/social/server.ts");
  const body = server.slice(server.indexOf("export function socialError"), server.indexOf("export function socialError") + 420);
  assert.match(body, /missing: e\.missing/);
  assert.equal(/process\.env\.[A-Z_]+\s*[,}]/.test(body), false, "no devuelve process.env");
});

test("el matcher del middleware cubre /api/social y deja pasar solo estáticos", () => {
  const src = read("middleware.ts");
  const m = src.match(/matcher:\s*\[\s*"([^"]+)"/);
  assert.ok(m, "no se encontró el matcher");
  const re = new RegExp("^" + m![1].replace(/\\\\/g, "\\") + "$");
  for (const p of ["/api/social/accounts", "/api/social/usage", "/api/cron/social-publish", "/contenido/social", "/api/public/social/meta/deauthorize"]) {
    assert.equal(re.test(p), true, `${p} debe pasar por el middleware`);
  }
  for (const p of ["/logo.png", "/foto.webp", "/_next/static/a.js", "/sw.js"]) assert.equal(re.test(p), false, `${p} es estático`);
});

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { hasPermission, resolveRouteAccess } from "./permissions.ts";

// Lo que está en la papelera no se lee, no se edita y no se envía. Esta prueba recorre el código: cada consulta de
// páginas (o de relaciones con páginas) tiene que decir qué hace con lo borrado.

const ROOT = new URL("../../", import.meta.url).pathname;
const files = ["app", "src"].flatMap((dir) =>
  readdirSync(join(ROOT, dir), { recursive: true, encoding: "utf8" })
    .filter((name) => /\.tsx?$/.test(name) && !name.endsWith(".test.ts"))
    .map((name) => `${dir}/${name}`),
);

/** Los argumentos de una llamada, hasta el paréntesis que la cierra. */
function callArgs(code: string, open: number): string {
  let depth = 0;
  for (let i = open; i < code.length; i++) {
    if (code[i] === "(") depth++;
    else if (code[i] === ")" && --depth === 0) return code.slice(open, i + 1);
  }
  return code.slice(open);
}

/** Sin los bloques de lo de dentro (`children`, `_count`), que tienen su propio filtro, ni las columnas que solo se piden. */
function ownFilter(args: string): string {
  let out = args.replace(/deletedAt: true/g, "");
  for (let at = out.search(/\b(children|_count): \{/); at >= 0; at = out.search(/\b(children|_count): \{/)) {
    let depth = 0;
    let end = out.indexOf("{", at);
    do {
      if (out[end] === "{") depth++;
      else if (out[end] === "}") depth--;
      end++;
    } while (depth > 0 && end < out.length);
    out = out.slice(0, at) + out.slice(end);
  }
  return out;
}

const READS = /\.kbPage\s*\.(findMany|findFirst|findFirstOrThrow|findUnique|findUniqueOrThrow|count|aggregate|groupBy|updateMany|update|deleteMany|delete)\s*\(/g;
const RELATIONS = /\.(?:kbPageRelation|kbPageRevision)\s*\.(findMany|findFirst|findUnique|count)\s*\(/g;
const SAYS = /KB_LIVE|deletedAt|KB_LIVE_CHECKED/;
/** `where` que llega de fuera: lo pone quien llama o la propia función, y se comprueba aparte. */
const PASSED_WHERE: Record<string, string> = { "src/lib/kb-content-save.ts": "liveWhere", "src/lib/notion-sync.ts": "where" };

test("ninguna consulta de Docs se olvida de la papelera", () => {
  const forgotten: string[] = [];
  let seen = 0;
  for (const file of files) {
    // Escribe el historial de una página que quien llama ya comprobó.
    if (file === "src/lib/kb-revisions.ts") continue;
    const code = readFileSync(join(ROOT, file), "utf8");
    for (const pattern of [READS, RELATIONS]) {
      for (const match of code.matchAll(pattern)) {
        seen++;
        const args = callArgs(code, match.index + match[0].length - 1);
        const passed = PASSED_WHERE[file];
        if (SAYS.test(ownFilter(args)) || (passed && new RegExp(`\\{\\s*(where: )?${passed}\\b`).test(args))) continue;
        forgotten.push(`${file}:${code.slice(0, match.index).split("\n").length}`);
      }
    }
  }
  assert.ok(seen > 40, `solo se revisaron ${seen} consultas`);
  assert.deepEqual(forgotten, []);
});

test("los `where` que se pasan ya hechos excluyen lo borrado", () => {
  assert.match(readFileSync(join(ROOT, "src/lib/kb-content-save.ts"), "utf8"), /const liveWhere = \{[^}]*KB_LIVE/);
  assert.match(readFileSync(join(ROOT, "src/lib/notion-sync.ts"), "utf8"), /const where = [^;]*KB_LIVE/);
});

test("lo de dentro de una página se cuenta y se lista sin lo borrado", () => {
  for (const file of files) {
    const code = readFileSync(join(ROOT, file), "utf8");
    if (!/kbPage/.test(code)) continue;
    assert.doesNotMatch(code, /children: true/, `${file} cuenta páginas borradas`);
    for (const match of code.matchAll(/children: \{\s*select/g)) assert.fail(`${file}:${code.slice(0, match.index).split("\n").length} lista páginas borradas`);
  }
});

/** Decisiones que viven en rutas, sin prueba propia: si alguien las cambia, que sea a propósito. */
const WIRING: Array<[string, string, RegExp]> = [
  ["borrar lo de dentro solo si se pide", "app/api/kb/[id]/route.ts", /const withContents = [^;]*get\("contenido"\) === "borrar";/],
  ["la aplicación lo pide solo si se eligió", "src/lib/kb-client.ts", /withContents \? "\?contenido=borrar" : ""/],
  ["la ventana se abre en «Conservarlo»", "src/components/kb/KbRemoveDialog.tsx", /\[withContents, setWithContents\] = useState\(false\)/],
  ["el asistente conserva lo de dentro", "src/lib/mcp/crud-tools.ts", /trashKbPage\(prisma, org, id, false\)/],
  ["la limpieza diaria vacía lo caducado", "app/api/cron/auto-archive/route.ts", /await purgeExpiredKbPages\(/],
  ["la papelera avisa de quién lo verá", "app/api/kb/trash/route.ts", /exposure: exposure\.get\(row\.id\)/],
  ["la cita avisa por el sitio al que vuelve", "app/api/granola/notes/[id]/document/route.ts", /doc\.state === "trashed"\s*\? trashExposure\(/],
  ["guardar una reunión pide también permiso de Docs", "app/api/granola/notes/[id]/document/route.ts", /"error" in crm \? crm : kbScope\(\)/],
  ["el permiso de Docs se comprueba", "src/lib/kb-session.ts", /if \(!hasPermission\(session\.role, session\.permissions, "kb"\)\) return/],
  ["mover no mete una carpeta en sí misma", "app/api/kb/move/route.ts", /if \(await isInside\(tx, orgId, parentId, id\)\) return/],
  ["editar tampoco", "app/api/kb/[id]/route.ts", /await isInside\(prisma, orgId, String\(parentId\), id\)/],
  ["ni entre comprobar y escribir", "src/lib/kb-content-save.ts", /if \(parentId\) await claimKbParent\(tx, where\.organizationId, parentId, where\.id\);/],
  ["enlazar a algo público pide un sí", "app/api/kb/[id]/relations/route.ts", /if \(target\.audience && acceptPublic !== true\) \{\s*return [^;]*409/],
  ["solo se relaciona con fichas propias", "app/api/kb/[id]/relations/route.ts", /if \(!target\) return [^;]*404/],
  ["recuperar relee quién lo verá", "app/kb/papelera/page.tsx", /const rows = await load\(\);[^]*?const row = rows\.find[^]*?if \(row\.exposure\)/],
  ["mover pregunta antes de enseñarlo fuera", "src/hooks/useKbActions.ts", /if \(!sharedBy\) return "yes";[^]*?await confirm\([^]*?return ok \? "yes" : "no";[^]*?if \(allowed !== "yes"\) return false;\s*const result = await moveKbPage\(/],
  ["subir dice quién lo verá", "src/components/kb/KbUploadDialog.tsx", /const through = kbSharedThrough\(byId, row\.folderId\)\.at\(-1\);[^]*?\{through && <p[^>]*>\{kbAudience\(through\)\}/],
  ["guardar una cita dice quién la verá", "src/components/appointments/SaveNoteToDocs.tsx", /\{preview\.exposure && <p[^>]*>\{preview\.exposure\} podrá abrirlo/],
  ["y mira la carpeta Reuniones", "app/api/granola/notes/[id]/document/route.ts", /exposureOf\(folder\?\.id \?\? null\)/],
  ["las listas saben qué está en un proyecto público", "app/api/kb/route.ts", /publicProject: inProjects\.get\(page\.id\) \?\? null/],
  ["se borra lo de dentro solo si se eligió en la ventana", "src/components/kb/KbRemoveDialog.tsx", /onRemove\(total > 0 && withContents, inside\.ids\);/],
  ["«Deshacer» para el borrado", "src/context/KbContext.tsx", /const undoRemove = [^]*?clearTimeout\(pending\.timer\);\s*pendingRemovals\.current\.delete\(id\);\s*void bringBack\(pending\);/],
  ["crear desde un cliente lo envía", "src/lib/kb-client.ts", /input\.clientId \? \{ clientId: input\.clientId \} : \{\}/],
  ["el cliente es de la misma organización", "app/api/kb/route.ts", /prisma\.client\.findFirst\(\{ where: \{ id: clientId, organizationId: orgId \}/],
  ["el documento queda relacionado con el cliente", "app/api/kb/route.ts", /relations: client \? \[\{ entityType: "CLIENT", entityId: client\.id/],
  ["eliminar para siempre pide confirmación", "app/kb/papelera/page.tsx", /const purge = async[^]*?await confirm\([^]*?if \(!ok\) return;[^]*?method: "DELETE"/],
];
for (const [name, file, rule] of WIRING) test(`Docs: ${name}`, () => assert.match(readFileSync(join(ROOT, file), "utf8"), rule));

test("guardar una cita en Docs exige Citas y Docs", () => {
  // Citas lo pide el guardián por la dirección; Docs, la propia ruta (`kbScope`, comprobado arriba).
  assert.deepEqual(resolveRouteAccess("/api/granola/notes/n1/document"), { kind: "module", module: "crm" });
  assert.deepEqual(resolveRouteAccess("/api/kb/trash"), { kind: "module", module: "kb" });
  assert.equal(hasPermission("MEMBER", { crm: false, kb: true }, "crm"), false);
  assert.equal(hasPermission("MEMBER", { crm: true, kb: false }, "kb"), false);
});

test("leer y guardar una cita en Docs pasan las dos por los dos permisos", () => {
  const code = readFileSync(join(ROOT, "app/api/granola/notes/[id]/document/route.ts"), "utf8");
  const handlers = code.split(/export async function /).slice(1);
  assert.equal(handlers.length, 2);
  for (const handler of handlers) assert.match(handler, /^(GET|POST)\([^]*?\{\s*const scope = await scopeOf\(\);\s*if \("error" in scope\) return scope\.error;/);
});

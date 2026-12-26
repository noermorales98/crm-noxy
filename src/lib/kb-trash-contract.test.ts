import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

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
  ["el cliente es de la misma organización", "app/api/kb/route.ts", /prisma\.client\.findFirst\(\{ where: \{ id: clientId, organizationId: orgId \}/],
  ["el documento queda relacionado con el cliente", "app/api/kb/route.ts", /relations: client \? \[\{ entityType: "CLIENT", entityId: client\.id/],
  ["eliminar para siempre pide confirmación", "app/kb/papelera/page.tsx", /const purge = async[^]*?await confirm\([^]*?if \(!ok\) return;[^]*?method: "DELETE"/],
];
for (const [name, file, rule] of WIRING) test(`Docs: ${name}`, () => assert.match(readFileSync(join(ROOT, file), "utf8"), rule));

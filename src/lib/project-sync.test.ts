import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { resolveRouteAccess } from "./permissions.ts";
import { readProjectSync, writeProjectSync } from "./project-sync.ts";

function project(config: string | null) {
  const root = mkdtempSync(join(tmpdir(), "sync-"));
  if (config !== null) {
    mkdirSync(join(root, ".rsc"));
    writeFileSync(join(root, ".rsc.json"), config);
  }
  return root;
}
const text = (config: object) => `${JSON.stringify(config, null, 2)}\n`;

test("sin arnés no hay interruptor", () => {
  const root = project(null);
  assert.equal(readProjectSync(root), null);
  assert.equal(writeProjectSync(root, true), null);
  rmSync(root, { recursive: true });
});

test("apagar y encender deja `.rsc.json` como estaba y no toca lo demás", () => {
  const start = text({ tier: null, optOuts: ["trunk-guard"], gitPermissions: true });
  const root = project(start);
  assert.deepEqual(readProjectSync(root), { enabled: true });
  assert.deepEqual(writeProjectSync(root, false), { enabled: false });
  assert.deepEqual(writeProjectSync(root, false), { enabled: false });
  assert.equal(readFileSync(join(root, ".rsc.json"), "utf8"), text({ tier: null, optOuts: ["knowledge-sync", "trunk-guard"], gitPermissions: true }));
  assert.deepEqual(writeProjectSync(root, true), { enabled: true });
  assert.equal(readFileSync(join(root, ".rsc.json"), "utf8"), start);
  rmSync(root, { recursive: true });
});

test("con `.rsc.json` roto no se enciende", () => {
  const root = project("{");
  writeFileSync(join(root, ".rsc", ".no-knowledge-sync"), "");
  assert.throws(() => writeProjectSync(root, true));
  assert.deepEqual(readProjectSync(root), { enabled: false });
  rmSync(root, { recursive: true });
});

test("solo en desarrollo, solo la dueña, y encender pide confirmación", () => {
  const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
  const route = read("app/api/settings/project-sync/route.ts");
  assert.match(route, /if \(process\.env\.NODE_ENV !== "development"\) return false;/);
  assert.match(route, /return session\?\.role === "OWNER";/);
  for (const handler of route.split(/export async function /).slice(1)) assert.match(handler, /^\w+\([^)]*\) \{\s*if \(!\(await allowed\(\)\)\) return/);
  assert.deepEqual(resolveRouteAccess("/api/settings/project-sync"), { kind: "module", module: "settings" });
  assert.match(read("src/components/settings/ProjectSyncSettings.tsx"), /if \(\s*enabled &&\s*!\(await confirm\(/);
});

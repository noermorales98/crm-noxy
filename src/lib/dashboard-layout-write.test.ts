import assert from "node:assert/strict";
import test from "node:test";
import { saveToActiveView } from "./dashboard-layout-write.ts";
import type { ViewStore } from "./dashboard-views-service.ts";
import type { Catalog, Ctx, ViewRow } from "./dashboard-views.ts";

const catalog: Catalog = {
  widgetIds: new Set(["a", "b", "c"]),
  tabIds: new Set(["t1", "t2"]),
  defaultWidgets: ["a"],
  defaultTabs: ["t1"],
};
const ctx: Ctx = { userId: "u", orgId: "o", catalog };

function store(opts: { rows?: ViewRow[]; activeViewId?: string | null; listError?: unknown; legacyError?: unknown }) {
  const updates: { id: string; patch: unknown }[] = [];
  const s: ViewStore = {
    transaction: (fn) => fn(s),
    list: async () => {
      if (opts.listError) throw opts.listError;
      return opts.rows ?? [];
    },
    legacy: async () => {
      if (opts.legacyError) throw opts.legacyError;
      return { widgets: ["a"], tabs: ["t1"], activeViewId: opts.activeViewId ?? null };
    },
    insertMany: async () => assert.fail("no debe materializar"),
    update: async (_u, _o, id, patch) => {
      updates.push({ id, patch });
      return 1;
    },
    remove: async () => 0,
    setActive: async () => {},
  };
  return { s, updates };
}
const row = (id: string, position: number): ViewRow => ({ id, name: id, preset: null, widgets: ["a"], tabs: ["t1"], position });

test("sin vistas guardadas devuelve null (se escribe en el diseño antiguo)", async () => {
  const { s, updates } = store({ rows: [] });
  assert.equal(await saveToActiveView(s, ctx, { widgets: ["b"] }), null);
  assert.equal(updates.length, 0);
});

test("con vistas escribe en la activa y conserva lo que no se envía", async () => {
  const { s, updates } = store({ rows: [row("v1", 0), row("v2", 1)], activeViewId: "v2" });
  const saved = await saveToActiveView(s, ctx, { widgets: ["b", "c"] });
  assert.deepEqual(saved, { widgets: ["b", "c"], tabs: ["t1"] });
  assert.deepEqual(updates, [{ id: "v2", patch: { widgets: ["b", "c"], tabs: ["t1"] } }]);
});

test("activa desconocida cae a la primera", async () => {
  const { s, updates } = store({ rows: [row("v1", 0), row("v2", 1)], activeViewId: "borrada" });
  await saveToActiveView(s, ctx, { tabs: ["t2"] });
  assert.equal(updates[0].id, "v1");
});

test("P2022 al leer las vistas devuelve null sin lanzar (esquema sin migrar)", async () => {
  for (const code of ["P2021", "P2022"]) {
    const { s, updates } = store({ listError: { code } });
    assert.equal(await saveToActiveView(s, ctx, { widgets: ["b"] }), null);
    assert.equal(updates.length, 0);
  }
});

test("otros errores se relanzan", async () => {
  const { s } = store({ listError: new Error("boom") });
  await assert.rejects(saveToActiveView(s, ctx, { widgets: ["b"] }), /boom/);
});

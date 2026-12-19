import assert from "node:assert/strict";
import test from "node:test";
import { saveToActiveView } from "./dashboard-layout-write.ts";
import { ViewConflict, type ViewStore } from "./dashboard-views-service.ts";
import { ViewError, type Catalog, type Ctx, type ViewRow } from "./dashboard-views.ts";

const catalog: Catalog = {
  widgetIds: new Set(["a", "b", "c"]),
  tabIds: new Set(["t1", "t2"]),
  defaultWidgets: ["a"],
  defaultTabs: ["t1"],
};
const ctx: Ctx = { userId: "u", orgId: "o", catalog };

type Call = { op: string; userId: string; orgId: string };

function store(opts: {
  rows?: ViewRow[];
  activeViewId?: string | null;
  listError?: unknown;
  legacyError?: unknown;
  updateResult?: () => number | never;
}) {
  const updates: { id: string; patch: Record<string, unknown> }[] = [];
  const calls: Call[] = [];
  const rows = (opts.rows ?? []).map((r) => ({ ...r }));
  const s: ViewStore = {
    transaction: (fn) => fn(s),
    lock: async () => {},
    list: async (userId, orgId) => {
      calls.push({ op: "list", userId, orgId });
      if (opts.listError) throw opts.listError;
      return rows.map((r) => ({ ...r }));
    },
    legacy: async (userId, orgId) => {
      calls.push({ op: "legacy", userId, orgId });
      if (opts.legacyError) throw opts.legacyError;
      return { widgets: ["a"], tabs: ["t1"], activeViewId: opts.activeViewId ?? null };
    },
    activeViewId: async () => opts.activeViewId ?? null,
    insertMany: async () => assert.fail("no debe materializar"),
    update: async (_u, _o, id, patch) => {
      updates.push({ id, patch });
      const changed = opts.updateResult ? opts.updateResult() : 1;
      if (changed > 0) Object.assign(rows.find((r) => r.id === id) ?? {}, patch);
      return changed;
    },
    remove: async () => 0,
    setActive: async () => {},
  };
  return { s, updates, calls };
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

test("PATCH con solo tabs conserva los widgets de la vista activa", async () => {
  const { s, updates } = store({ rows: [row("v1", 0)] });
  const saved = await saveToActiveView(s, ctx, { tabs: ["t2"] });
  assert.deepEqual(updates[0].patch.widgets, ["a"]);
  assert.deepEqual(updates[0].patch.tabs, ["t2"]);
  assert.deepEqual(saved, { widgets: ["a"], tabs: ["t2"] });
});

test("devuelve el diseño ya filtrado y sin duplicados que quedó guardado, no el recibido", async () => {
  const { s, updates } = store({ rows: [row("v1", 0)] });
  const saved = await saveToActiveView(s, ctx, { widgets: ["b", "b", "zz", "c"], tabs: ["t2", "t2"] });
  assert.deepEqual(updates[0].patch, { widgets: ["b", "c"], tabs: ["t2"] });
  assert.deepEqual(saved, { widgets: ["b", "c"], tabs: ["t2"] });
});

test("si la vista desaparece (not-found) cae al diseño antiguo en vez de fallar", async () => {
  const { s } = store({ rows: [row("v1", 0)], updateResult: () => 0 });
  assert.equal(await saveToActiveView(s, ctx, { widgets: ["b"] }), null);
});

test("si hay ViewConflict cae al diseño antiguo en vez de fallar", async () => {
  const { s } = store({
    rows: [row("v1", 0)],
    updateResult: () => {
      throw new ViewConflict();
    },
  });
  assert.equal(await saveToActiveView(s, ctx, { widgets: ["b"] }), null);
});

test("otros ViewError distintos de not-found no se tragan", async () => {
  const { s } = store({
    rows: [row("v1", 0)],
    updateResult: () => {
      throw new ViewError("last");
    },
  });
  await assert.rejects(saveToActiveView(s, ctx, { widgets: ["b"] }), (e: unknown) => e instanceof ViewError && e.code === "last");
});

test("list y legacy se consultan con la persona y la organización del contexto", async () => {
  const { s, calls } = store({ rows: [row("v1", 0)] });
  await saveToActiveView(s, { ...ctx, userId: "uX", orgId: "oX" }, { widgets: ["b"] });
  assert.ok(calls.some((c) => c.op === "list"));
  assert.ok(calls.some((c) => c.op === "legacy"));
  assert.ok(calls.every((c) => c.userId === "uX" && c.orgId === "oX"));
});

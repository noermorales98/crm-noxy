import assert from "node:assert/strict";
import test from "node:test";
import { readViews } from "./dashboard-views-read.ts";
import type { Catalog, Ctx, ViewRow } from "./dashboard-views.ts";

const TABS = ["latest_leads", "upcoming_appointments_list", "pending_tasks_list"];
const WIDGETS = ["tasks_pending", "appointments_upcoming", "followups_overdue", "google_calendar_events", "followups_overdue_list"];
const catalog: Catalog = {
  widgetIds: new Set([...WIDGETS, "pipeline_value", "closing_rate", "revenue_month", "payments_pending", "deals_by_stage", "recent_payments_widget", "campaigns_active", "projects_active", "client_payments_pending", "week_content", "latest_campaigns_widget", "recent_projects_widget", "mine"]),
  tabIds: new Set(TABS),
  defaultWidgets: WIDGETS,
  defaultTabs: TABS,
};
const ctx: Ctx = { userId: "u1", orgId: "o1", catalog };

function code(c: string) {
  return Object.assign(new Error(c), { code: c });
}

type Fake = {
  list: (userId: string, orgId: string) => Promise<ViewRow[]>;
  activeViewId: (userId: string, orgId: string) => Promise<string | null>;
  calls: string[];
  args: { op: string; userId: string; orgId: string }[];
};
function fake(opts: { rows?: ViewRow[]; active?: string | null; listError?: unknown; activeError?: unknown }): Fake {
  const calls: string[] = [];
  const args: Fake["args"] = [];
  return {
    calls,
    args,
    async list(userId, orgId) {
      calls.push("list");
      args.push({ op: "list", userId, orgId });
      if (opts.listError) throw opts.listError;
      return opts.rows ?? [];
    },
    async activeViewId(userId, orgId) {
      calls.push("activeViewId");
      args.push({ op: "activeViewId", userId, orgId });
      if (opts.activeError) throw opts.activeError;
      return opts.active ?? null;
    },
  };
}
const row = (id: string, position: number): ViewRow => ({ id, name: id, preset: null, widgets: ["tasks_pending"], tabs: [], position });

test("AC11: P2022 en list da views null sin lanzar", async () => {
  const r = await readViews(fake({ listError: code("P2022") }), ctx, null);
  assert.equal(r.views, null);
});

test("AC11: P2021 en list da views null sin lanzar", async () => {
  const r = await readViews(fake({ listError: code("P2021") }), ctx, null);
  assert.equal(r.views, null);
});

test("AC11: P2022 en activeViewId también cae a views null", async () => {
  const r = await readViews(fake({ activeError: code("P2022") }), ctx, null);
  assert.equal(r.views, null);
});

test("AC11: P1001 (base caída) en list o activeViewId también da views null", async () => {
  assert.equal((await readViews(fake({ listError: code("P1001") }), ctx, null)).views, null);
  assert.equal((await readViews(fake({ activeError: code("P1001") }), ctx, null)).views, null);
});

test("AC11: un error cualquiera (P2024, genérico) degrada a views null y activeId null", async () => {
  const original = console.error;
  const logged: unknown[][] = [];
  console.error = (...args: unknown[]) => void logged.push(args);
  try {
    for (const error of [code("P2024"), new Error("boom")]) {
      assert.deepEqual(await readViews(fake({ listError: error }), ctx, null), { views: null, activeId: null });
      assert.deepEqual(await readViews(fake({ activeError: error }), ctx, null), { views: null, activeId: null });
    }
  } finally {
    console.error = original;
  }
  assert.equal(logged.length, 4);
  assert.equal(logged[0][0], "[inicio] readViews");
});

test("AC11: esquema ausente o base caída degradan en silencio, sin console.error", async () => {
  const original = console.error;
  let calls = 0;
  console.error = () => void calls++;
  try {
    for (const c of ["P2021", "P2022", "P1001"]) await readViews(fake({ listError: code(c) }), ctx, null);
  } finally {
    console.error = original;
  }
  assert.equal(calls, 0);
});

test("las lecturas usan la persona y la organización del contexto", async () => {
  const f = fake({});
  await readViews(f, { ...ctx, userId: "uX", orgId: "oX" }, null);
  assert.deepEqual(
    [...f.args].sort((a, b) => a.op.localeCompare(b.op)),
    [
      { op: "activeViewId", userId: "uX", orgId: "oX" },
      { op: "list", userId: "uX", orgId: "oX" },
    ],
  );
});

test("AC1: sin filas, tres vistas de partida y Mi día usa el diseño antiguo", async () => {
  const r = await readViews(fake({}), ctx, { widgets: ["mine"], tabs: ["latest_leads"] });
  assert.deepEqual(r.views?.map((v) => v.id), ["preset:mi-dia", "preset:ventas", "preset:contenido"]);
  assert.deepEqual(r.views?.[0].widgets, ["mine"]);
  assert.deepEqual(r.views?.[0].tabs, ["latest_leads"]);
  assert.equal(r.activeId, "preset:mi-dia");
});

test("AC2: sin filas ni diseño antiguo, Mi día usa la partida", async () => {
  const r = await readViews(fake({}), ctx, null);
  assert.deepEqual(r.views?.[0].widgets, WIDGETS);
  assert.deepEqual(r.views?.[0].tabs, TABS);
});

test("AC4: activeViewId válido abre esa vista; inexistente abre la primera", async () => {
  const rows = [row("a", 0), row("b", 1)];
  assert.equal((await readViews(fake({ rows, active: "b" }), ctx, null)).activeId, "b");
  assert.equal((await readViews(fake({ rows, active: "zzz" }), ctx, null)).activeId, "a");
  assert.equal((await readViews(fake({ rows, active: null }), ctx, null)).activeId, "a");
});

test("solo lee: no llama a ninguna escritura", async () => {
  const f = fake({}) as Fake & Record<string, unknown>;
  const guarded = new Proxy(f, {
    get(t, p: string) {
      if (p === "list" || p === "activeViewId" || p === "calls") return t[p];
      throw new Error(`acceso inesperado: ${p}`);
    },
  });
  await readViews(guarded, ctx, null);
  assert.deepEqual([...f.calls].sort(), ["activeViewId", "list"]);
});

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { loadDataset, loadFigures, topWithRest, type DatasetDb } from "./assistant-dataset-loader.ts";
import { DATASET_IDS, DATASETS, type ChartData, type DatasetId, type Viewer } from "./assistant-datasets.ts";

const now = new Date("2026-12-15T18:00:00Z");
const d = (s: string) => new Date(`${s}T18:00:00Z`);
const open = { isWon: false, isLost: false };

/** Los mismos registros en dos organizaciones; los de la ajena llevan números y nombres que se reconocerían al instante. */
function rowsOf(organizationId: string, mark: string, n: number): Record<string, Record<string, unknown>[]> {
  const many = <T,>(row: T) => Array.from({ length: n }, () => ({ organizationId, ...row }));
  const stage = { organizationId, id: `s-${mark}`, name: `Propuesta ${mark}`, order: 1, ...open };
  return {
    stage: [stage],
    deal: [
      ...many({ value: 100, currency: "MXN", stageId: stage.id, stage: open, isArchived: false, wonAt: null, lostAt: null, updatedAt: d("2026-12-01"), quotes: [] }),
      ...many({ value: 500, currency: "MXN", stageId: "w", stage: { isWon: true, isLost: false }, isArchived: false, wonAt: d("2026-12-03"), lostAt: null, updatedAt: d("2026-12-03"), quotes: [] }),
      { organizationId, value: 1, currency: "MXN", stageId: "l", stage: { isWon: false, isLost: true }, isArchived: false, wonAt: null, lostAt: d("2026-12-04"), updatedAt: d("2026-12-04"), quotes: [] },
    ],
    monthlySnapshot: [],
    payment: many({ amount: 250, currency: "MXN", status: "RECIBIDO", receivedAt: d("2026-11-10") }),
    quote: many({ status: "ENVIADA", total: 900, currency: "MXN", splitPayment: false, depositPercent: 0, acceptedAt: null, paidAt: null, depositPaidAt: null, finalPaidAt: null }),
    client: many({ id: `c-${mark}`, isActive: true, listedInClients: true }),
    clientPayment: many({ clientId: `c-${mark}`, amount: 70, currency: "MXN", status: "RECIBIDO", dueDate: d("2026-12-05"), year: 2026, month: 12 }),
    contact: many({ source: `Origen ${mark}`, createdAt: d("2026-12-02") }),
    task: many({ assignedToId: "u1", isCompleted: false, dueDate: d("2026-12-01") }),
    project: many({ name: `Proyecto ${mark}`, tasks: [{ isCompleted: true }, { isCompleted: false }] }),
    appointment: many({ status: "COMPLETED", startTime: d("2026-12-10") }),
    contentItem: many({ publishStatus: "subido", date: d("2026-12-10") }),
    video: many({ title: `Video ${mark}`, platform: "TikTok", views: 10 * n }),
  };
}

type Args = { where?: Record<string, unknown>; by?: string[] };
/** Base de mentira: una consulta sin organización devuelve TODO, como haría la de verdad, y además queda anotada. */
function fakeDb() {
  const mine = rowsOf("org-a", "mía", 2);
  const theirs = rowsOf("org-b", "AJENA", 77);
  const calls: { model: string; org: unknown }[] = [];
  const pick = (model: string, { where = {} }: Args) => {
    const org = model === "stage" ? (where.pipeline as Record<string, unknown> | undefined)?.organizationId : where.organizationId;
    calls.push({ model, org });
    const stage = where.stage as Record<string, boolean> | undefined;
    return [...mine[model], ...theirs[model]].filter((r) => (org === undefined || r.organizationId === org)
      && (!stage || Object.entries(stage).every(([k, v]) => (r.stage as Record<string, boolean>)[k] === v))
      && (where.assignedToId === undefined || r.assignedToId === where.assignedToId));
  };
  const db = new Proxy({}, {
    get: (_, model: string) => ({
      findMany: async (args: Args) => pick(model, args),
      groupBy: async (args: Args) => {
        const groups = new Map<string, Record<string, unknown>[]>();
        for (const r of pick(model, args)) { const k = JSON.stringify(args.by!.map((f) => r[f])); groups.set(k, [...(groups.get(k) ?? []), r]); }
        return [...groups.values()].map((rows) => ({ ...Object.fromEntries(args.by!.map((f) => [f, rows[0][f]])), _count: { _all: rows.length }, _sum: { total: rows.reduce((s, r) => s + Number(r.total ?? 0), 0) } }));
      },
    }),
  }) as unknown as DatasetDb;
  return { db, calls };
}

const owner: Viewer = { role: "OWNER", permissions: null };
const scope = { orgId: "org-a", userId: "u1", timeZone: "America/Cancun", now };
const load = (id: DatasetId) => loadDataset(fakeDb().db, scope, owner, id) as Promise<ChartData>;

test("ninguna serie lee ni enseña datos de otra organización", async () => {
  for (const id of DATASET_IDS) {
    const { db, calls } = fakeDb();
    const data = await loadDataset(db, scope, owner, id);
    assert.ok(data, id);
    assert.ok(calls.length > 0, `${id} no consultó nada`);
    for (const c of calls) assert.equal(c.org, "org-a", `${id}: ${c.model} sin organización`);
    assert.doesNotMatch(JSON.stringify(data), /AJENA|77|org-b/, id);
  }
});

test("la prueba anterior detecta una consulta sin organización", async () => {
  const { db, calls } = fakeDb();
  const rows = await db.video.findMany({ where: { views: { gt: 0 } } });
  assert.equal(calls[0].org, undefined);
  assert.match(JSON.stringify(rows), /AJENA/);
});

test("sin permiso no hay datos ni consultas, y cada quien ve solo su módulo", async () => {
  const none = { crm: false, content: false, kb: false, mail: false, assistant: true };
  const only = (on: object): Viewer => ({ role: "MEMBER", permissions: { ...none, ...on } });
  for (const id of DATASET_IDS) {
    const { db, calls } = fakeDb();
    assert.equal(await loadDataset(db, scope, only({}), id), null, id);
    assert.equal(calls.length, 0, `${id} consultó la base sin permiso`);
  }
  const content = await loadFigures(fakeDb().db, scope, only({ content: true }));
  assert.deepEqual(content.map((f) => f.id), DATASET_IDS.filter((id) => DATASETS[id].module === "content"));
});

test("los números salen de los registros", async () => {
  assert.deepEqual((await load("pipeline_etapas")).points.map((p) => [p.label, p.value]), [["Propuesta mía", 2]]);
  const sales = await load("ventas_mes");
  assert.deepEqual(sales.points.map((p) => p.label), ["jul", "ago", "sep", "oct", "nov", "dic"]);
  assert.equal(sales.points[5].value, 2);
  const rate = await load("tasa_cierre");
  assert.equal(rate.points[5].value, 67);
  assert.equal(rate.points[0].value, null, "un mes sin cierres no es 0 %");
  assert.equal((await load("cobros_mes")).points[4].value, 500);
  assert.equal((await load("tareas_vencimiento")).headline?.value, "2");
  assert.equal((await load("proyectos_avance")).points[0].value, 50);
});

test("cobros en varias monedas no se suman entre sí", async () => {
  const { db } = fakeDb();
  const mixed = new Proxy(db, { get: (t, k) => k === "payment" ? { findMany: async () => [{ amount: 10, currency: "USD", receivedAt: d("2026-12-01") }, { amount: 300, currency: "MXN", receivedAt: d("2026-12-01") }, { amount: 200, currency: "MXN", receivedAt: d("2026-12-02") }] } : Reflect.get(t, k) }) as DatasetDb;
  const data = await loadDataset(mixed, scope, owner, "cobros_mes");
  assert.equal(data?.currency, "MXN");
  assert.equal(data?.points[5].value, 500);
  assert.match(data?.note ?? "", /USD/);
});

test("una serie que falla no tumba las demás", async (t) => {
  t.mock.method(console, "error", () => {});
  const { db } = fakeDb();
  const broken = new Proxy(db, { get: (target, k) => k === "video" ? { findMany: async () => { throw new Error("caída"); } } : Reflect.get(target, k) }) as DatasetDb;
  const ids = (await loadFigures(broken, scope, owner)).map((f) => f.id);
  assert.ok(!ids.includes("videos_vistas"));
  assert.equal(ids.length, DATASET_IDS.length - 1);
});

test("«Otros» junta el resto sin cambiar el total", () => {
  const points = [5, 1, 9, 2, 3].map((value, i) => ({ label: `p${i}`, value }));
  const out = topWithRest(points, 3);
  assert.deepEqual(out.map((p) => p.value), [9, 5, 6]);
  assert.equal(out[2].label, "Otros (3)");
});

test("ni las series ni el contexto del asistente tocan la Bóveda", () => {
  for (const file of ["assistant-dataset-loader.ts", "assistant-context.ts", "ai-context.ts", "ai-context-modules.ts"]) {
    assert.doesNotMatch(readFileSync(new URL(file, import.meta.url), "utf8"), /(prisma|db)\.(vault|credential)|encryptedPassword|smtpPass/i, file);
  }
});

test("un deal perdido sin fecha se avisa: la tasa no puede leerse como 100 % limpio", async () => {
  const { db } = fakeDb();
  const undated = new Proxy(db, { get: (t, k) => k === "deal" ? { findMany: async (a: { where: { stage: Record<string, boolean> } }) => a.where.stage.isLost ? [{ lostAt: null }] : [{ value: 10, currency: "MXN", wonAt: d("2026-12-03"), updatedAt: d("2026-12-03"), quotes: [] }] } : Reflect.get(t, k) }) as DatasetDb;
  const rate = await loadDataset(undated, scope, owner, "tasa_cierre");
  assert.equal(rate?.points[5].value, 100);
  assert.match(rate?.note ?? "", /1 deal perdido no tiene fecha/);
  assert.doesNotMatch((await load("tasa_cierre")).note ?? "", /no tiene/);
});

test("un mes sin ventas no arrastra «$0» como detalle", async () => {
  const sales = await load("ventas_mes");
  assert.equal(sales.points[0].detail, undefined);
  assert.equal(sales.points[5].detail, "$1,000 MXN");
});

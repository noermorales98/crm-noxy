import assert from "node:assert/strict";
import test from "node:test";
import {
  ViewConflict,
  createView,
  deleteView,
  ensureViews,
  renameView,
  restoreView,
  saveLayout,
  setActiveView,
  type ViewStore,
} from "./dashboard-views-service.ts";
import {
  MAX_VIEWS,
  ViewError,
  startingLayout,
  type Catalog,
  type Ctx,
  type DashboardViewDTO,
  type NewRow,
  type ViewRow,
} from "./dashboard-views.ts";

const TABS = ["latest_leads", "upcoming_appointments_list", "pending_tasks_list"];
const WIDGETS = ["tasks_pending", "appointments_upcoming", "followups_overdue", "payments_pending", "recent_activity"];
const allWidgets = new Set<string>([
  ...startingLayout("mi-dia", TABS).widgets,
  ...startingLayout("ventas", TABS).widgets,
  ...startingLayout("contenido", TABS).widgets,
  "extra_a",
  "extra_b",
]);
const catalog: Catalog = {
  widgetIds: allWidgets,
  tabIds: new Set(TABS),
  defaultWidgets: WIDGETS,
  defaultTabs: TABS,
};
const ctx: Ctx = { userId: "u1", orgId: "o1", catalog };

type Stored = ViewRow & { userId: string; orgId: string; nameKey: string };
type Pref = { widgets: unknown; tabs: unknown; activeViewId: string | null };

class MemoryStore implements ViewStore {
  rows: Stored[] = [];
  prefs = new Map<string, Pref>();
  seq = 0;
  /** Simula otra petición que materializa justo antes de nuestra inserción. */
  raceOnce = false;
  /** Registro de llamadas: begin/end de la transacción, lock y list. */
  log: string[] = [];
  lockArgs: { userId: string; orgId: string; fallback: { widgets: string[]; tabs: string[] } }[] = [];
  /** Errores que lanzará insertMany, uno por llamada. */
  insertFailures: unknown[] = [];
  /** Filas que update/remove dicen haber tocado aunque el id exista (simula borrado concurrente). */
  zero = { update: false, remove: false };
  private racer: { userId: string; orgId: string; rows: NewRow[] } | null = null;

  async transaction<T>(fn: (tx: ViewStore) => Promise<T>): Promise<T> {
    this.log.push("begin");
    try {
      return await this.runTransaction(fn);
    } finally {
      this.log.push("end");
    }
  }
  async lock(userId: string, orgId: string, fallback: { widgets: string[]; tabs: string[] }): Promise<void> {
    this.log.push("lock");
    this.lockArgs.push({ userId, orgId, fallback });
  }
  private async runTransaction<T>(fn: (tx: ViewStore) => Promise<T>): Promise<T> {
    const snapshot = { rows: structuredClone(this.rows), prefs: structuredClone([...this.prefs]), seq: this.seq };
    try {
      return await fn(this);
    } catch (error) {
      this.rows = snapshot.rows;
      this.prefs = new Map(snapshot.prefs);
      this.seq = snapshot.seq;
      if (this.racer) {
        const r = this.racer;
        this.racer = null;
        this.add(r.userId, r.orgId, r.rows);
      }
      throw error;
    }
  }
  async list(userId: string, orgId: string): Promise<ViewRow[]> {
    this.log.push("list");
    return this.rows
      .filter((r) => r.userId === userId && r.orgId === orgId)
      .sort((a, b) => a.position - b.position)
      .slice(0, MAX_VIEWS)
      .map(({ id, name, preset, widgets, tabs, position }) => ({ id, name, preset, widgets: [...(widgets as string[])], tabs: [...(tabs as string[])], position }));
  }
  async legacy(userId: string, orgId: string) {
    const p = this.prefs.get(`${userId}:${orgId}`);
    return p ? { ...p } : null;
  }
  async activeViewId(userId: string, orgId: string) {
    return this.prefs.get(`${userId}:${orgId}`)?.activeViewId ?? null;
  }
  private add(userId: string, orgId: string, rows: NewRow[]) {
    for (const r of rows) {
      if (this.rows.some((s) => s.userId === userId && s.orgId === orgId && s.nameKey === r.nameKey)) throw new ViewConflict();
      this.rows.push({ id: `v${++this.seq}`, userId, orgId, ...r });
    }
  }
  async insertMany(userId: string, orgId: string, rows: NewRow[]): Promise<void> {
    if (this.insertFailures.length > 0) throw this.insertFailures.shift();
    if (this.raceOnce) {
      this.raceOnce = false;
      this.racer = { userId, orgId, rows: structuredClone(rows) };
      throw new ViewConflict();
    }
    this.add(userId, orgId, rows);
  }
  async update(userId: string, orgId: string, id: string, patch: Partial<{ name: string; nameKey: string; widgets: string[]; tabs: string[] }>) {
    const row = this.rows.find((r) => r.id === id && r.userId === userId && r.orgId === orgId);
    if (!row || this.zero.update) return 0;
    Object.assign(row, patch);
    return 1;
  }
  async remove(userId: string, orgId: string, id: string) {
    if (this.zero.remove) return 0;
    // En sitio: las transacciones de SerialStore comparten el arreglo por prototipo.
    const index = this.rows.findIndex((r) => r.id === id && r.userId === userId && r.orgId === orgId);
    if (index < 0) return 0;
    this.rows.splice(index, 1);
    return 1;
  }
  async setActive(userId: string, orgId: string, id: string, fallback: { widgets: string[]; tabs: string[] }) {
    const key = `${userId}:${orgId}`;
    const p = this.prefs.get(key);
    if (p) p.activeViewId = id;
    else this.prefs.set(key, { widgets: fallback.widgets, tabs: fallback.tabs, activeViewId: id });
  }
}

const byName = (r: { views: DashboardViewDTO[] }, name: string): DashboardViewDTO => {
  const v = r.views.find((x) => x.name === name);
  assert.ok(v, `no existe la vista ${name}`);
  return v;
};
async function code(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (e) {
    assert.ok(e instanceof ViewError, `se esperaba ViewError, llegó ${String(e)}`);
    return e.code;
  }
  assert.fail("se esperaba un ViewError");
}

test("AC1 ensureViews copia el diseño antiguo a «Mi día» sin pérdida y guarda ids reales", async () => {
  const s = new MemoryStore();
  s.prefs.set("u1:o1", { widgets: ["extra_a", "tasks_pending", "extra_b"], tabs: ["pending_tasks_list"], activeViewId: null });
  const r = await ensureViews(s, ctx);
  assert.deepEqual(r.views.map((v) => v.name), ["Mi día", "Ventas", "Contenido"]);
  const miDia = byName(r, "Mi día");
  assert.deepEqual(miDia.widgets, ["extra_a", "tasks_pending", "extra_b"]);
  assert.deepEqual(miDia.tabs, ["pending_tasks_list"]);
  assert.ok(r.views.every((v) => !v.id.startsWith("preset:")));
  assert.equal(r.activeId, miDia.id);
  assert.equal(s.rows.length, 3);
  assert.equal(s.rows[0].nameKey, "mi dia");
});

test("AC1 ensureViews es idempotente", async () => {
  const s = new MemoryStore();
  const a = await ensureViews(s, ctx);
  const b = await ensureViews(s, ctx);
  assert.equal(s.rows.length, 3);
  assert.deepEqual(a, b);
});

test("ensureViews relee y sigue si una carrera hace fallar insertMany con ViewConflict", async () => {
  const s = new MemoryStore();
  s.raceOnce = true;
  const r = await ensureViews(s, ctx);
  assert.equal(s.rows.length, 3);
  assert.deepEqual(r.views.map((v) => v.name), ["Mi día", "Ventas", "Contenido"]);
});

test("AC2 sin diseño antiguo usa el de partida", async () => {
  const s = new MemoryStore();
  const r = await ensureViews(s, ctx);
  assert.deepEqual(byName(r, "Mi día").widgets, startingLayout("mi-dia", TABS).widgets);
  assert.deepEqual(byName(r, "Ventas").widgets, startingLayout("ventas", TABS).widgets);
  assert.deepEqual(byName(r, "Mi día").tabs, TABS);
});

test("AC3 saveLayout solo cambia la vista pedida y filtra ids fuera del catálogo", async () => {
  const s = new MemoryStore();
  const first = await ensureViews(s, ctx);
  const ventasBefore = byName(first, "Ventas");
  const r = await saveLayout(s, ctx, byName(first, "Mi día").id, { widgets: ["extra_a", "no_existe"], tabs: ["pending_tasks_list", "fantasma"] });
  assert.deepEqual(byName(r, "Mi día").widgets, ["extra_a"]);
  assert.deepEqual(byName(r, "Mi día").tabs, ["pending_tasks_list"]);
  assert.deepEqual(byName(r, "Ventas"), ventasBefore);
});

test("saveLayout acepta preset:<clave> y materializa las vistas", async () => {
  const s = new MemoryStore();
  const r = await saveLayout(s, ctx, "preset:ventas", { widgets: ["extra_b"], tabs: [] });
  assert.equal(s.rows.length, 3);
  assert.deepEqual(byName(r, "Ventas").widgets, ["extra_b"]);
  assert.ok(r.views.every((v) => !v.id.startsWith("preset:")));
});

test("AC4 setActiveView guarda y crea la preferencia si no existía", async () => {
  const s = new MemoryStore();
  const first = await ensureViews(s, ctx);
  assert.equal(s.prefs.size, 0);
  const ventas = byName(first, "Ventas");
  const r = await setActiveView(s, ctx, ventas.id);
  assert.equal(r.activeId, ventas.id);
  const pref = s.prefs.get("u1:o1");
  assert.equal(pref?.activeViewId, ventas.id);
  assert.deepEqual(pref?.widgets, WIDGETS);
  assert.deepEqual(pref?.tabs, TABS);
  const again = await ensureViews(s, ctx);
  assert.equal(again.activeId, ventas.id);
});

test("setActiveView con id de partida devuelve el id real", async () => {
  const s = new MemoryStore();
  const r = await setActiveView(s, ctx, "preset:contenido");
  assert.equal(r.activeId, byName(r, "Contenido").id);
});

test("AC5 borrar la última vista da last", async () => {
  const s = new MemoryStore();
  let r = await ensureViews(s, ctx);
  r = await deleteView(s, ctx, byName(r, "Ventas").id);
  r = await deleteView(s, ctx, byName(r, "Contenido").id);
  assert.equal(r.views.length, 1);
  assert.equal(await code(deleteView(s, ctx, r.views[0].id)), "last");
  assert.equal(s.rows.length, 1);
});

test("AC6 con 8 vistas crear da limit", async () => {
  const s = new MemoryStore();
  await ensureViews(s, ctx);
  for (let i = 0; i < MAX_VIEWS - 3; i++) await createView(s, ctx, { name: `Extra ${i}`, from: "empty" });
  assert.equal(s.rows.length, MAX_VIEWS);
  assert.equal(await code(createView(s, ctx, { name: "Una más", from: "empty" })), "limit");
  assert.equal(s.rows.length, MAX_VIEWS);
});

test("AC7 crear desde Ventas copia sin compartir arrays; empty da [] y []", async () => {
  const s = new MemoryStore();
  const r = await createView(s, ctx, { name: "Mi ventas", from: "ventas" });
  const nueva = byName(r, "Mi ventas");
  assert.equal(nueva.preset, null);
  assert.deepEqual(nueva.widgets, startingLayout("ventas", TABS).widgets);
  const stored = s.rows.find((x) => x.id === nueva.id);
  const ventas = s.rows.find((x) => x.preset === "ventas");
  assert.notEqual(stored?.widgets, ventas?.widgets);
  (stored?.widgets as string[]).push("extra_a");
  assert.ok(!(ventas?.widgets as string[]).includes("extra_a"));
  const vacia = byName(await createView(s, ctx, { name: "Vacía", from: "empty" }), "Vacía");
  assert.deepEqual(vacia.widgets, []);
  assert.deepEqual(vacia.tabs, []);
});

test("AC8 AC12 AC13 nombre duplicado al crear y al renombrar, ignorando mayúsculas y espacios", async () => {
  const s = new MemoryStore();
  const first = await ensureViews(s, ctx);
  const contenido = byName(first, "Contenido");
  assert.equal(await code(renameView(s, ctx, contenido.id, "ventas")), "name");
  assert.equal(await code(renameView(s, ctx, contenido.id, " Ventas ")), "name");
  assert.equal(await code(renameView(s, ctx, contenido.id, "Mi dia")), "name");
  assert.equal(await code(createView(s, ctx, { name: "VENTAS", from: "empty" })), "name");
  assert.equal(await code(createView(s, ctx, { name: "   ", from: "empty" })), "name");
  const ok = await renameView(s, ctx, contenido.id, "  Contenido  ");
  assert.equal(byName(ok, "Contenido").id, contenido.id);
  const renamed = await renameView(s, ctx, contenido.id, "Redes");
  assert.equal(byName(renamed, "Redes").preset, "contenido");
});

test("el motivo del error de nombre viaja en el mensaje", async () => {
  const s = new MemoryStore();
  await ensureViews(s, ctx);
  await assert.rejects(createView(s, ctx, { name: "ventas", from: "empty" }), (e: unknown) => e instanceof ViewError && e.message === "duplicate");
  await assert.rejects(createView(s, ctx, { name: "x".repeat(31), from: "empty" }), (e: unknown) => e instanceof ViewError && e.message === "too-long");
});

test("AC9 restoreView devuelve la de partida a su diseño sin tocar otras y falla en una propia", async () => {
  const s = new MemoryStore();
  const first = await ensureViews(s, ctx);
  const ventas = byName(first, "Ventas");
  const miDia = byName(first, "Mi día");
  await saveLayout(s, ctx, ventas.id, { widgets: ["extra_a"], tabs: [] });
  await saveLayout(s, ctx, miDia.id, { widgets: ["extra_b"], tabs: [] });
  const r = await restoreView(s, ctx, ventas.id);
  assert.deepEqual(byName(r, "Ventas").widgets, startingLayout("ventas", TABS).widgets);
  assert.deepEqual(byName(r, "Ventas").tabs, TABS);
  assert.deepEqual(byName(r, "Mi día").widgets, ["extra_b"]);
  const propia = byName(await createView(s, ctx, { name: "Propia", from: "empty" }), "Propia");
  assert.equal(await code(restoreView(s, ctx, propia.id)), "not-restorable");
});

test("AC14 tras borrar una de partida, crear con su nombre da una vista normal con preset null", async () => {
  const s = new MemoryStore();
  const first = await ensureViews(s, ctx);
  await deleteView(s, ctx, byName(first, "Ventas").id);
  const r = await createView(s, ctx, { name: "Ventas", from: "empty" });
  assert.equal(byName(r, "Ventas").preset, null);
  assert.equal(await code(restoreView(s, ctx, byName(r, "Ventas").id)), "not-restorable");
});

test("negativa: un id de otra persona u otra organización da not-found y no modifica nada", async () => {
  const s = new MemoryStore();
  const other = await ensureViews(s, { ...ctx, userId: "u2" });
  const otherOrg = await ensureViews(s, { ...ctx, orgId: "o2" });
  await ensureViews(s, ctx);
  const snapshot = structuredClone(s.rows);
  const prefs = structuredClone([...s.prefs]);
  for (const foreign of [other.views[0].id, otherOrg.views[0].id, "no-existe", "preset:otra"]) {
    assert.equal(await code(saveLayout(s, ctx, foreign, { widgets: ["extra_a"], tabs: [] })), "not-found");
    assert.equal(await code(renameView(s, ctx, foreign, "Hack")), "not-found");
    assert.equal(await code(deleteView(s, ctx, foreign)), "not-found");
    assert.equal(await code(restoreView(s, ctx, foreign)), "not-found");
    assert.equal(await code(setActiveView(s, ctx, foreign)), "not-found");
  }
  assert.deepEqual(s.rows, snapshot);
  assert.deepEqual([...s.prefs], prefs);
});

test("borrar la activa cambia el activeId a la anterior; borrar la primera activa pasa a la siguiente", async () => {
  const s = new MemoryStore();
  const first = await ensureViews(s, ctx);
  const [miDia, ventas, contenido] = first.views;
  await setActiveView(s, ctx, contenido.id);
  let r = await deleteView(s, ctx, contenido.id);
  assert.equal(r.activeId, ventas.id);
  assert.equal(s.prefs.get("u1:o1")?.activeViewId, ventas.id);
  await setActiveView(s, ctx, miDia.id);
  r = await deleteView(s, ctx, miDia.id);
  assert.equal(r.activeId, ventas.id);
});

test("borrar una no activa no cambia la activa", async () => {
  const s = new MemoryStore();
  const first = await ensureViews(s, ctx);
  await setActiveView(s, ctx, first.views[1].id);
  const r = await deleteView(s, ctx, first.views[2].id);
  assert.equal(r.activeId, first.views[1].id);
});

test("ensureViews no escribe nada de otra persona al materializar", async () => {
  const s = new MemoryStore();
  await ensureViews(s, ctx);
  assert.ok(s.rows.every((r) => r.userId === "u1" && r.orgId === "o1"));
});

test("A lock es lo primero dentro de la transacción y va antes de list, con la persona y el diseño de respaldo", async () => {
  for (const run of [
    (s: MemoryStore) => ensureViews(s, ctx),
    (s: MemoryStore) => createView(s, ctx, { name: "Hola", from: "empty" }),
  ]) {
    const s = new MemoryStore();
    await run(s);
    assert.deepEqual(s.log.slice(0, 3), ["begin", "lock", "list"]);
    assert.ok(s.log.indexOf("lock") < s.log.indexOf("list"));
    assert.equal(s.log.filter((e) => e === "lock").length, 1);
    assert.equal(s.log.at(-1), "end");
    assert.deepEqual(s.lockArgs, [{ userId: "u1", orgId: "o1", fallback: { widgets: WIDGETS, tabs: TABS } }]);
  }
});

test("A un reintento por ViewConflict vuelve a bloquear antes de releer", async () => {
  const s = new MemoryStore();
  s.insertFailures.push(new ViewConflict());
  await ensureViews(s, ctx);
  const begins = s.log.reduce<number[]>((acc, e, i) => (e === "begin" ? [...acc, i] : acc), []);
  assert.equal(begins.length, 2);
  for (const b of begins) assert.deepEqual(s.log.slice(b, b + 3), ["begin", "lock", "list"]);
});

/** Almacén que serializa con una cola de promesas: lock espera a que termine la transacción que lo tenía. */
class SerialStore extends MemoryStore {
  private queue = { tail: Promise.resolve() };
  private release: (() => void) | null = null;
  async transaction<T>(fn: (tx: ViewStore) => Promise<T>): Promise<T> {
    const tx = Object.create(this) as SerialStore;
    tx.release = null;
    try {
      return await fn(tx);
    } finally {
      tx.finish();
    }
  }
  private finish(): void {
    this.release?.();
  }
  async lock(): Promise<void> {
    const prev = this.queue.tail;
    this.queue.tail = new Promise<void>((resolve) => {
      this.release = resolve;
    });
    await prev;
  }
}

test("A dos createView concurrentes con 7 vistas no pasan de 8", async () => {
  const s = new SerialStore();
  await ensureViews(s, ctx);
  for (let i = 0; i < MAX_VIEWS - 1 - 3; i++) await createView(s, ctx, { name: `Extra ${i}`, from: "empty" });
  assert.equal(s.rows.length, MAX_VIEWS - 1);
  const results = await Promise.allSettled([
    createView(s, ctx, { name: "Uno", from: "empty" }),
    createView(s, ctx, { name: "Dos", from: "empty" }),
  ]);
  assert.equal(s.rows.length, MAX_VIEWS);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  const rejected = results.find((r) => r.status === "rejected");
  assert.ok(rejected && rejected.status === "rejected" && rejected.reason instanceof ViewError && rejected.reason.code === "limit");
});

test("A dos deleteView concurrentes de las dos últimas no dejan cero vistas", async () => {
  const s = new SerialStore();
  const first = await ensureViews(s, ctx);
  await deleteView(s, ctx, first.views[2].id);
  const [a, b] = await Promise.allSettled([deleteView(s, ctx, first.views[0].id), deleteView(s, ctx, first.views[1].id)]);
  assert.equal(s.rows.length, 1);
  assert.equal([a, b].filter((r) => r.status === "fulfilled").length, 1);
});

test("borrar una no activa cuyo vecino tampoco es la activa no escribe preferencia ni cambia la activa", async () => {
  const s = new MemoryStore();
  const first = await ensureViews(s, ctx);
  const r = await deleteView(s, ctx, byName(first, "Contenido").id);
  assert.equal(s.prefs.size, 0);
  assert.equal(r.activeId, byName(first, "Mi día").id);
  assert.equal(r.views.length, 2);
});

test("restoreView devuelve cada de partida a SU diseño y no toca las otras", async () => {
  for (const [name, preset] of [["Mi día", "mi-dia"], ["Contenido", "contenido"], ["Ventas", "ventas"]] as const) {
    const s = new MemoryStore();
    const first = await ensureViews(s, ctx);
    for (const v of first.views) await saveLayout(s, ctx, v.id, { widgets: ["extra_a"], tabs: [] });
    const r = await restoreView(s, ctx, byName(first, name).id);
    assert.deepEqual(byName(r, name).widgets, startingLayout(preset, TABS).widgets);
    assert.deepEqual(byName(r, name).tabs, TABS);
    for (const other of r.views.filter((v) => v.name !== name)) {
      assert.deepEqual(other.widgets, ["extra_a"]);
      assert.deepEqual(other.tabs, []);
    }
  }
});

test("saveLayout persiste en las filas la lista filtrada y sin duplicados", async () => {
  const s = new MemoryStore();
  const first = await ensureViews(s, ctx);
  const id = byName(first, "Mi día").id;
  await saveLayout(s, ctx, id, { widgets: ["extra_a", "extra_a", "nope"], tabs: ["zz"] });
  const stored = s.rows.find((r) => r.id === id);
  assert.deepEqual(stored?.widgets, ["extra_a"]);
  assert.deepEqual(stored?.tabs, []);
});

test("si update o remove tocan 0 filas para un id que se vio, rename, restore, save y delete dan not-found", async () => {
  const s = new MemoryStore();
  const first = await ensureViews(s, ctx);
  const ventas = byName(first, "Ventas").id;
  s.zero.update = true;
  assert.equal(await code(renameView(s, ctx, ventas, "Otro")), "not-found");
  assert.equal(await code(restoreView(s, ctx, ventas)), "not-found");
  assert.equal(await code(saveLayout(s, ctx, ventas, { widgets: ["extra_a"], tabs: [] })), "not-found");
  s.zero.update = false;
  s.zero.remove = true;
  assert.equal(await code(deleteView(s, ctx, ventas)), "not-found");
  assert.equal(s.rows.length, 3);
});

test("createView deja la vista nueva al final con position = max + 1", async () => {
  const s = new MemoryStore();
  await ensureViews(s, ctx);
  await createView(s, ctx, { name: "Hola", from: "empty" });
  const r = await createView(s, ctx, { name: "Otra", from: "empty" });
  assert.deepEqual(r.views.map((v) => v.name), ["Mi día", "Ventas", "Contenido", "Hola", "Otra"]);
  assert.deepEqual(r.views.map((v) => v.position), [0, 1, 2, 3, 4]);
  assert.deepEqual(s.rows.map((x) => x.position), [0, 1, 2, 3, 4]);
});

test("createView con huecos en las posiciones usa max + 1", async () => {
  const s = new MemoryStore();
  const first = await ensureViews(s, ctx);
  await deleteView(s, ctx, byName(first, "Ventas").id);
  const r = await createView(s, ctx, { name: "Hola", from: "empty" });
  assert.equal(byName(r, "Hola").position, 3);
});

test("createView recorta el nombre y lo guarda recortado en la fila", async () => {
  const s = new MemoryStore();
  await ensureViews(s, ctx);
  await createView(s, ctx, { name: " Hola ", from: "empty" });
  const stored = s.rows.find((r) => r.preset === null);
  assert.equal(stored?.name, "Hola");
  assert.equal(stored?.nameKey, "hola");
});

test("un error que no es ViewConflict se propaga sin reintento", async () => {
  const s = new MemoryStore();
  s.insertFailures.push(new Error("boom"));
  await assert.rejects(ensureViews(s, ctx), /boom/);
  assert.equal(s.log.filter((e) => e === "begin").length, 1);
});

test("dos ViewConflict seguidos rechazan con ViewConflict tras un solo reintento", async () => {
  const s = new MemoryStore();
  s.insertFailures.push(new ViewConflict(), new ViewConflict());
  await assert.rejects(ensureViews(s, ctx), (e: unknown) => e instanceof ViewConflict);
  assert.equal(s.log.filter((e) => e === "begin").length, 2);
});

// F10: «Copia de la vista actual».
test("F10 crear con copyOf clona widgets y pestañas de esa vista, sin compartir arrays", async () => {
  const s = new MemoryStore();
  const base = byName(await createView(s, ctx, { name: "Base", from: "ventas" }), "Base");
  const r = await createView(s, ctx, { name: "Copia de Base", from: "empty", copyOf: base.id });
  const copia = byName(r, "Copia de Base");
  assert.deepEqual(copia.widgets, base.widgets);
  assert.deepEqual(copia.tabs, base.tabs);
  assert.equal(copia.preset, null);
  const a = s.rows.find((x) => x.id === base.id);
  const b = s.rows.find((x) => x.id === copia.id);
  assert.notEqual(a?.widgets, b?.widgets);
  assert.notEqual(a?.tabs, b?.tabs);
});
test("F10 copyOf admite una vista de partida aún sin guardar (preset:...)", async () => {
  const s = new MemoryStore();
  const r = await createView(s, ctx, { name: "Mi copia", from: "empty", copyOf: "preset:ventas" });
  assert.deepEqual(byName(r, "Mi copia").widgets, startingLayout("ventas", TABS).widgets);
});
test("F10 copyOf desconocido da not-found y no crea nada", async () => {
  const s = new MemoryStore();
  await ensureViews(s, ctx);
  const antes = s.rows.length;
  assert.equal(await code(createView(s, ctx, { name: "Copia", from: "empty", copyOf: "no-existe" })), "not-found");
  assert.equal(s.rows.length, antes);
});
test("F10 copiar respeta el límite y el nombre repetido", async () => {
  const s = new MemoryStore();
  const r = await ensureViews(s, ctx);
  assert.equal(await code(createView(s, ctx, { name: "Ventas", from: "empty", copyOf: byName(r, "Ventas").id })), "name");
  for (let i = 0; i < MAX_VIEWS - 3; i++) await createView(s, ctx, { name: `Extra ${i}`, from: "empty" });
  assert.equal(await code(createView(s, ctx, { name: "Una más", from: "empty", copyOf: byName(r, "Ventas").id })), "limit");
});

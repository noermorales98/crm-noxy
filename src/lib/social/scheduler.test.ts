import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error node --test carga el .ts directo
import { Scheduler } from "./scheduler.ts";

const NOW = new Date("2026-12-03T12:00:00Z");
type P = { orgId: string; postId: string; status: string; at: Date; touched: Date };

function setup(posts: P[], over: { publishBody?: (id: string) => Record<string, unknown>; publishThrows?: string; budgetMs?: number; clock?: () => Date } = {}) {
  const published: string[] = [];
  const db = {
    async dueScheduled(now: Date, staleBefore: Date, limit: number) {
      return posts
        .filter((p) => (p.status === "SCHEDULED" && p.at <= now) || (p.status === "PUBLISHING" && p.touched < staleBefore))
        .slice(0, limit)
        .map((p) => ({ orgId: p.orgId, postId: p.postId, stuck: p.status === "PUBLISHING" }));
    },
    async claimDue(_o: string, id: string, now: Date) {
      const p = posts.find((x) => x.postId === id);
      if (!p || p.status !== "SCHEDULED" || p.at > now) return false;
      p.status = "PUBLISHING"; p.touched = now; return true;
    },
  };
  const publisher = {
    async publish(_o: string, id: string) {
      if (over.publishThrows === id) throw new Error("bd");
      published.push(id);
      const p = posts.find((x) => x.postId === id)!;
      p.status = "PUBLISHED"; p.touched = NOW;
      return { status: 200, body: over.publishBody ? over.publishBody(id) : { status: "PUBLISHED" } };
    },
  };
  const errors: string[] = [];
  const s = new Scheduler({ db, publisher, now: over.clock ?? (() => NOW), budgetMs: over.budgetMs, batchSize: 2, onError: (w: string) => errors.push(w) });
  return { s, published, errors, posts };
}
const P = (id: string, status: string, at: Date, touched: Date = new Date(0)): P => ({ orgId: "o1", postId: id, status, at, touched });
const PAST = new Date(NOW.getTime() - 60_000);
const FUTURE = new Date(NOW.getTime() + 60_000);

test("publica los vencidos y deja intactos los que aún no tocan", async () => {
  const { s, published } = setup([P("a", "SCHEDULED", PAST), P("b", "SCHEDULED", FUTURE)]);
  const r = await s.runDue();
  assert.deepEqual(published, ["a"]);
  assert.equal(r.published, 1);
  assert.equal(r.remaining, false);
});

test("dos ejecuciones a la vez publican cada post una sola vez", async () => {
  const { s, published } = setup([P("a", "SCHEDULED", PAST), P("b", "SCHEDULED", PAST)]);
  await Promise.all([s.runDue(), s.runDue()]);
  assert.deepEqual(published.sort(), ["a", "b"]);
});

test("recupera un post que quedó en PUBLISHING hace más de 5 minutos, no uno reciente", async () => {
  const old = new Date(NOW.getTime() - 10 * 60_000);
  const recent = new Date(NOW.getTime() - 60_000);
  const { s, published } = setup([P("viejo", "PUBLISHING", PAST, old), P("reciente", "PUBLISHING", PAST, recent)]);
  await s.runDue();
  assert.deepEqual(published, ["viejo"]);
});

test("procesa por lotes todos los vencidos (más que un lote)", async () => {
  const { s, published } = setup([P("a", "SCHEDULED", PAST), P("b", "SCHEDULED", PAST), P("c", "SCHEDULED", PAST), P("d", "SCHEDULED", PAST), P("e", "SCHEDULED", PAST)]);
  const r = await s.runDue();
  assert.equal(published.length, 5);
  assert.equal(r.due, 5);
});

test("un fallo en un post no impide los demás y se cuenta", async () => {
  const { s, published, errors } = setup([P("a", "SCHEDULED", PAST), P("b", "SCHEDULED", PAST)], { publishThrows: "a" });
  const r = await s.runDue();
  assert.deepEqual(published, ["b"]);
  assert.equal(r.failed, 1);
  assert.equal(errors.length, 1);
});

test("un post que termina FAILED o PARTIAL cuenta como fallido, no como publicado", async () => {
  const { s } = setup([P("a", "SCHEDULED", PAST)], { publishBody: () => ({ status: "PARTIAL" }) });
  const r = await s.runDue();
  assert.equal(r.published, 0);
  assert.equal(r.failed, 1);
});

test("presupuesto de tiempo: al agotarse para y avisa que quedan pendientes (sin perder ninguno)", async () => {
  let t = NOW.getTime();
  const clock = () => new Date((t += 20_000)); // cada lectura del reloj avanza 20 s
  const { s, published } = setup([P("a", "SCHEDULED", PAST), P("b", "SCHEDULED", PAST), P("c", "SCHEDULED", PAST)], { budgetMs: 45_000, clock });
  const r = await s.runDue();
  assert.ok(published.length < 3);
  assert.equal(r.remaining, true);
});

test("un post que sigue atascado tras publicarlo no se repite en la misma ejecución", async () => {
  const calls: string[] = [];
  const posts = [{ orgId: "o1", postId: "z", stuck: true }];
  const s = new Scheduler({
    db: { async dueScheduled() { return posts; }, async claimDue() { return true; } },
    publisher: { async publish(_o: string, id: string) { calls.push(id); return { status: 200, body: { status: "FAILED" } }; } },
    now: () => NOW,
  });
  const r = await s.runDue();
  assert.deepEqual(calls, ["z"]);
  assert.equal(r.failed, 1);
});

test("si otra ejecución gana el reclamo, ese post no cuenta como vencido de esta", async () => {
  const posts = [P("a", "SCHEDULED", PAST)];
  const base = setup(posts);
  void base;
  const s = new Scheduler({
    db: { async dueScheduled() { return [{ orgId: "o1", postId: "a", stuck: false }]; }, async claimDue() { return false; } },
    publisher: { async publish() { throw new Error("no debe publicar"); } },
    now: () => NOW,
  });
  const r = await s.runDue();
  assert.equal(r.due, 0);
  assert.equal(r.published + r.failed, 0);
});

test("si tras 50 rondas siguen apareciendo vencidos, avisa que quedan pendientes", async () => {
  let n = 0;
  const s = new Scheduler({
    db: { async dueScheduled() { return [{ orgId: "o1", postId: `p${n++}`, stuck: false }]; }, async claimDue() { return true; } },
    publisher: { async publish() { return { status: 200, body: { status: "PUBLISHED" } }; } },
    now: () => NOW,
    batchSize: 1,
  });
  const r = await s.runDue();
  assert.equal(r.remaining, true);
  assert.equal(r.published, 50);
});

test("por defecto empieza posts nuevos solo durante los primeros 12 s (la función termina en 60 s)", async () => {
  let t = NOW.getTime();
  const calls: string[] = [];
  const s = new Scheduler({
    db: { async dueScheduled() { return [{ orgId: "o1", postId: "a", stuck: false }, { orgId: "o1", postId: "b", stuck: false }]; }, async claimDue() { return true; } },
    publisher: { async publish(_o: string, id: string) { calls.push(id); t += 13_000; return { status: 200, body: { status: "PUBLISHED" } }; } },
    now: () => new Date(t),
  });
  const r = await s.runDue();
  assert.deepEqual(calls, ["a"]);
  assert.equal(r.remaining, true);
});

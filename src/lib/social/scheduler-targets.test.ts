import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error node --test carga el .ts directo
import { Scheduler } from "./scheduler.ts";

const NOW = new Date("2026-12-04T12:00:00Z");
type Due = { orgId: string; postId: string; targetId: string; kind: "PROCESS" | "RETRY" | "REAP" };

function setup(o: { targets?: Due[]; scheduled?: { orgId: string; postId: string; stuck: boolean }[]; budgetMs?: number; step?: () => void; boom?: string } = {}) {
  const log: string[] = [];
  const scheduled = [...(o.scheduled ?? [])];
  const targets = [...(o.targets ?? [])];
  const db = {
    async dueScheduled() { return scheduled.splice(0); },
    async claimDue() { return true; },
    async dueTargets(_now: Date, _stale: Date, limit: number) { return targets.splice(0, limit); },
  };
  const publisher = {
    async publish(_o: string, id: string) { log.push(`publish:${id}`); o.step?.(); return { status: 200, body: { status: "PUBLISHED" } }; },
    async continueTarget(_o: string, _p: string, id: string) { log.push(`continue:${id}`); o.step?.(); if (o.boom === id) throw new Error("bd"); return { status: 200, body: { status: id.startsWith("fin") ? "PUBLISHED" : "PROCESSING" } }; },
    async runDueTarget(_o: string, _p: string, id: string) { log.push(`retry:${id}`); o.step?.(); return { status: 200, body: { status: "FAILED" } }; },
    async reapStale(org: string) { log.push(`reap:${org}`); return 1; },
  };
  const errors: string[] = [];
  const clock = { t: NOW.getTime() };
  const s = new Scheduler({ db, publisher, now: () => new Date(clock.t), budgetMs: o.budgetMs, batchSize: 10, onError: (w: string) => errors.push(w) });
  return { s, log, errors, clock };
}
const D = (kind: Due["kind"], targetId: string, orgId = "o1"): Due => ({ orgId, postId: "p-" + targetId, targetId, kind });

test("consulta los videos en proceso y reintenta los fallos pasajeros cuya espera ya se cumplió", async () => {
  const { s, log } = setup({ targets: [D("PROCESS", "t1"), D("RETRY", "t2")] });
  const r = await s.runDue();
  assert.deepEqual(log, ["continue:t1", "retry:t2"]);
  assert.equal(r.processing, 1);
  assert.equal(r.retried, 1);
  assert.equal(r.remaining, false);
});

test("lo que termina al consultar cuenta como publicado", async () => {
  const { s } = setup({ targets: [D("PROCESS", "fin1")] });
  const r = await s.runDue();
  assert.equal(r.published, 1);
});

test("primero lo que ya está en la red (barato) y después lo programado", async () => {
  const { s, log } = setup({ targets: [D("PROCESS", "t1")], scheduled: [{ orgId: "o1", postId: "a", stuck: false }] });
  await s.runDue();
  assert.deepEqual(log, ["continue:t1", "publish:a"]);
});

test("un destino atascado en «tomado» se revisa una sola vez por organización", async () => {
  const { s, log } = setup({ targets: [D("REAP", "t1"), D("REAP", "t2"), D("REAP", "t3", "o2")] });
  await s.runDue();
  assert.deepEqual(log, ["reap:o1", "reap:o2"]);
});

test("un error en un destino no impide atender a los demás y se reporta sin datos", async () => {
  const { s, log, errors } = setup({ targets: [D("PROCESS", "malo"), D("PROCESS", "t2")], boom: "malo" });
  const r = await s.runDue();
  assert.deepEqual(log, ["continue:malo", "continue:t2"]);
  assert.deepEqual(errors, ["continue"]);
  assert.equal(r.failed, 1);
});

test("el presupuesto de tiempo corta y avisa que queda trabajo para la siguiente llamada", async () => {
  const h: { clock?: { t: number } } = {};
  const { s, log, clock } = setup({ targets: [D("PROCESS", "t1"), D("PROCESS", "t2"), D("PROCESS", "t3")], budgetMs: 12_000, step: () => { if (h.clock) h.clock.t += 13_000; } });
  h.clock = clock;
  const r = await s.runDue();
  assert.deepEqual(log, ["continue:t1"]);
  assert.equal(r.remaining, true);
});

test("sin nada vencido responde en ceros", async () => {
  const { s } = setup();
  assert.deepEqual(await s.runDue(), { due: 0, published: 0, failed: 0, remaining: false, processing: 0, retried: 0 });
});

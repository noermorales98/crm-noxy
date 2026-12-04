import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error node --test carga el .ts directo
import { DailyJobs } from "./daily-jobs.ts";

const T0 = new Date("2026-12-10T12:00:00Z");
const DAY = 86_400_000;

function setup(jobs: { name: string; run: () => Promise<Record<string, unknown> & { remaining?: boolean }> }[], gate0: Record<string, Date> = {}) {
  const state: Record<string, Date> = { ...gate0 };
  const claims: string[] = [];
  const releases: { name: string; previous: Date | null }[] = [];
  const errors: string[] = [];
  let clock = T0;
  const gate = {
    async claim(name: string, now: Date, minGapMs: number) {
      claims.push(name);
      const last = state[name] ?? null;
      if (last && now.getTime() - last.getTime() < minGapMs) return null;
      state[name] = now;
      return { previous: last };
    },
    async release(name: string, previous: Date | null) {
      releases.push({ name, previous });
      if (previous) state[name] = previous;
      else delete state[name];
    },
  };
  const d = new DailyJobs({ gate, jobs, now: () => clock, onError: (w: string) => errors.push(w) });
  return { d, state, claims, releases, errors, advance: (ms: number) => { clock = new Date(clock.getTime() + ms); } };
}
const ok = (name: string, calls: string[], extra: Record<string, unknown> = {}) => ({ name, run: async () => { calls.push(name); return { done: 1, ...extra }; } });

test("la primera vez corre cada tarea y devuelve su resultado", async () => {
  const calls: string[] = [];
  const { d } = setup([ok("access", calls), ok("reconcile", calls)]);
  const r = await d.runIfDue();
  assert.deepEqual(calls, ["access", "reconcile"]);
  assert.deepEqual(r, { access: { done: 1 }, reconcile: { done: 1 } });
});

test("antes de 24 h no vuelve a correr; pasadas 24 h sí", async () => {
  const calls: string[] = [];
  const { d, advance } = setup([ok("access", calls)]);
  await d.runIfDue();
  advance(5 * 60_000);
  assert.deepEqual(await d.runIfDue(), { access: "skipped" });
  advance(DAY);
  await d.runIfDue();
  assert.deepEqual(calls, ["access", "access"]);
});

test("dos llamadas a la vez: solo una corre la tarea", async () => {
  const calls: string[] = [];
  const { d } = setup([ok("access", calls)]);
  await Promise.all([d.runIfDue(), d.runIfDue()]);
  assert.deepEqual(calls, ["access"]);
});

test("si la tarea quedó a medias (remaining) se libera la marca para continuar en la siguiente llamada", async () => {
  const calls: string[] = [];
  const { d, releases, state } = setup([ok("access", calls, { remaining: true })]);
  await d.runIfDue();
  assert.deepEqual(releases, [{ name: "access", previous: null }]);
  assert.equal(state.access, undefined);
  await d.runIfDue();
  assert.equal(calls.length, 2);
});

test("si una tarea falla se libera su marca, se reporta y las demás siguen", async () => {
  const calls: string[] = [];
  const bad = { name: "access", run: async (): Promise<Record<string, unknown>> => { throw new Error("detalle interno"); } };
  const { d, releases, errors } = setup([bad, ok("reconcile", calls)]);
  const r = await d.runIfDue();
  assert.deepEqual(r.access, { error: true });
  assert.deepEqual(calls, ["reconcile"]);
  assert.deepEqual(releases.map((x) => x.name), ["access"]);
  assert.deepEqual(errors, ["access"]);
  assert.ok(!JSON.stringify(r).includes("detalle"));
});

test("falta de configuración (SocialConfigError) se informa por nombre sin ruido y se libera la marca", async () => {
  const cfg = Object.assign(new Error("Falta configurar: META_APP_ID."), { name: "SocialConfigError", missing: ["META_APP_ID"] });
  const { d, releases, errors } = setup([{ name: "access", run: async () => { throw cfg; } }]);
  const r = await d.runIfDue();
  assert.deepEqual(r.access, { skipped: "config", missing: ["META_APP_ID"] });
  assert.equal(releases.length, 1);
  assert.deepEqual(errors, []);
});

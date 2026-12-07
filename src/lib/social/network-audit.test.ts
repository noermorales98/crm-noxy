import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error node --test carga el .ts directo
import { NetworkAudit } from "./network-audit.ts";

type Acc = { id: string; orgId: string; network: string; name: string };

function setup(accounts: Acc[], limit?: number) {
  const entries: { orgId: string; event: string; data: { targetId?: string; detail: Record<string, unknown> } }[] = [];
  const db = {
    async unsupportedAccounts(afterId: string | null, take: number) {
      return accounts.filter((a) => afterId === null || a.id > afterId).sort((a, b) => a.id.localeCompare(b.id)).slice(0, take);
    },
    async auditedAccountIds(orgId: string, ids: string[]) {
      return entries.filter((e) => e.orgId === orgId && e.event === "NETWORK_UNAVAILABLE" && ids.includes(e.data.targetId ?? "")).map((e) => e.data.targetId as string);
    },
  };
  const audit = async (orgId: string, event: string, data: { targetId?: string; detail: Record<string, unknown> }) => { entries.push({ orgId, event, data }); };
  return { job: new NetworkAudit({ db: db as never, audit: audit as never, limit, onError: () => {} }), entries };
}
const a = (id: string, org = "o1", network = "TIKTOK"): Acc => ({ id, orgId: org, network, name: `cuenta ${id}` });

test("tres pasadas sobre la misma cuenta dejan una sola entrada; una cuenta nueva suma una", async () => {
  const accounts = [a("a1")];
  const { job, entries } = setup(accounts);
  for (let i = 0; i < 3; i++) await job.run();
  assert.equal(entries.length, 1);
  assert.deepEqual(entries[0], { orgId: "o1", event: "NETWORK_UNAVAILABLE", data: { targetId: "a1", detail: { accountId: "a1", network: "TIKTOK", name: "cuenta a1" } } });
  accounts.push(a("a2", "o2", "YOUTUBE"));
  const r = await job.run();
  assert.equal(entries.length, 2);
  assert.deepEqual(r, { audited: 1, already: 1, remaining: false });
  assert.equal(entries[1].orgId, "o2");
});

test("no llama a ninguna red y el detalle no lleva nada parecido a un token", async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = (() => { throw new Error("no debe haber red"); }) as never;
  try {
    const { job, entries } = setup([a("a1")]);
    await job.run();
    assert.equal(JSON.stringify(entries).toLowerCase().includes("token"), false);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("con más cuentas que el tope avanza por tandas sin quedarse atascada en las primeras", async () => {
  const { job, entries } = setup(["a1", "a2", "a3", "a4", "a5"].map((id) => a(id)), 2);
  const r1 = await job.run();
  assert.deepEqual(r1, { audited: 2, already: 0, remaining: true });
  const r2 = await job.run();
  assert.deepEqual(r2, { audited: 2, already: 2, remaining: true });
  const r3 = await job.run();
  assert.equal(r3.remaining, false);
  assert.equal(entries.length, 5);
});

test("sin cuentas ajenas no hace nada", async () => {
  const { job, entries } = setup([]);
  assert.deepEqual(await job.run(), { audited: 0, already: 0, remaining: false });
  assert.equal(entries.length, 0);
});

test("un fallo al auditar una cuenta no frena a las demás ni lanza", async () => {
  const errors: string[] = [];
  const entries: string[] = [];
  const db = { unsupportedAccounts: async () => [a("a1"), a("a2")], auditedAccountIds: async () => [] };
  const job = new NetworkAudit({ db: db as never, audit: (async (_o: string, _e: string, d: { targetId: string }) => { if (d.targetId === "a1") throw new Error("x"); entries.push(d.targetId); }) as never, onError: (w: string) => errors.push(w) });
  const r = await job.run();
  assert.deepEqual(entries, ["a2"]);
  assert.equal(r.audited, 1);
  assert.equal(errors.length, 1);
});

test("si todo lo leído ya estaba auditado y se agota el tope de lectura, no pide otra pasada (no gira para siempre)", async () => {
  const accounts = Array.from({ length: 60 }, (_, i) => a(`a${String(i).padStart(3, "0")}`));
  const { job } = setup(accounts, 1);
  // Con tope 1 y 50 páginas, la primera pasada audita 1 y pide otra; se repite hasta cubrir las 50 primeras.
  for (let i = 0; i < 60; i++) { const r = await job.run(); if (!r.remaining) { assert.equal(r.audited, 0); return; } }
  assert.fail("debía dejar de pedir pasadas");
});

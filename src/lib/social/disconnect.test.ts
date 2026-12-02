import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error node --test carga el .ts directo
import { DisconnectService, audit } from "./disconnect.ts";
// @ts-expect-error node --test carga el .ts directo
import { MemoryStorage } from "./storage/memory.ts";

type Row = { organizationId: string; targetId?: string | null; event: string; detail: unknown };

function setup(opts: { failStorage?: boolean } = {}) {
  const storage = new MemoryStorage();
  const audits: Row[] = [];
  const released: string[] = [];
  const state = {
    accounts: new Map<string, { id: string; orgId: string; network: string; name: string }>([
      ["a1", { id: "a1", orgId: "o1", network: "INSTAGRAM", name: "@uno" }],
      ["a2", { id: "a2", orgId: "o1", network: "FACEBOOK", name: "Uno" }],
      ["x1", { id: "x1", orgId: "o2", network: "FACEBOOK", name: "Otra" }],
    ]),
    // post p1 solo a1 · p2 a1 y a2 · p3 solo a2
    targets: [{ postId: "p1", accountId: "a1" }, { postId: "p2", accountId: "a1" }, { postId: "p2", accountId: "a2" }, { postId: "p3", accountId: "a2" }],
    posts: new Set(["p1", "p2", "p3"]),
    media: [{ id: "m1", postId: "p1", r2Key: "social/o1/c1/m1.jpg" }, { id: "m2", postId: "p2", r2Key: "social/o1/c1/m2.jpg" }, { id: "m3", postId: "p3", r2Key: "social/o1/c1/m3.jpg" }],
  };
  for (const m of state.media) storage.put(m.r2Key, Buffer.alloc(1), "image/jpeg");
  const db = {
    async findAccount(orgId: string, id: string) { const a = state.accounts.get(id); return a && a.orgId === orgId ? { id: a.id, network: a.network, name: a.name } : null; },
    async postsOfAccount(_o: string, accountId: string) {
      return [...new Set(state.targets.filter((t) => t.accountId === accountId).map((t) => t.postId))].map((postId) => ({ postId, otherTargets: state.targets.filter((t) => t.postId === postId && t.accountId !== accountId).length }));
    },
    async mediaOfPosts(_o: string, postIds: string[]) { return state.media.filter((m) => postIds.includes(m.postId)).map((m) => ({ id: m.id, r2Key: m.r2Key })); },
    async deleteTargets(_o: string, accountId: string) { state.targets = state.targets.filter((t) => t.accountId !== accountId); },
    async deleteOrphanPosts(_o: string, postIds: string[]) { for (const id of postIds) if (!state.targets.some((t) => t.postId === id)) state.posts.delete(id); },
    async deleteAccount(_o: string, id: string) { state.accounts.delete(id); },
    async insertAudit(r: Row) { audits.push(r); },
  };
  const quota = { async release(_o: string, id: string) { released.push(id); } };
  if (opts.failStorage) storage.failDelete = true;
  const svc = new DisconnectService({ db, storage, quota, audit: (o: string, e: Parameters<typeof audit>[2], d: Parameters<typeof audit>[3]) => audit(db, o, e, d) });
  return { svc, state, storage, audits, released };
}

test("MEMBER no puede desconectar: 403 y no se toca nada", async () => {
  const { svc, state, audits } = setup();
  const r = await svc.disconnect({ orgId: "o1", role: "MEMBER", accountId: "a1" });
  assert.equal(r.status, 403);
  assert.ok(state.accounts.has("a1"));
  assert.equal(audits.length, 0);
});

test("ADMIN y OWNER desconectan: 200", async () => {
  for (const role of ["ADMIN", "OWNER"]) {
    const { svc, state } = setup();
    assert.equal((await svc.disconnect({ orgId: "o1", role, accountId: "a1" })).status, 200, role);
    assert.ok(!state.accounts.has("a1"));
  }
});

test("una cuenta de otra organización responde 404 y no se borra", async () => {
  const { svc, state } = setup();
  assert.equal((await svc.disconnect({ orgId: "o1", role: "OWNER", accountId: "x1" })).status, 404);
  assert.ok(state.accounts.has("x1"));
});

test("borra los archivos de los posts huérfanos y libera el espacio; conserva los compartidos con otra cuenta", async () => {
  const { svc, state, storage, released } = setup();
  await svc.disconnect({ orgId: "o1", role: "OWNER", accountId: "a1" });
  assert.equal(await storage.head("social/o1/c1/m1.jpg"), null, "p1 era solo de a1");
  assert.ok(await storage.head("social/o1/c1/m2.jpg"), "p2 sigue en a2");
  assert.ok(await storage.head("social/o1/c1/m3.jpg"));
  assert.deepEqual(released, ["m1"]);
  assert.deepEqual([...state.posts].sort(), ["p2", "p3"]);
  assert.deepEqual(state.targets.map((t) => `${t.postId}:${t.accountId}`).sort(), ["p2:a2", "p3:a2"]);
});

test("escribe ACCOUNT_DISCONNECTED en auditoría con detalle sin tokens", async () => {
  const { svc, audits } = setup();
  await svc.disconnect({ orgId: "o1", role: "OWNER", accountId: "a1" });
  assert.equal(audits.length, 1);
  assert.equal(audits[0].event, "ACCOUNT_DISCONNECTED");
  assert.equal(audits[0].organizationId, "o1");
  assert.deepEqual((audits[0].detail as { deletedMedia: number }).deletedMedia, 1);
  assert.ok(!JSON.stringify(audits[0]).toLowerCase().includes("token"));
});

test("si el almacenamiento falla al borrar, responde 502 y conserva la cuenta y sus datos para reintentar", async () => {
  const { svc, state, audits, released } = setup({ failStorage: true });
  const r = await svc.disconnect({ orgId: "o1", role: "OWNER", accountId: "a1" });
  assert.equal(r.status, 502);
  assert.ok(state.accounts.has("a1"));
  assert.equal(state.targets.length, 4);
  assert.equal(audits.length, 0);
  assert.deepEqual(released, []);
});

test("audit: quita cualquier clave que parezca credencial, también anidada", async () => {
  const rows: Row[] = [];
  await audit({ async insertAudit(r: Row) { rows.push(r); } }, "o1", "OUTCOME_UNKNOWN", { targetId: "t1", detail: { ok: 1, accessToken: "X", nested: { client_secret: "Y", fine: 2 }, list: [{ authorization: "Z", k: 3 }] } });
  const s = JSON.stringify(rows[0]);
  for (const bad of ["X", "Y", "Z"]) assert.ok(!s.includes(`"${bad}"`), bad);
  assert.equal(rows[0].targetId, "t1");
  assert.ok(s.includes('"fine":2') && s.includes('"k":3'));
});

test("deleteAccountCascade devuelve cuántos archivos borró y es reutilizable sin rol", async () => {
  const { svc } = setup();
  assert.deepEqual(await svc.deleteAccountCascade("o1", "a2"), { deletedMedia: 1 });
});

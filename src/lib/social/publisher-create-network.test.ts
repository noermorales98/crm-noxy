import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error node --test carga el .ts directo
import { Publisher } from "./publisher.ts";

const NOW = new Date("2026-12-10T12:00:00Z");
const JPG = { contentType: "image/jpeg", bytes: 2 * 1024 * 1024, width: 1080, height: 1080 };
const MSG = "Red no disponible: quita esa cuenta para continuar.";

function setup(networks: string[]) {
  const created: unknown[] = [];
  const db = {
    async mediaInfo() { return JPG; },
    async accountNetworks() { return networks; },
    async createPost(i: unknown) { created.push(i); return { ok: true as const, postId: "p1" }; },
  };
  const pub = new Publisher({ db: db as never, provider: {} as never, storage: {} as never, quota: { async release() {} }, audit: async () => {}, now: () => NOW });
  return { pub, created };
}
const create = (pub: Publisher, over: Record<string, unknown> = {}) =>
  pub.create({ orgId: "o1", clientId: "c1", userId: "u1", caption: "Hola", accounts: [{ accountId: "a1" }], mediaIds: ["m1"], ...over } as never);

test("crear o programar con una cuenta de red no encendida: 422 network, y no se crea nada", async () => {
  for (const net of ["TIKTOK", "YOUTUBE", "", "instagram"]) {
    const { pub, created } = setup([net]);
    const now = await create(pub);
    const later = await create(pub, { scheduledAt: new Date(NOW.getTime() + 3600_000) });
    for (const r of [now, later]) assert.deepEqual(r, { status: 422, body: { code: "network", message: MSG } }, net);
    assert.equal(created.length, 0);
  }
});

test("una cuenta ajena mezclada con una de Meta también se rechaza", async () => {
  const { pub, created } = setup(["INSTAGRAM", "TIKTOK"]);
  assert.equal((await create(pub, { accounts: [{ accountId: "a1" }, { accountId: "a2" }] })).status, 422);
  assert.equal(created.length, 0);
});

test("control: Meta sigue creando la publicación", async () => {
  const { pub, created } = setup(["INSTAGRAM", "FACEBOOK"]);
  assert.equal((await create(pub, { accounts: [{ accountId: "a1" }, { accountId: "a2" }] })).status, 200);
  assert.equal(created.length, 1);
});

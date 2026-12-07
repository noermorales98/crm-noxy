import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error node --test carga el .ts directo
import { MediaService } from "./media-service.ts";
// @ts-expect-error node --test carga el .ts directo
import { MemoryStorage } from "./storage/memory.ts";

const MSG = "Red no disponible: quita esa cuenta para continuar.";
const NOW = new Date("2026-12-10T12:00:00Z");

function setup(network: string) {
  const reserved: unknown[] = [];
  const db = {
    async findClient() { return { id: "c1" }; },
    async findAccounts(_o: string, _c: string, ids: string[]) { return ids.map((id) => ({ id, network })); },
    async findMedia() { return { id: "m1", contentClientId: "c1", contentType: "image/jpeg", bytes: 100, width: null, height: null, r2Key: "k", url: "u", deletedAt: null, confirmedAt: null, postId: null, postStatus: null, createdAt: NOW, durationSec: null }; },
    async confirmMedia() {}, async listAbandonedCandidates() { return []; }, async retainedBytes() { return 0; }, async deleteDraftPost() {},
  };
  const quota = { async reserve(i: unknown) { reserved.push(i); return { ok: true, mediaId: "m1" }; }, async release() {}, async getUsage() { return { used: 0, max: 100, percent: 0 }; } };
  const svc = new MediaService({ db: db as never, storage: new MemoryStorage(), quota: quota as never, publicBaseUrl: "https://x", now: () => NOW });
  return { svc, reserved };
}

test("precheck, presign y confirm rechazan una cuenta de red no encendida con 422 network, antes de validar formato y sin reservar cupo", async () => {
  for (const net of ["TIKTOK", "YOUTUBE", "", "facebook"]) {
    const { svc, reserved } = setup(net);
    const a = await svc.precheck({ orgId: "o1", clientId: "c1", accountIds: ["a1"], files: [{ contentType: "image/jpeg", bytes: 100 }] });
    const b = await svc.presign({ orgId: "o1", clientId: "c1", contentType: "image/jpeg", bytes: 100, accountIds: ["a1"] });
    const c = await svc.confirm({ orgId: "o1", mediaId: "m1", accountIds: ["a1"] });
    for (const r of [a, b, c]) assert.deepEqual(r, { status: 422, body: { code: "network", message: MSG } }, net);
    assert.equal(reserved.length, 0);
  }
});

test("control: Meta sigue pasando el precheck", async () => {
  const { svc } = setup("INSTAGRAM");
  const r = await svc.precheck({ orgId: "o1", clientId: "c1", accountIds: ["a1"], files: [{ contentType: "image/jpeg", bytes: 1_000_000, width: 1080, height: 1080 }] });
  assert.equal(r.status, 200);
});

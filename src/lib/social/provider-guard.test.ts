import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error node --test carga el .ts directo
import { withNetworkGuard } from "./provider-guard.ts";
// @ts-expect-error node --test carga el .ts directo
import { MetaProvider } from "./providers/meta.ts";

const REASON = "Red no disponible: no se publica en esta red.";
const OFF = ["TIKTOK", "YOUTUBE", "", "facebook", "Instagram", " FACEBOOK", "XYZ"];

function spyInner() {
  const calls: string[] = [];
  const inner = {
    async publishStep(t: { network: string }) { calls.push(`publishStep:${t.network}`); return { ok: true as const, externalPostId: "p1", permalink: "https://x/p1" }; },
    async start(t: { network: string }) { calls.push(`start:${t.network}`); return { state: "PROCESSING" as const, containerId: "c1" }; },
    async check(t: { network: string }) { calls.push(`check:${t.network}`); return { state: "READY" as const }; },
    async finish(t: { network: string }) { calls.push(`finish:${t.network}`); return { ok: true as const, externalPostId: "p2", permalink: "https://x/p2" }; },
    async remove(t: { network: string }) { calls.push(`remove:${t.network}`); return { ok: true as const, gone: false }; },
  };
  return { inner, calls };
}
const tgt = (network: string) => ({ network, externalId: "e1", accessToken: "TOK-SECRETO", caption: "hola" });

test("red no encendida: ningún método llama al proveedor interno y el fallo es permanente y en español", async () => {
  for (const network of OFF) {
    const { inner, calls } = spyInner();
    const g = withNetworkGuard(inner as never);
    const step = await g.publishStep(tgt(network), { url: "u" });
    const start = await g.start(tgt(network), { format: "REEL", media: [{ url: "u", kind: "VIDEO" }] });
    const check = await g.check(tgt(network), "c1");
    const fin = await g.finish(tgt(network), "c1");
    const rm = await g.remove({ network, accessToken: "TOK-SECRETO" }, "x1");
    assert.deepEqual(calls, [], `«${network}» no debe llegar al proveedor`);
    assert.deepEqual(step, { ok: false, reason: REASON, retriable: false, outcomeUnknown: false, reconnect: false });
    assert.deepEqual(fin, { ok: false, reason: REASON, retriable: false, outcomeUnknown: false, reconnect: false });
    assert.deepEqual(start, { state: "FAILED", reason: REASON, retriable: false, outcomeUnknown: false, reconnect: false });
    assert.deepEqual(check, { state: "FAILED", reason: REASON, retriable: false, outcomeUnknown: false, reconnect: false });
    assert.deepEqual(rm, { ok: false, reason: REASON, retriable: false, reconnect: false });
    assert.equal(JSON.stringify([step, start, check, fin, rm]).includes("TOK-SECRETO"), false);
  }
});

test("red encendida: delega con los mismos argumentos y devuelve lo mismo (Meta no cambia)", async () => {
  for (const network of ["FACEBOOK", "INSTAGRAM"]) {
    const { inner, calls } = spyInner();
    const g = withNetworkGuard(inner as never);
    assert.deepEqual(await g.publishStep(tgt(network), { url: "u" }), { ok: true, externalPostId: "p1", permalink: "https://x/p1" });
    assert.deepEqual(await g.start(tgt(network), { format: "REEL", media: [] }), { state: "PROCESSING", containerId: "c1" });
    assert.deepEqual(await g.check(tgt(network), "c1"), { state: "READY" });
    assert.deepEqual(await g.finish(tgt(network), "c1"), { ok: true, externalPostId: "p2", permalink: "https://x/p2" });
    assert.deepEqual(await g.remove({ network, accessToken: "T" }, "x1"), { ok: true, gone: false });
    assert.deepEqual(calls, ["publishStep", "start", "check", "finish", "remove"].map((m) => `${m}:${network}`));
  }
});

test("el envoltorio cubre exactamente los métodos del contrato del publicador, y el proveedor real los tiene todos", () => {
  // El compilador exige cada método de `PublisherDeps["provider"]`; esto además falla si se renombra o se quita uno.
  const CONTRACT = ["check", "finish", "publishStep", "remove", "start"];
  const real = new MetaProvider({ http: async () => ({ status: 200, json: {} }) });
  const g = withNetworkGuard(real as never);
  assert.deepEqual(Object.keys(g).sort(), CONTRACT);
  for (const m of CONTRACT) assert.equal(typeof (real as unknown as Record<string, unknown>)[m], "function", `el proveedor real ya no tiene «${m}»`);
});

test("si el proveedor interno lanza para una red encendida, el error se propaga igual que sin envoltorio", async () => {
  const g = withNetworkGuard({ ...spyInner().inner, publishStep: async () => { throw new Error("boom"); } } as never);
  await assert.rejects(() => g.publishStep(tgt("INSTAGRAM"), { url: "u" }), /boom/);
});

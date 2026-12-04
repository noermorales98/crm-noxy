import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error node --test carga el .ts directo
import { MetaProvider } from "./meta.ts";

type Call = { method: string; url: string; body?: Record<string, string> };
type Reply = { status: number; json: unknown } | Error;

function setup(script: (c: Call, n: number) => Reply, opts: { clock?: { t: number } } = {}) {
  const calls: Call[] = [];
  const clock = opts.clock ?? { t: 0 };
  const http = async (method: "GET" | "POST" | "DELETE", url: string, body?: Record<string, string>) => {
    const c = { method, url, body };
    calls.push(c);
    const r = script(c, calls.length);
    if (r instanceof Error) throw r;
    return r;
  };
  const p = new MetaProvider({ http, sleep: async (ms: number) => { clock.t += ms; }, now: () => clock.t, graphVersion: "v21.0" });
  return { p, calls, clock };
}
type Loose = { ok: boolean; reason: string; retriable: boolean; outcomeUnknown: boolean; reconnect: boolean; externalPostId: string; permalink: string };
type Step = InstanceType<typeof MetaProvider>["publishStep"];
const run = async (p: InstanceType<typeof MetaProvider>, t: Parameters<Step>[0], m: Parameters<Step>[1]): Promise<Loose> => (await p.publishStep(t, m)) as Loose;
const ig = { network: "INSTAGRAM", externalId: "ig1", accessToken: "TOK", caption: "Hola" };
const fb = { network: "FACEBOOK", externalId: "pg1", accessToken: "TOK", caption: "Hola" };
const media = { url: "https://media.noxthy.co/social/o1/c1/m.jpg" };
const ok = (json: unknown) => ({ status: 200, json });

test("Instagram: contenedor → FINISHED → publicar → permalink, con los parámetros exactos", async () => {
  const { p, calls } = setup((c) => {
    if (c.method === "POST" && c.url.endsWith("/ig1/media")) return ok({ id: "cont1" });
    if (c.url.includes("/cont1?")) return ok({ status_code: "FINISHED" });
    if (c.method === "POST" && c.url.endsWith("/ig1/media_publish")) return ok({ id: "post9" });
    if (c.url.includes("/post9?")) return ok({ permalink: "https://www.instagram.com/p/XYZ/" });
    return { status: 500, json: {} };
  });
  const r = await run(p, ig, media);
  assert.deepEqual(r, { ok: true, externalPostId: "post9", permalink: "https://www.instagram.com/p/XYZ/" });
  assert.deepEqual(calls[0].body, { image_url: media.url, caption: "Hola", access_token: "TOK" });
  assert.equal(calls[0].url, "https://graph.facebook.com/v21.0/ig1/media");
  assert.deepEqual(calls.find((c) => c.url.endsWith("/media_publish"))?.body, { creation_id: "cont1", access_token: "TOK" });
  assert.ok(calls.find((c) => c.url.includes("/cont1?"))?.url.includes("fields=status_code"));
});

test("Instagram: contenedor que sigue IN_PROGRESS se vuelve a consultar hasta FINISHED", async () => {
  let polls = 0;
  const { p } = setup((c) => {
    if (c.url.endsWith("/ig1/media")) return ok({ id: "cont1" });
    if (c.url.includes("/cont1?")) return ok({ status_code: ++polls < 3 ? "IN_PROGRESS" : "FINISHED" });
    if (c.url.endsWith("/media_publish")) return ok({ id: "p" });
    return ok({ permalink: "u" });
  });
  assert.equal((await run(p, ig, media)).ok, true);
  assert.equal(polls, 3);
});

test("Instagram: contenedor no listo a los 20 s → «tardó demasiado», reintentable, sin publicar", async () => {
  const { p, calls } = setup((c) => (c.url.endsWith("/ig1/media") ? ok({ id: "cont1" }) : ok({ status_code: "IN_PROGRESS" })));
  const r = await run(p, ig, media);
  assert.equal(r.ok, false);
  assert.match(r.reason, /tardó demasiado/);
  assert.equal(r.retriable, true);
  assert.equal(r.outcomeUnknown, false);
  assert.ok(!calls.some((c) => c.url.endsWith("/media_publish")));
});

test("Instagram: contenedor en ERROR → falla sin reintento automático", async () => {
  const { p } = setup((c) => (c.url.endsWith("/ig1/media") ? ok({ id: "c" }) : ok({ status_code: "ERROR" })));
  const r = await run(p, ig, media);
  assert.equal(r.ok, false);
  assert.equal(r.retriable, false);
  assert.equal(r.outcomeUnknown, false);
});

test("Facebook: foto con url y mensaje, permalink desde el post", async () => {
  const { p, calls } = setup((c) => {
    if (c.method === "POST") return ok({ id: "ph1", post_id: "pg1_77" });
    return ok({ permalink_url: "https://www.facebook.com/pg1/posts/77" });
  });
  const r = await run(p, fb, media);
  assert.deepEqual(r, { ok: true, externalPostId: "pg1_77", permalink: "https://www.facebook.com/pg1/posts/77" });
  assert.equal(calls[0].url, "https://graph.facebook.com/v21.0/pg1/photos");
  assert.deepEqual(calls[0].body, { url: media.url, message: "Hola", published: "true", access_token: "TOK" });
});

test("error 190 (token inválido o revocado) → reconnect, sin reintento", async () => {
  const { p } = setup(() => ({ status: 400, json: { error: { code: 190, message: "token" } } }));
  for (const t of [ig, fb]) {
    const r = await run(p, t, media);
    assert.deepEqual([r.ok, r.reconnect, r.retriable, r.outcomeUnknown], [false, true, false, false]);
  }
});

test("límite de tasa (código 4/17/32/613) → reintentable", async () => {
  for (const code of [4, 17, 32, 613]) {
    const { p } = setup(() => ({ status: 400, json: { error: { code, message: "x" } } }));
    const r = await run(p, fb, media);
    assert.equal(r.retriable, true, `código ${code}`);
    assert.equal(r.reconnect, false);
  }
});

test("parámetro inválido (código 100) → no reintentable y el motivo no trae tokens", async () => {
  const { p } = setup(() => ({ status: 400, json: { error: { code: 100, message: "Invalid parameter access_token=TOK" } } }));
  const r = await run(p, fb, media);
  assert.equal(r.retriable, false);
  assert.ok(!r.reason.includes("TOK"));
});

test("caída de red antes de enviar la orden de publicar → reintentable y resultado conocido", async () => {
  const { p } = setup(() => new Error("fetch failed"));
  const r = await run(p, ig, media);
  assert.deepEqual([r.ok, r.retriable, r.outcomeUnknown], [false, true, false]);
});

test("caída tras enviar «publicar» (Instagram) → outcomeUnknown", async () => {
  const { p } = setup((c) => {
    if (c.url.endsWith("/ig1/media")) return ok({ id: "c" });
    if (c.url.includes("/c?")) return ok({ status_code: "FINISHED" });
    return new Error("timeout");
  });
  const r = await run(p, ig, media);
  assert.deepEqual([r.ok, r.outcomeUnknown], [false, true]);
});

test("caída al enviar la foto (Facebook) → outcomeUnknown; error HTTP 5xx sin cuerpo también", async () => {
  const a = setup(() => new Error("socket hang up"));
  const ra = await run(a.p, fb, media);
  assert.equal(ra.outcomeUnknown, true);
  const b = setup(() => ({ status: 502, json: null }));
  const rb = await run(b.p, fb, media);
  assert.equal(rb.outcomeUnknown, true);
});

test("publicado pero el permalink falla: sigue siendo éxito con el permalink de reserva", async () => {
  const { p } = setup((c) => {
    if (c.method === "POST") return ok({ id: "ph1", post_id: "pg1_77" });
    return new Error("boom");
  });
  const r = await run(p, fb, media);
  assert.equal(r.ok, true);
  assert.equal(r.externalPostId, "pg1_77");
  assert.match(r.permalink, /facebook\.com/);
});

test("Instagram: el orden es contenedor → sondeo → publicar → permalink, y el sondeo espera 20 s como máximo", async () => {
  const { p, calls, clock } = setup((c) => {
    if (c.url.endsWith("/ig1/media")) return ok({ id: "c" });
    if (c.url.includes("/c?")) return ok({ status_code: "IN_PROGRESS" });
    return ok({});
  });
  await run(p, ig, media);
  assert.ok(clock.t >= 20_000 && clock.t <= 22_000, `esperó ${clock.t} ms`);
  const ok2 = setup((c) => {
    if (c.url.endsWith("/ig1/media")) return ok({ id: "c" });
    if (c.url.includes("/c?")) return ok({ status_code: "FINISHED" });
    if (c.url.endsWith("/media_publish")) return ok({ id: "m" });
    return ok({ permalink: "https://www.instagram.com/p/A/" });
  });
  await run(ok2.p, ig, media);
  assert.deepEqual(ok2.calls.map((c) => c.url.split("/").pop()?.split("?")[0]), ["media", "c", "media_publish", "m"]);
});

test("tras enviar «publicar», errores 1/2, 5xx o cuerpo vacío son resultado incierto (no reintento simple)", async () => {
  for (const reply of [
    { status: 500, json: { error: { code: 1 } } },
    { status: 503, json: { error: { code: 2 } } },
    { status: 200, json: null },
    { status: 408, json: null },
    { status: 502, json: null },
  ]) {
    for (const t of [ig, fb]) {
      const { p } = setup((c) => {
        if (c.url.endsWith("/ig1/media")) return ok({ id: "c" });
        if (c.url.includes("/c?")) return ok({ status_code: "FINISHED" });
        return reply;
      });
      const r = await run(p, t, media);
      assert.deepEqual([r.ok, r.outcomeUnknown, r.retriable], [false, true, false], `${t.network} ${reply.status}`);
    }
  }
});

test("los límites de tasa son reintentables incluso al publicar, y 102 pide reconectar", async () => {
  const lim = setup(() => ({ status: 400, json: { error: { code: 4 } } }));
  const r1 = await run(lim.p, fb, media);
  assert.deepEqual([r1.retriable, r1.outcomeUnknown], [true, false]);
  const r2 = await run(setup(() => ({ status: 429, json: null })).p, fb, media);
  assert.equal(r2.retriable, true);
  const r3 = await run(setup(() => ({ status: 400, json: { error: { code: 102 } } })).p, ig, media);
  assert.equal(r3.reconnect, true);
});

test("Instagram: antes de enviar «publicar» no pasa de 30 s en total (si no, falla reintentable sin publicar)", async () => {
  const clock = { t: 0 };
  const { p, calls } = setup((c) => {
    clock.t += 16_000; // cada llamada tarda 16 s
    if (c.url.endsWith("/ig1/media")) return ok({ id: "c" });
    if (c.url.includes("/c?")) return ok({ status_code: "FINISHED" });
    return ok({ id: "m" });
  }, { clock });
  const r = await run(p, ig, media);
  assert.equal(r.ok, false);
  assert.equal(r.retriable, true);
  assert.ok(!calls.some((c) => c.url.endsWith("/media_publish")));
});

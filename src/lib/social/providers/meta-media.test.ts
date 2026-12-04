import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error node --test carga el .ts directo
import { MetaProvider } from "./meta.ts";

type Call = { method: string; url: string; body?: Record<string, string>; headers?: Record<string, string> };
type Reply = { status: number; json: unknown } | Error;
function setup(script: (c: Call, n: number) => Reply) {
  const calls: Call[] = [];
  const clock = { t: 0 };
  const http = async (method: "GET" | "POST" | "DELETE", url: string, body?: Record<string, string>, headers?: Record<string, string>) => {
    const c = { method, url, body, headers };
    calls.push(c);
    const r = script(c, calls.length);
    if (r instanceof Error) throw r;
    return r;
  };
  const p = new MetaProvider({ http, sleep: async (ms: number) => { clock.t += ms; }, now: () => clock.t, graphVersion: "v21.0" });
  return { p, calls, clock };
}
const ok = (json: unknown) => ({ status: 200, json });
const ig = { network: "INSTAGRAM", externalId: "ig1", accessToken: "TOK", caption: "Hola" };
const fb = { network: "FACEBOOK", externalId: "pg1", accessToken: "TOK", caption: "Hola" };
const u = (n: number) => `https://media.noxthy.co/social/o1/c1/m${n}.jpg`;
const V = "https://media.noxthy.co/social/o1/c1/v1.mp4";
const imgs = (n: number) => Array.from({ length: n }, (_, i) => ({ url: u(i + 1), kind: "IMAGE" as const }));
const vid = [{ url: V, kind: "VIDEO" as const }];
const err = (code: number, status = 400) => ({ status, json: { error: { code, message: "SECRETO-token-abc" } } });
type Res = { state: string; reason: string; retriable: boolean; outcomeUnknown: boolean; reconnect: boolean; containerId?: string; externalPostId?: string; permalink?: string; ok?: boolean };
type Prov = InstanceType<typeof MetaProvider>;
type Tgt = Parameters<Prov["start"]>[0];
type Fmt = Parameters<Prov["start"]>[1];
const start = async (p: Prov, t: Tgt, format: string, media: Fmt["media"]) => (await p.start(t, { format: format as Fmt["format"], media })) as unknown as Res;

// ── T105: carrusel ───────────────────────────────────────────────────────────────────────────────────────────────
test("Instagram carrusel: una hija por imagen (sin caption), UN contenedor con las hijas en orden y sin publicar todavía", async () => {
  const { p, calls } = setup((c) => {
    if (c.url.endsWith("/ig1/media") && c.body?.is_carousel_item === "true") return ok({ id: `child-${c.body.image_url.slice(-5, -4)}` });
    if (c.url.endsWith("/ig1/media") && c.body?.media_type === "CAROUSEL") return ok({ id: "car1" });
    return { status: 500, json: {} };
  });
  const r = await start(p, ig, "CAROUSEL", imgs(3));
  assert.deepEqual(r, { state: "PROCESSING", containerId: "car1" });
  const children = calls.filter((c) => c.body?.is_carousel_item === "true");
  assert.equal(children.length, 3);
  for (const c of children) assert.ok(!("caption" in (c.body ?? {})), "las hijas no llevan caption");
  const car = calls.find((c) => c.body?.media_type === "CAROUSEL");
  assert.deepEqual(car?.body, { media_type: "CAROUSEL", children: "child-1,child-2,child-3", caption: "Hola", access_token: "TOK" });
  assert.ok(!calls.some((c) => c.url.endsWith("/media_publish")), "todavía no se publica");
});

test("Instagram carrusel: si una imagen falla se dice cuál y no se crea el carrusel", async () => {
  const { p, calls } = setup((c) => (c.body?.image_url === u(2) ? err(100) : c.body?.is_carousel_item ? ok({ id: "c" }) : { status: 500, json: {} }));
  const r = await start(p, ig, "CAROUSEL", imgs(3));
  assert.equal(r.state, "FAILED");
  assert.match(r.reason, /Imagen 2/);
  assert.equal(r.outcomeUnknown, false);
  assert.ok(!calls.some((c) => c.body?.media_type === "CAROUSEL"));
  assert.ok(!r.reason.includes("SECRETO"), "el texto corto nunca copia el mensaje de Meta (va solo en el detalle saneado)");
});

test("Instagram carrusel: un límite de tasa en una hija es reintentable", async () => {
  const { p } = setup((c) => (c.body?.image_url === u(1) ? err(4, 429) : ok({ id: "x" })));
  const r = await start(p, ig, "CAROUSEL", imgs(2));
  assert.equal(r.state, "FAILED");
  assert.equal(r.retriable, true);
});

test("Facebook carrusel: fotos sin publicar y UNA publicación con attached_media en el mismo orden", async () => {
  const { p, calls } = setup((c) => {
    if (c.url.endsWith("/pg1/photos")) return ok({ id: `ph-${c.body?.url.slice(-5, -4)}` });
    if (c.url.endsWith("/pg1/feed")) return ok({ id: "pg1_99" });
    if (c.url.includes("/pg1_99?")) return ok({ permalink_url: "https://www.facebook.com/pg1/posts/99" });
    return { status: 500, json: {} };
  });
  const r = await start(p, fb, "CAROUSEL", imgs(3));
  assert.deepEqual(r, { state: "DONE", externalPostId: "pg1_99", permalink: "https://www.facebook.com/pg1/posts/99" });
  const photos = calls.filter((c) => c.url.endsWith("/pg1/photos"));
  assert.equal(photos.length, 3);
  for (const c of photos) assert.equal(c.body?.published, "false");
  const feed = calls.find((c) => c.url.endsWith("/pg1/feed"));
  assert.equal(feed?.body?.message, "Hola");
  assert.deepEqual(JSON.parse(feed?.body?.attached_media ?? "[]"), [{ media_fbid: "ph-1" }, { media_fbid: "ph-2" }, { media_fbid: "ph-3" }]);
});

test("Facebook carrusel: si la publicación final no se confirma, el resultado es incierto; si falla una foto, no", async () => {
  const a = setup((c) => (c.url.endsWith("/pg1/feed") ? new Error("socket") : ok({ id: "ph" })));
  const ra = await start(a.p, fb, "CAROUSEL", imgs(2));
  assert.equal(ra.state, "FAILED");
  assert.equal(ra.outcomeUnknown, true);
  const b = setup((c) => (c.url.endsWith("/pg1/photos") && c.body?.url === u(2) ? err(100) : ok({ id: "ph" })));
  const rb = await start(b.p, fb, "CAROUSEL", imgs(2));
  assert.equal(rb.state, "FAILED");
  assert.equal(rb.outcomeUnknown, false);
  assert.match(rb.reason, /Imagen 2/);
  assert.ok(!b.calls.some((c) => c.url.endsWith("/pg1/feed")));
});

// ── check / finish de Instagram (carrusel, Reel, historia) ────────────────────────────────────────────────────────
test("Instagram check: IN_PROGRESS, FINISHED, ERROR y EXPIRED", async () => {
  for (const [status_code, state] of [["IN_PROGRESS", "IN_PROGRESS"], ["FINISHED", "READY"], ["ERROR", "FAILED"], ["EXPIRED", "FAILED"]] as const) {
    const { p, calls } = setup(() => ok({ status_code }));
    const r = (await p.check(ig, "cont1")) as unknown as Res;
    assert.equal(r.state, state, status_code);
    assert.ok(calls[0].url.includes("/cont1?") && calls[0].url.includes("fields=status_code"));
    if (state === "FAILED") assert.equal(r.retriable, false);
  }
});

test("Instagram check: un error de Meta al consultar no es un fallo del video, es reintentable", async () => {
  const { p } = setup(() => ({ status: 500, json: {} }));
  const r = (await p.check(ig, "cont1")) as unknown as Res;
  assert.equal(r.state, "FAILED");
  assert.equal(r.retriable, true);
  const n = setup(() => new Error("red"));
  assert.equal(((await n.p.check(ig, "cont1")) as unknown as Res).retriable, true);
});

test("Instagram finish: publica UNA vez con el contenedor y devuelve el enlace", async () => {
  const { p, calls } = setup((c) => (c.url.endsWith("/ig1/media_publish") ? ok({ id: "post9" }) : ok({ permalink: "https://www.instagram.com/p/XYZ/" })));
  const r = (await p.finish(ig, "cont1")) as unknown as Res;
  assert.deepEqual(r, { ok: true, externalPostId: "post9", permalink: "https://www.instagram.com/p/XYZ/" });
  assert.equal(calls.filter((c) => c.url.endsWith("/media_publish")).length, 1);
  assert.deepEqual(calls[0].body, { creation_id: "cont1", access_token: "TOK" });
});

test("Instagram finish: si no se confirma la publicación el resultado es incierto", async () => {
  const { p } = setup(() => new Error("socket"));
  const r = (await p.finish(ig, "cont1")) as unknown as Res;
  assert.equal(r.ok, false);
  assert.equal(r.outcomeUnknown, true);
});

// ── T106: video e historias ──────────────────────────────────────────────────────────────────────────────────────
test("Instagram Reel: una sola llamada, sin esperar dentro de la petición", async () => {
  const { p, calls, clock } = setup(() => ok({ id: "reel1" }));
  const r = await start(p, ig, "REEL", vid);
  assert.deepEqual(r, { state: "PROCESSING", containerId: "reel1" });
  assert.equal(calls.length, 1);
  assert.equal(clock.t, 0, "no duerme: el video se espera entre llamadas del cron");
  assert.deepEqual(calls[0].body, { media_type: "REELS", video_url: V, caption: "Hola", share_to_feed: "true", access_token: "TOK" });
});

test("Instagram: un «video» de feed se publica como Reel", async () => {
  const { p, calls } = setup(() => ok({ id: "v1" }));
  await start(p, ig, "VIDEO", vid);
  assert.equal(calls[0].body?.media_type, "REELS");
  assert.equal(calls[0].body?.share_to_feed, "true");
});

test("Instagram historia: de video o de imagen, sin caption", async () => {
  const a = setup(() => ok({ id: "s1" }));
  await start(a.p, ig, "STORY", vid);
  assert.deepEqual(a.calls[0].body, { media_type: "STORIES", video_url: V, access_token: "TOK" });
  const b = setup(() => ok({ id: "s2" }));
  await start(b.p, ig, "STORY", imgs(1));
  assert.deepEqual(b.calls[0].body, { media_type: "STORIES", image_url: u(1), access_token: "TOK" });
});

test("Instagram historia rechazada por Meta: motivo claro que habla de la historia, sin el texto de Meta", async () => {
  const { p } = setup(() => err(100));
  const r = await start(p, ig, "STORY", vid);
  assert.equal(r.state, "FAILED");
  assert.match(r.reason, /historia/i);
  assert.equal(r.retriable, false);
  assert.ok(!r.reason.includes("SECRETO"));
});

test("Instagram: acceso vencido al iniciar pide reconectar", async () => {
  const { p } = setup(() => err(190, 401));
  const r = await start(p, ig, "REEL", vid);
  assert.equal(r.reconnect, true);
});

test("Facebook Reel: iniciar, subir por URL con cabeceras y terminar con PUBLISHED; queda procesando", async () => {
  const { p, calls } = setup((c) => {
    if (c.url.endsWith("/pg1/video_reels") && c.body?.upload_phase === "start") return ok({ video_id: "vid1", upload_url: "https://rupload.facebook.com/video-upload/vid1" });
    if (c.url === "https://rupload.facebook.com/video-upload/vid1") return ok({ success: true });
    if (c.url.endsWith("/pg1/video_reels") && c.body?.upload_phase === "finish") return ok({ success: true });
    return { status: 500, json: {} };
  });
  const r = await start(p, fb, "REEL", vid);
  assert.deepEqual(r, { state: "PROCESSING", containerId: "vid1" });
  assert.equal(calls.length, 3);
  assert.deepEqual(calls[1].headers, { Authorization: "OAuth TOK", file_url: V });
  assert.deepEqual(calls[2].body, { video_id: "vid1", upload_phase: "finish", video_state: "PUBLISHED", description: "Hola", access_token: "TOK" });
});

test("Facebook: el token no se envía a una dirección de subida que no sea de Meta", async () => {
  const { p, calls } = setup((c) => (c.body?.upload_phase === "start" ? ok({ video_id: "vid1", upload_url: "https://evil.example/steal" }) : ok({})));
  const r = await start(p, fb, "REEL", vid);
  assert.equal(r.state, "FAILED");
  assert.ok(!calls.some((c) => c.url.includes("evil.example")));
});

test("Facebook video normal: un POST con file_url y queda procesando", async () => {
  const { p, calls } = setup(() => ok({ id: "vid2" }));
  const r = await start(p, fb, "VIDEO", vid);
  assert.deepEqual(r, { state: "PROCESSING", containerId: "vid2" });
  assert.ok(calls[0].url.endsWith("/pg1/videos"));
  assert.deepEqual(calls[0].body, { file_url: V, description: "Hola", access_token: "TOK" });
});

test("Facebook historia de foto: foto sin publicar y photo_stories; historia de video: como el Reel pero sin descripción", async () => {
  const a = setup((c) => (c.url.endsWith("/pg1/photos") ? ok({ id: "ph1" }) : c.url.endsWith("/pg1/photo_stories") ? ok({ success: true, post_id: "st1" }) : ok({ permalink_url: "https://www.facebook.com/stories/1" })));
  const ra = await start(a.p, fb, "STORY", imgs(1));
  assert.equal(ra.state, "DONE");
  assert.equal(ra.externalPostId, "st1");
  assert.equal(a.calls.find((c) => c.url.endsWith("/pg1/photos"))?.body?.published, "false");
  assert.equal(a.calls.find((c) => c.url.endsWith("/pg1/photo_stories"))?.body?.photo_id, "ph1");
  const b = setup((c) => (c.body?.upload_phase === "start" ? ok({ video_id: "vs1", upload_url: "https://rupload.facebook.com/video-upload/vs1" }) : ok({ success: true })));
  const rb = await start(b.p, fb, "STORY", vid);
  assert.deepEqual(rb, { state: "PROCESSING", containerId: "vs1" });
  assert.ok(b.calls[0].url.endsWith("/pg1/video_stories"));
  assert.ok(!("description" in (b.calls[2].body ?? {})));
});

test("Facebook: si terminar la publicación del Reel no se confirma, es incierto; un límite de tasa es reintentable", async () => {
  const a = setup((c) => (c.body?.upload_phase === "start" ? ok({ video_id: "v", upload_url: "https://rupload.facebook.com/video-upload/v" }) : c.body?.upload_phase === "finish" ? new Error("socket") : ok({})));
  assert.equal((await start(a.p, fb, "REEL", vid)).outcomeUnknown, true);
  const b = setup((c) => (c.body?.upload_phase === "start" ? err(4, 429) : ok({})));
  const rb = await start(b.p, fb, "REEL", vid);
  assert.equal(rb.retriable, true);
  assert.equal(rb.outcomeUnknown, false);
});

test("Facebook check: processing, ready y error", async () => {
  for (const [video_status, state] of [["processing", "IN_PROGRESS"], ["uploading", "IN_PROGRESS"], ["upload_complete", "IN_PROGRESS"], ["ready", "READY"], ["error", "FAILED"], ["upload_failed", "FAILED"], ["expired", "FAILED"]] as const) {
    const { p, calls } = setup(() => ok({ status: { video_status } }));
    const r = (await p.check(fb, "vid1")) as unknown as Res;
    assert.equal(r.state, state, video_status);
    assert.ok(calls[0].url.includes("/vid1?") && calls[0].url.includes("fields=status"));
  }
});

test("Facebook finish: no publica nada (ya se pidió al iniciar), solo pide el enlace", async () => {
  const { p, calls } = setup(() => ok({ permalink_url: "https://www.facebook.com/reel/1" }));
  const r = (await p.finish(fb, "vid1")) as unknown as Res;
  assert.deepEqual(r, { ok: true, externalPostId: "vid1", permalink: "https://www.facebook.com/reel/1" });
  assert.ok(calls.every((c) => c.method === "GET"));
  const n = setup(() => new Error("red"));
  const rn = (await n.p.finish(fb, "vid1")) as unknown as Res;
  assert.equal(rn.ok, true, "el enlace es un extra: si falla, sigue siendo un éxito");
  assert.equal(rn.permalink, "https://www.facebook.com/vid1");
});

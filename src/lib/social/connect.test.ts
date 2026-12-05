import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error node --test carga el .ts directo
import { ConnectService } from "./connect.ts";
// @ts-expect-error node --test carga el .ts directo
import { openToken } from "./token-vault.ts";

process.env.TOKEN_ENC_KEY = "k".repeat(48);
process.env.AUTH_SECRET = "a".repeat(48);

const NOW = new Date("2026-12-02T12:00:00Z");
type Saved = { orgId: string; clientId: string; network: string; externalId: string; name: string; metaUserId: string; accessTokenEnc: string; scopes: string };

function setup(over: { graph?: (url: string) => Promise<unknown>; clients?: string[] } = {}) {
  const saved: Saved[] = [];
  const clients = over.clients ?? ["c1", "c2"];
  const urls: string[] = [];
  const graph = async (url: string) => {
    urls.push(url);
    if (over.graph) return over.graph(url);
    if (url.includes("/oauth/access_token") && url.includes("code=")) return { access_token: "SHORT" };
    if (url.includes("fb_exchange_token")) return { access_token: "LONG" };
    if (url.includes("/me/permissions")) return { data: ["pages_show_list", "pages_read_engagement", "pages_manage_posts", "instagram_basic", "instagram_content_publish"].map((permission) => ({ permission, status: "granted" })) };
    if (url.includes("/me/accounts")) {
      return { data: [
        { id: "pg1", name: "Café Uno", access_token: "PAGE1", instagram_business_account: { id: "ig1", username: "cafeuno" } },
        { id: "pg2", name: "Sin IG", access_token: "PAGE2" },
      ] };
    }
    if (url.includes("/me?")) return { id: "meta-user-9" };
    throw new Error(`url inesperada ${url}`);
  };
  const db = {
    async findClient(orgId: string, clientId: string) { return clients.includes(clientId) && orgId === "o1" ? { id: clientId } : null; },
    async upsertAccount(a: Saved) {
      const i = saved.findIndex((s) => s.network === a.network && s.externalId === a.externalId);
      if (i < 0) { saved.push(a); return "created" as const; }
      const other = saved[i].clientId !== a.clientId;
      saved[i] = { ...a, clientId: saved[i].clientId };
      return other ? ("other_client" as const) : ("updated" as const);
    },
    async findExisting(orgId: string, keys: { network: string; externalId: string }[]) {
      return saved
        .filter((s) => s.orgId === orgId && keys.some((k) => k.network === s.network && k.externalId === s.externalId))
        .map((s) => ({ network: s.network, externalId: s.externalId, clientId: s.clientId, clientName: `Cliente ${s.clientId}` }));
    },
    async listAccounts(orgId: string, clientId: string) {
      return saved.filter((s) => s.orgId === orgId && s.clientId === clientId).map((s, i) => ({ id: `a${i}`, network: s.network, name: s.name, status: "CONNECTED", contentClientId: s.clientId, accessTokenEnc: s.accessTokenEnc }));
    },
  };
  const svc = new ConnectService({ db, graph, appId: "APP", appSecret: "SECRET", loginConfigId: "LOGIN-CONFIG", redirectUri: "https://www.noxthy.co/api/social/callback/meta", now: () => NOW, newNonce: () => "nonce-1" });
  return { svc, saved, urls, clients };
}

async function started(svc: InstanceType<typeof ConnectService>) {
  const r = await svc.start({ orgId: "o1", userId: "u1", clientId: "c1" });
  assert.equal(r.status, 200);
  const url = new URL(r.body.url);
  return { url, state: url.searchParams.get("state") as string, nonce: r.body.nonce as string };
}
const session = { orgId: "o1", userId: "u1" };

test("start: URL de Meta con client_id, redirect_uri exacto, estado firmado y permisos de publicación", async () => {
  const { svc } = setup();
  const { url, state } = await started(svc);
  assert.equal(url.origin + url.pathname.replace(/\/v[\d.]+\//, "/"), "https://www.facebook.com/dialog/oauth");
  assert.equal(url.searchParams.get("client_id"), "APP");
  assert.equal(url.searchParams.get("config_id"), "LOGIN-CONFIG");
  assert.equal(url.searchParams.get("redirect_uri"), "https://www.noxthy.co/api/social/callback/meta");
  assert.ok(state.includes("."));
  for (const s of ["pages_show_list", "pages_read_engagement", "pages_manage_posts", "instagram_basic", "instagram_content_publish"]) assert.ok(url.searchParams.get("scope")?.includes(s), s);
  assert.ok(!url.toString().includes("SECRET"));
});

test("start: también pide los permisos de estadísticas, sin quitar ninguno de publicación", async () => {
  const { svc } = setup();
  const { url } = await started(svc);
  const scope = (url.searchParams.get("scope") ?? "").split(",");
  for (const s of ["instagram_manage_insights", "read_insights", "pages_manage_posts", "instagram_content_publish"]) assert.ok(scope.includes(s), s);
});

test("start: cliente de otra organización → 404", async () => {
  const { svc } = setup();
  assert.equal((await svc.start({ orgId: "o1", userId: "u1", clientId: "otro" })).status, 404);
});

const PERMS = ["pages_show_list", "pages_read_engagement", "pages_manage_posts", "instagram_basic", "instagram_content_publish"];
type Ok = { redirect: string; pick?: string };
async function arrived(svc: InstanceType<typeof ConnectService>, clientId = "c1"): Promise<Ok> {
  const r = await svc.start({ orgId: "o1", userId: "u1", clientId });
  const body = r.body as { url: string; nonce: string };
  const state = new URL(body.url).searchParams.get("state") as string;
  return svc.finish({ code: "CODE", state, cookieNonce: body.nonce, session });
}
const pickAll = [{ pageId: "pg1", facebook: true, instagram: true }, { pageId: "pg2", facebook: true, instagram: false }];

test("callback: NO conecta nada todavía; guarda el acceso cifrado y manda a elegir, con el cliente en la URL", async () => {
  const { svc, saved } = setup();
  const r = await arrived(svc);
  assert.equal(saved.length, 0);
  assert.equal(r.redirect, "/contenido/social?cliente=c1&elegir=1");
  assert.ok(r.pick && !r.pick.includes("LONG") && !r.pick.includes("PAGE1"), "el acceso no viaja en claro");
});

test("callback: access_denied y demás errores conservan el cliente para que la pantalla lo muestre", async () => {
  const { svc } = setup();
  const { state, nonce } = await started(svc);
  const r = await svc.finish({ error: "access_denied", state, cookieNonce: nonce, session });
  assert.match(r.redirect, /cliente=c1/);
  assert.match(r.redirect, /error=access_denied/);
});

test("callback: access_denied no llama a Meta", async () => {
  const { svc, urls } = setup();
  const { state, nonce } = await started(svc);
  await svc.finish({ error: "access_denied", state, cookieNonce: nonce, session });
  assert.equal(urls.length, 0);
});

test("callback: el estado de otra persona, otra organización o sin nonce se rechaza", async () => {
  const { svc } = setup();
  const a = await started(svc);
  assert.match((await svc.finish({ code: "CODE", state: a.state, cookieNonce: a.nonce, session: { orgId: "o1", userId: "otra" } })).redirect, /error=state/);
  assert.match((await svc.finish({ code: "CODE", state: a.state, cookieNonce: a.nonce, session: { orgId: "o2", userId: "u1" } })).redirect, /error=state/);
  assert.match((await svc.finish({ code: "CODE", state: a.state, cookieNonce: "", session })).redirect, /error=state/);
});

test("callback: el cliente ya no existe en la organización → state", async () => {
  const { svc, clients } = setup();
  const { state, nonce } = await started(svc);
  clients.splice(0, clients.length);
  assert.match((await svc.finish({ code: "CODE", state, cookieNonce: nonce, session })).redirect, /error=state/);
});

test("callback: si el usuario desmarca un permiso de publicación en Meta, se pide reconectar y no hay selección", async () => {
  const { svc } = setup({ graph: async (url: string) => {
    if (url.includes("code=")) return { access_token: "S" };
    if (url.includes("fb_exchange_token")) return { access_token: "L" };
    if (url.includes("/me/permissions")) return { data: [{ permission: "pages_show_list", status: "granted" }, { permission: "pages_manage_posts", status: "declined" }] };
    if (url.includes("/me?")) return { id: "u" };
    throw new Error("no debería llegar");
  } });
  const r = await arrived(svc);
  assert.match(r.redirect, /error=permissions/);
  assert.equal(r.pick, undefined);
});

test("callback: si Meta no devuelve ninguna página → no_pages", async () => {
  const { svc } = setup({ graph: async (url: string) => {
    if (url.includes("code=")) return { access_token: "S" };
    if (url.includes("fb_exchange_token")) return { access_token: "L" };
    if (url.includes("/me/permissions")) return { data: PERMS.map((permission) => ({ permission, status: "granted" })) };
    if (url.includes("/me?")) return { id: "u" };
    return { data: [] };
  } });
  const r = await arrived(svc);
  assert.match(r.redirect, /error=no_pages/);
  assert.equal(r.pick, undefined);
});

test("callback: si Meta falla, el error no filtra detalles", async () => {
  const { svc } = setup({ graph: async () => { throw new Error("secret=SECRET token=LONG"); } });
  const r = await arrived(svc);
  assert.match(r.redirect, /error=graph/);
  assert.ok(!r.redirect.includes("SECRET") && !r.redirect.includes("LONG"));
  assert.equal(r.pick, undefined);
});

test("listPages: devuelve cada página con su Instagram y su estado, y nunca un token", async () => {
  const { svc } = setup();
  const { pick } = await arrived(svc);
  const r = await svc.listPages({ pick: pick as string, session });
  assert.equal(r.status, 200);
  if (r.status !== 200) return;
  assert.equal(r.body.clientId, "c1");
  assert.deepEqual(r.body.pages.map((p) => [p.pageId, p.name, p.instagram?.username ?? null, p.facebook, p.instagram?.state ?? null]), [
    ["pg1", "Café Uno", "cafeuno", "free", "free"],
    ["pg2", "Sin IG", null, "free", null],
  ]);
  const raw = JSON.stringify(r.body);
  assert.ok(!/PAGE1|PAGE2|LONG|SHORT/.test(raw));
});

test("listPages: marca lo ya conectado aquí y lo que está en otro cliente (con su nombre)", async () => {
  const { svc, saved } = setup();
  saved.push({ orgId: "o1", clientId: "c1", network: "FACEBOOK", externalId: "pg1", name: "x", metaUserId: "m", accessTokenEnc: "e", scopes: "" });
  saved.push({ orgId: "o1", clientId: "c2", network: "INSTAGRAM", externalId: "ig1", name: "x", metaUserId: "m", accessTokenEnc: "e", scopes: "" });
  const { pick } = await arrived(svc);
  const r = await svc.listPages({ pick: pick as string, session });
  if (r.status !== 200) throw new Error("esperaba 200");
  const p = r.body.pages[0];
  assert.equal(p.facebook, "here");
  assert.equal(p.instagram?.state, "elsewhere");
  assert.equal(p.instagram?.clientName, "Cliente c2");
});

test("listPages / savePages: sin acceso guardado, vencido, de otra persona o dañado → 410 y nada se guarda", async () => {
  const { svc, saved } = setup();
  const { pick } = await arrived(svc);
  const tampered = `${(pick as string).slice(0, -6)}${(pick as string).endsWith("AAAAAA") ? "BBBBBB" : "AAAAAA"}`;
  for (const bad of ["", "basura", tampered]) {
    assert.equal((await svc.listPages({ pick: bad, session })).status, 410);
    assert.equal((await svc.savePages({ pick: bad, session, selections: pickAll })).status, 410);
  }
  assert.equal((await svc.listPages({ pick: pick as string, session: { orgId: "o1", userId: "otra" } })).status, 410);
  assert.equal((await svc.listPages({ pick: pick as string, session: { orgId: "o2", userId: "u1" } })).status, 410);
  assert.equal(saved.length, 0);
  const late = new ConnectService({ db: { findClient: async () => ({ id: "c1" }), upsertAccount: async () => "created", listAccounts: async () => [], findExisting: async () => [] }, graph: async () => ({}), appId: "A", appSecret: "S", loginConfigId: "L", redirectUri: "https://x", now: () => new Date(NOW.getTime() + 16 * 60_000) });
  assert.equal((await late.listPages({ pick: pick as string, session })).status, 410);
});

test("savePages: guarda SOLO lo elegido, bajo el cliente del flujo, con el token de cada página cifrado", async () => {
  const { svc, saved } = setup();
  const { pick } = await arrived(svc);
  const r = await svc.savePages({ pick: pick as string, session, selections: [{ pageId: "pg1", facebook: false, instagram: true }] });
  assert.equal(r.status, 200);
  assert.deepEqual(saved.map((s) => `${s.network}:${s.externalId}`), ["INSTAGRAM:ig1"]);
  assert.equal(saved[0].clientId, "c1");
  assert.equal(saved[0].metaUserId, "meta-user-9");
  assert.ok(!saved[0].accessTokenEnc.includes("PAGE1"));
  assert.equal(openToken(saved[0].accessTokenEnc), "PAGE1");
  if (r.status === 200) assert.deepEqual([r.body.connected, r.body.elsewhere, r.body.clientId], [1, 0, "c1"]);
});

test("savePages: dos páginas y un Instagram → tres cuentas; repetir no duplica", async () => {
  const { svc, saved } = setup();
  const { pick } = await arrived(svc);
  await svc.savePages({ pick: pick as string, session, selections: pickAll });
  await svc.savePages({ pick: pick as string, session, selections: pickAll });
  assert.equal(saved.length, 3);
});

test("savePages: ignora páginas que Meta no devolvió y un Instagram que la página no tiene", async () => {
  const { svc, saved } = setup();
  const { pick } = await arrived(svc);
  const r = await svc.savePages({ pick: pick as string, session, selections: [{ pageId: "ajena", facebook: true, instagram: true }, { pageId: "pg2", facebook: false, instagram: true }] });
  assert.equal(r.status, 400);
  assert.equal(saved.length, 0);
});

test("savePages: sin nada marcado → 400", async () => {
  const { svc, saved } = setup();
  const { pick } = await arrived(svc);
  assert.equal((await svc.savePages({ pick: pick as string, session, selections: [] })).status, 400);
  assert.equal((await svc.savePages({ pick: pick as string, session, selections: [{ pageId: "pg1", facebook: false, instagram: false }] })).status, 400);
  assert.equal(saved.length, 0);
});

test("savePages: una cuenta que ya era de otro cliente no se mueve y se cuenta aparte", async () => {
  const { svc, saved } = setup();
  const a = await arrived(svc, "c1");
  await svc.savePages({ pick: a.pick as string, session, selections: pickAll });
  const b = await arrived(svc, "c2");
  const r = await svc.savePages({ pick: b.pick as string, session, selections: pickAll });
  if (r.status !== 200) throw new Error("esperaba 200");
  assert.deepEqual([r.body.connected, r.body.elsewhere], [0, 3]);
  assert.ok(saved.every((s) => s.clientId === "c1"));
});

test("savePages: cliente distinto en cada flujo (cada cliente elige sus propias páginas)", async () => {
  const { svc, saved } = setup();
  const a = await arrived(svc, "c1");
  await svc.savePages({ pick: a.pick as string, session, selections: [{ pageId: "pg1", facebook: true, instagram: true }] });
  const b = await arrived(svc, "c2");
  await svc.savePages({ pick: b.pick as string, session, selections: [{ pageId: "pg2", facebook: true, instagram: false }] });
  assert.deepEqual(saved.map((s) => `${s.clientId}:${s.network}:${s.externalId}`).sort(), ["c1:FACEBOOK:pg1", "c1:INSTAGRAM:ig1", "c2:FACEBOOK:pg2"]);
});

test("savePages: si el cliente se borró entre el paso 1 y el 2 → 410 y nada se guarda", async () => {
  const { svc, saved, clients } = setup();
  const { pick } = await arrived(svc);
  clients.splice(0, clients.length);
  assert.equal((await svc.savePages({ pick: pick as string, session, selections: pickAll })).status, 410);
  assert.equal(saved.length, 0);
});

test("savePages: si Meta falla, 502 sin filtrar detalles", async () => {
  let fail = false;
  const { svc } = setup({ graph: async (url: string) => {
    if (fail) throw new Error("token=LONG");
    if (url.includes("code=")) return { access_token: "S" };
    if (url.includes("fb_exchange_token")) return { access_token: "L" };
    if (url.includes("/me/permissions")) return { data: PERMS.map((permission) => ({ permission, status: "granted" })) };
    if (url.includes("/me?")) return { id: "u" };
    return { data: [{ id: "pg1", name: "A", access_token: "T" }] };
  } });
  const { pick } = await arrived(svc);
  fail = true;
  const r = await svc.savePages({ pick: pick as string, session, selections: pickAll });
  assert.equal(r.status, 502);
  assert.ok(!JSON.stringify(r.body).includes("LONG"));
});

test("listPages: pagina /me/accounts y avisa si quedan páginas sin leer", async () => {
  let n = 0;
  const { svc } = setup({ graph: async (url: string) => {
    if (url.includes("code=")) return { access_token: "S" };
    if (url.includes("fb_exchange_token")) return { access_token: "L" };
    if (url.includes("/me/permissions")) return { data: PERMS.map((permission) => ({ permission, status: "granted" })) };
    if (url.includes("/me?")) return { id: "u" };
    n++;
    return { data: [{ id: `pg${n}`, name: `P${n}`, access_token: `T${n}` }], paging: { next: "https://graph.facebook.com/v21.0/me/accounts?after=x" } };
  } });
  const { pick } = await arrived(svc);
  const r = await svc.listPages({ pick: pick as string, session });
  if (r.status !== 200) throw new Error("esperaba 200");
  assert.equal(r.body.pages.length, 5);
  assert.equal(r.body.truncated, true);
});

test("list: devuelve id, red, nombre, estado y cliente, y nunca el token", async () => {
  const { svc } = setup();
  const { pick } = await arrived(svc);
  await svc.savePages({ pick: pick as string, session, selections: pickAll });
  const r = await svc.list("o1", "c1");
  assert.equal(r.body.accounts.length, 3);
  for (const a of r.body.accounts) assert.deepEqual(Object.keys(a).sort(), ["contentClientId", "id", "name", "network", "status"]);
  assert.ok(!JSON.stringify(r.body).toLowerCase().includes("token"));
});

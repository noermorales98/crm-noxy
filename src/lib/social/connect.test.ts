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

test("start: cliente de otra organización → 404", async () => {
  const { svc } = setup();
  assert.equal((await svc.start({ orgId: "o1", userId: "u1", clientId: "otro" })).status, 404);
});

test("callback: conecta Facebook e Instagram bajo el cliente del estado, con tokens cifrados", async () => {
  const { svc, saved } = setup();
  const { state, nonce } = await started(svc);
  const r = await svc.finish({ code: "CODE", state, cookieNonce: nonce, session });
  assert.match(r.redirect, /^\/contenido\/social\?.*connected=3/);
  assert.deepEqual(saved.map((s) => `${s.network}:${s.externalId}`).sort(), ["FACEBOOK:pg1", "FACEBOOK:pg2", "INSTAGRAM:ig1"].sort());
  assert.ok(saved.every((s) => s.clientId === "c1" && s.orgId === "o1" && s.metaUserId === "meta-user-9"));
  assert.ok(saved.every((s) => !s.accessTokenEnc.includes("PAGE") && !s.accessTokenEnc.includes("LONG")));
  assert.equal(openToken(saved.find((s) => s.network === "INSTAGRAM")!.accessTokenEnc), "PAGE1");
});

test("callback: una página sin Instagram vinculado crea solo Facebook y el aviso lo explica", async () => {
  const { svc } = setup();
  const { state, nonce } = await started(svc);
  const r = await svc.finish({ code: "CODE", state, cookieNonce: nonce, session });
  assert.match(r.redirect, /noig=1/);
});

test("callback: access_denied no crea nada y redirige con el motivo", async () => {
  const { svc, saved, urls } = setup();
  const { state, nonce } = await started(svc);
  const r = await svc.finish({ error: "access_denied", state, cookieNonce: nonce, session });
  assert.match(r.redirect, /error=access_denied/);
  assert.equal(saved.length, 0);
  assert.equal(urls.length, 0, "ni siquiera se llama a Meta");
});

test("callback: el estado de otra persona de la sesión se rechaza", async () => {
  const { svc, saved } = setup();
  const { state, nonce } = await started(svc);
  const r = await svc.finish({ code: "CODE", state, cookieNonce: nonce, session: { orgId: "o1", userId: "otra" } });
  assert.match(r.redirect, /error=state/);
  assert.equal(saved.length, 0);
});

test("callback: el estado de otra organización de la sesión se rechaza", async () => {
  const { svc, saved } = setup();
  const { state, nonce } = await started(svc);
  const r = await svc.finish({ code: "CODE", state, cookieNonce: nonce, session: { orgId: "o2", userId: "u1" } });
  assert.match(r.redirect, /error=state/);
  assert.equal(saved.length, 0);
});

test("callback: sin cookie de nonce (segundo intento con el mismo estado) se rechaza", async () => {
  const { svc, saved } = setup();
  const { state } = await started(svc);
  const r = await svc.finish({ code: "CODE", state, cookieNonce: "", session });
  assert.match(r.redirect, /error=state/);
  assert.equal(saved.length, 0);
});

test("callback: el cliente ya no existe en la organización → state y nada creado", async () => {
  const { svc, saved, clients } = setup();
  const { state, nonce } = await started(svc);
  clients.splice(0, clients.length);
  const r = await svc.finish({ code: "CODE", state, cookieNonce: nonce, session });
  assert.match(r.redirect, /error=state/);
  assert.equal(saved.length, 0);
});

test("callback: si el usuario desmarca un permiso de publicación en Meta, no se crea nada y se pide reconectar", async () => {
  const { svc, saved } = setup({ graph: async (url: string) => {
    if (url.includes("code=")) return { access_token: "S" };
    if (url.includes("fb_exchange_token")) return { access_token: "L" };
    if (url.includes("/me/permissions")) return { data: [{ permission: "pages_show_list", status: "granted" }, { permission: "pages_manage_posts", status: "declined" }] };
    if (url.includes("/me?")) return { id: "u" };
    throw new Error("no debería llegar");
  } });
  const { state, nonce } = await started(svc);
  const r = await svc.finish({ code: "CODE", state, cookieNonce: nonce, session });
  assert.match(r.redirect, /error=permissions/);
  assert.equal(saved.length, 0);
});

test("callback: pagina /me/accounts y avisa si quedan páginas sin leer", async () => {
  let n = 0;
  const { svc, saved } = setup({ graph: async (url: string) => {
    if (url.includes("code=")) return { access_token: "S" };
    if (url.includes("fb_exchange_token")) return { access_token: "L" };
    if (url.includes("/me/permissions")) return { data: ["pages_show_list", "pages_read_engagement", "pages_manage_posts", "instagram_basic", "instagram_content_publish"].map((permission) => ({ permission, status: "granted" })) };
    if (url.includes("/me?")) return { id: "u" };
    n++;
    return { data: [{ id: `pg${n}`, name: `P${n}`, access_token: `T${n}` }], paging: { next: "https://graph.facebook.com/v21.0/me/accounts?after=x" } };
  } });
  const { state, nonce } = await started(svc);
  const r = await svc.finish({ code: "CODE", state, cookieNonce: nonce, session });
  assert.equal(saved.length, 5, "5 páginas leídas");
  assert.match(r.redirect, /truncated=1/);
});

test("callback: una cuenta que ya estaba bajo otro cliente no se mueve y se avisa", async () => {
  const { svc, saved } = setup();
  const a = await started(svc);
  await svc.finish({ code: "CODE", state: a.state, cookieNonce: a.nonce, session });
  const b = await svc.start({ orgId: "o1", userId: "u1", clientId: "c2" });
  const body = b.body as { url: string; nonce: string };
  const url = new URL(body.url);
  const r = await svc.finish({ code: "CODE", state: url.searchParams.get("state") as string, cookieNonce: body.nonce, session });
  assert.match(r.redirect, /elsewhere=3/);
  assert.match(r.redirect, /connected=0/);
  assert.ok(saved.every((s) => s.clientId === "c1"));
});

test("callback: si Meta falla, no se crea nada y el error no filtra detalles", async () => {
  const { svc, saved } = setup({ graph: async () => { throw new Error("secret=SECRET token=LONG"); } });
  const { state, nonce } = await started(svc);
  const r = await svc.finish({ code: "CODE", state, cookieNonce: nonce, session });
  assert.match(r.redirect, /error=graph/);
  assert.ok(!r.redirect.includes("SECRET") && !r.redirect.includes("LONG"));
  assert.equal(saved.length, 0);
});

test("conectar dos veces la misma página no duplica cuentas", async () => {
  const { svc, saved } = setup();
  for (let i = 0; i < 2; i++) {
    const { state, nonce } = await started(svc);
    await svc.finish({ code: "CODE", state, cookieNonce: nonce, session });
  }
  assert.equal(saved.length, 3);
});

test("list: devuelve id, red, nombre, estado y cliente, y nunca el token", async () => {
  const { svc } = setup();
  const { state, nonce } = await started(svc);
  await svc.finish({ code: "CODE", state, cookieNonce: nonce, session });
  const r = await svc.list("o1", "c1");
  assert.equal(r.status, 200);
  assert.equal(r.body.accounts.length, 3);
  for (const a of r.body.accounts) assert.deepEqual(Object.keys(a).sort(), ["contentClientId", "id", "name", "network", "status"]);
  assert.ok(!JSON.stringify(r.body).toLowerCase().includes("token"));
});

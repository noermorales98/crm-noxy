import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
// @ts-expect-error node --test carga el .ts directo
import { MetaCallbacks } from "./meta-callbacks.ts";
// @ts-expect-error node --test carga el .ts directo
import { audit } from "./disconnect.ts";

const SECRET = "app-secret-123";
const signed = (data: Record<string, unknown>, secret = SECRET) => {
  const payload = Buffer.from(JSON.stringify({ algorithm: "HMAC-SHA256", ...data })).toString("base64url");
  return `${createHmac("sha256", secret).update(payload).digest("base64url")}.${payload}`;
};

function setup(opts: { failCascadeFor?: string } = {}) {
  const st = {
    accounts: [
      { id: "a1", orgId: "o1", metaUserId: "M1", status: "CONNECTED", tokenEnc: "enc1" },
      { id: "a2", orgId: "o1", metaUserId: "M1", status: "CONNECTED", tokenEnc: "enc2" },
      { id: "a3", orgId: "o2", metaUserId: "M1", status: "CONNECTED", tokenEnc: "enc3" },
      { id: "b1", orgId: "o1", metaUserId: "M2", status: "CONNECTED", tokenEnc: "encB" },
    ],
    requests: new Map<string, { code: string; metaUserId: string; status: string; createdAt: Date; completedAt: Date | null }>(),
  };
  const audits: { orgId: string; event: string; detail: Record<string, unknown> }[] = [];
  const cascaded: string[] = [];
  const db = {
    async accountsOfMetaUser(m: string) { return st.accounts.filter((a) => a.metaUserId === m).map((a) => ({ id: a.id, orgId: a.orgId })); },
    async createRequest(r: { code: string; metaUserId: string; at: Date }) { st.requests.set(r.code, { code: r.code, metaUserId: r.metaUserId, status: "PENDING", createdAt: r.at, completedAt: null }); },
    async completeRequest(code: string, at: Date) { const r = st.requests.get(code)!; r.status = "COMPLETED"; r.completedAt = at; },
    async findRequest(code: string) { const r = st.requests.get(code); return r ? { status: r.status, createdAt: r.createdAt, completedAt: r.completedAt } : null; },
    async disconnectAccounts(m: string) {
      const hit = st.accounts.filter((a) => a.metaUserId === m);
      for (const a of hit) { a.status = "DISCONNECTED"; a.tokenEnc = ""; }
      return hit.map((a) => ({ id: a.id, orgId: a.orgId }));
    },
  };
  const cascade = async (orgId: string, id: string) => {
    if (id === opts.failCascadeFor) throw new Error("boom");
    cascaded.push(`${orgId}:${id}`);
    st.accounts = st.accounts.filter((a) => a.id !== id);
    return { deletedMedia: 1 };
  };
  const sink = { async insertAudit(r: { organizationId: string; event: string; detail: unknown }) { audits.push({ orgId: r.organizationId, event: r.event, detail: r.detail as Record<string, unknown> }); } };
  let statusReads = 0;
  const dbSpy = { ...db, async findRequest(c: string) { statusReads++; return db.findRequest(c); } };
  const svc = new MetaCallbacks({ db: dbSpy, cascade, audit: (orgId: string, event: Parameters<typeof audit>[2], d: Parameters<typeof audit>[3]) => audit(sink, orgId, event, d), appSecret: SECRET, baseUrl: "https://www.noxthy.co", now: () => new Date("2026-12-03T10:00:00Z"), newCode: () => "CODE123", onError: () => {} });
  return { svc, st, audits, cascaded, reads: () => statusReads };
}

test("eliminación firmada: borra solo las cuentas de ese metaUserId y devuelve url y código", async () => {
  const { svc, st, cascaded } = setup();
  const r = await svc.dataDeletion(signed({ user_id: "M1" }));
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { url: "https://www.noxthy.co/eliminacion-de-datos?code=CODE123", confirmation_code: "CODE123" });
  assert.deepEqual(cascaded.sort(), ["o1:a1", "o1:a2", "o2:a3"]);
  assert.ok(st.accounts.some((a) => a.id === "b1"), "otra persona intacta");
  assert.equal(st.requests.get("CODE123")!.status, "COMPLETED");
});

test("eliminación: deja META_DATA_DELETION en auditoría por organización, sin tokens ni el id de Meta en claro de más", async () => {
  const { svc, audits } = setup();
  await svc.dataDeletion(signed({ user_id: "M1" }));
  const ev = audits.filter((a) => a.event === "META_DATA_DELETION");
  assert.deepEqual(ev.map((a) => a.orgId).sort(), ["o1", "o2"]);
  assert.ok(!JSON.stringify(ev).toLowerCase().includes("token"));
  assert.ok(!JSON.stringify(ev).includes("enc1"));
  assert.ok(!JSON.stringify(ev).includes("M1"), "el id de Meta no queda en la auditoría");
  assert.ok(ev.every((a) => a.detail.solicitud === "CODE123"), "el código de la solicitud sí, para correlacionar");
});

test("firma inválida, secreto equivocado o cuerpo vacío → 400 y no se borra nada", async () => {
  for (const raw of [signed({ user_id: "M1" }, "otro-secreto"), "basura", "", "a.b", signed({ user_id: "" })]) {
    const { svc, st, cascaded, audits } = setup();
    assert.equal((await svc.dataDeletion(raw)).status, 400, raw);
    assert.equal(cascaded.length, 0);
    assert.equal(st.accounts.length, 4);
    assert.equal(st.requests.size, 0);
    assert.equal(audits.length, 0);
  }
});

test("persona sin cuentas: igual se responde con código y queda COMPLETED", async () => {
  const { svc, st } = setup();
  const r = await svc.dataDeletion(signed({ user_id: "NADIE" }));
  assert.equal(r.status, 200);
  assert.equal(st.requests.get("CODE123")!.status, "COMPLETED");
});

test("si falla el borrado de una cuenta, responde igual con código, las demás se borran y la solicitud sigue PENDING", async () => {
  const { svc, st, cascaded } = setup({ failCascadeFor: "a2" });
  const r = await svc.dataDeletion(signed({ user_id: "M1" }));
  assert.equal(r.status, 200);
  assert.deepEqual(cascaded.sort(), ["o1:a1", "o2:a3"]);
  assert.equal(st.requests.get("CODE123")!.status, "PENDING");
});

test("desautorización firmada: cuentas DISCONNECTED con tokens vacíos y auditoría META_DEAUTHORIZE", async () => {
  const { svc, st, audits } = setup();
  const r = await svc.deauthorize(signed({ user_id: "M1" }));
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, {});
  assert.deepEqual(st.accounts.filter((a) => a.metaUserId === "M1").map((a) => [a.status, a.tokenEnc]), [["DISCONNECTED", ""], ["DISCONNECTED", ""], ["DISCONNECTED", ""]]);
  assert.equal(st.accounts.find((a) => a.id === "b1")!.status, "CONNECTED");
  assert.deepEqual(audits.filter((a) => a.event === "META_DEAUTHORIZE").map((a) => a.orgId).sort(), ["o1", "o2"]);
});

test("desautorización con firma inválida → 400 y nada cambia", async () => {
  const { svc, st, audits } = setup();
  assert.equal((await svc.deauthorize(signed({ user_id: "M1" }, "x"))).status, 400);
  assert.ok(st.accounts.every((a) => a.status === "CONNECTED"));
  assert.equal(audits.length, 0);
});

test("estado de la solicitud: código válido → estado y fechas sin datos personales", async () => {
  const { svc } = setup();
  await svc.dataDeletion(signed({ user_id: "M1" }));
  const s = await svc.status("CODE123");
  assert.deepEqual(s, { found: true, status: "COMPLETED", requestedAt: "2026-12-03", completedAt: "2026-12-03" });
  assert.ok(!JSON.stringify(s).includes("M1"));
});

test("estado: código inexistente o con formato raro → no encontrado (mensaje neutro), sin tocar la base si el formato es inválido", async () => {
  const { svc } = setup();
  assert.deepEqual(await svc.status("NOEXISTE"), { found: false });
  for (const bad of ["", "a b", "x".repeat(200), "../etc", "co'de"]) assert.deepEqual(await svc.status(bad), { found: false }, bad);
});

test("un código con formato raro no consulta la base", async () => {
  const { svc, reads } = setup();
  for (const bad of ["", "a b", "x".repeat(200), "../etc", "co'de"]) await svc.status(bad);
  assert.equal(reads(), 0);
  await svc.status("VALIDO123");
  assert.equal(reads(), 1);
});

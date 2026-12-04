import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error node --test carga el .ts directo
import { Publisher } from "./publisher.ts";
// @ts-expect-error node --test carga el .ts directo
import { sealToken } from "./token-vault.ts";
// @ts-expect-error node --test carga el .ts directo
import { MemoryStorage } from "./storage/memory.ts";

process.env.TOKEN_ENC_KEY = "k".repeat(48);
process.env.AUTH_SECRET = "a".repeat(48);

const MIN = 60_000;
const T0 = new Date("2026-12-04T12:00:00Z");
// Sin forma de token de Meta a propósito: solo la redacción del valor exacto puede quitarlo.
const TOKEN = "clave-privada-de-la-cuenta-77";
type Detail = { httpStatus?: number; code?: number; subcode?: number; message?: string; userMsg?: string; transient?: boolean };
type Fail = { state: "FAILED"; reason: string; retriable: boolean; outcomeUnknown: boolean; reconnect: boolean; detail?: Detail };
type Fin = { status: string; error?: string | null; errorDetail?: string | null; failKind?: string | null; nextCheckAt?: Date | null; attempts: number; outcomeUnknown: boolean };
const F = (o: Partial<Fail> = {}): Fail => ({ state: "FAILED", reason: "Meta rechazó la publicación (código 100).", retriable: false, outcomeUnknown: false, reconnect: false, ...o });

function setup(script: { start?: unknown[]; check?: unknown[]; finish?: unknown[]; step?: unknown[]; kind?: string } = {}) {
  const clock = { now: new Date(T0) };
  const storage = new MemoryStorage();
  storage.put("social/o1/c1/v1.mp4", Buffer.alloc(1), "video/mp4");
  const t = { id: "t1", status: "PENDING", attempts: 0, claimToken: null as string | null, error: null as string | null, errorDetail: null as string | null, failKind: null as string | null, nextCheckAt: null as Date | null, containerId: null as string | null, lastAttemptAt: null as Date | null, outcomeUnknown: false, permalink: null as string | null, externalPostId: null as string | null };
  const post = { status: "DRAFT" };
  const log = { fins: [] as Fin[], notes: [] as string[], audits: [] as string[], errors: [] as unknown[], starts: 0 };
  const q = { step: [...(script.step ?? [])], start: [...(script.start ?? [])], check: [...(script.check ?? [])], finish: [...(script.finish ?? [])] };
  const db = {
    async getPost(_o: string, id: string) {
      if (id !== "p1") return null;
      return {
        id: "p1", clientId: "c1", captionBase: "Hola", status: post.status, kind: script.kind ?? "REEL", contentItemId: null,
        targets: [{ ...t, accountId: "ig", network: "INSTAGRAM", externalId: "ig1", accountName: "@uno", accountStatus: "CONNECTED", tokenEnc: sealToken(TOKEN), captionOverride: null, containerId: t.containerId }],
        media: [{ id: "m1", kind: "VIDEO", sortOrder: 0, r2Key: "social/o1/c1/v1.mp4", url: "https://media.noxthy.co/social/o1/c1/v1.mp4", deletedAt: null }],
      };
    },
    async claimTarget(_o: string, _id: string, token: string, now: Date) { if (!["PENDING", "FAILED"].includes(t.status) || t.attempts >= 3) return false; t.status = "CLAIMED"; t.claimToken = token; t.lastAttemptAt = now; return true; },
    async finishTarget(_o: string, _id: string, token: string, r: Fin & { externalPostId?: string; permalink?: string; at: Date }) {
      if (t.claimToken !== token) return;
      log.fins.push(r);
      // Igual que la base real: cada cierre reemplaza el detalle (null si no se pasa).
      Object.assign(t, { status: r.status, error: r.error ?? null, errorDetail: r.errorDetail ?? null, failKind: r.failKind ?? null, nextCheckAt: r.nextCheckAt ?? null, attempts: r.attempts, outcomeUnknown: r.outcomeUnknown, claimToken: null, externalPostId: r.externalPostId ?? null });
    },
    async markProcessing(_o: string, _id: string, token: string, r: { containerId: string; nextCheckAt: Date; attempts: number }) { if (t.claimToken !== token) return; Object.assign(t, { status: "PROCESSING", containerId: r.containerId, nextCheckAt: r.nextCheckAt, attempts: r.attempts, claimToken: null }); },
    async claimCheck(_o: string, _id: string, token: string) { if (t.status !== "PROCESSING") return false; t.status = "CLAIMED"; t.claimToken = token; return true; },
    async setAccountStatus() {},
    async setPostStatus(_o: string, _id: string, s: string) { post.status = s; },
    async staleClaimed() { return []; },
    async notifyReconnect() {},
    async notifyPostFailed(_o: string, i: { reason: string }) { log.notes.push(i.reason); },
    async markContentUploaded() {},
    async createPost() { return { ok: false as const }; }, async mediaInfo() { return null; }, async accountNetworks() { return null; },
    async reopenScheduled() { return false; }, async deleteDraftPost() {}, async deletePost() {},
  };
  const provider = {
    async publishStep() { return q.step.shift() ?? { ok: true, externalPostId: "img1", permalink: "https://x/i" }; },
    async start() { log.starts++; return q.start.shift() ?? { state: "PROCESSING", containerId: "c1" }; },
    async check() { return q.check.shift() ?? { state: "READY" }; },
    async finish() { return q.finish.shift() ?? { ok: true, externalPostId: "post1", permalink: "https://x/1" }; },
    async remove() { throw new Error("no se usa"); },
  };
  let n = 0;
  const pub = new Publisher({ db: db as never, provider: provider as never, storage, quota: { async release() {} }, audit: (async (_o: string, e: string, d: { detail: unknown }) => { log.audits.push(`${e} ${JSON.stringify(d.detail)}`); }) as never, now: () => clock.now, newToken: () => `tok${++n}`, onError: (w: string, e: unknown) => log.errors.push({ w, e: e instanceof Error ? e.name : e }) });
  return { pub, t, log, clock, tick: (ms: number) => { clock.now = new Date(clock.now.getTime() + ms); } };
}
const parse = (raw: string | null) => (raw ? (JSON.parse(raw) as Detail) : null);

test("rechazo permanente: guarda el detalle estructurado y mantiene el resumen corto en `error`", async () => {
  const { pub, t } = setup({ start: [F({ reason: "Meta rechazó la publicación (código 100, subcódigo 2207026).", detail: { httpStatus: 400, code: 100, subcode: 2207026, message: "Unsupported format", userMsg: "Usa MP4 H.264." } })] });
  await pub.publish("o1", "p1");
  assert.equal(t.status, "FAILED");
  assert.equal(t.failKind, "PERMANENT");
  assert.equal(t.error, "Meta rechazó la publicación (código 100, subcódigo 2207026).");
  assert.deepEqual(parse(t.errorDetail), { httpStatus: 400, code: 100, subcode: 2207026, message: "Unsupported format", userMsg: "Usa MP4 H.264." });
  assert.equal(t.nextCheckAt, null, "no se programa reintento automático");
  assert.equal(t.attempts, 3, "se agotan los intentos");
});

test("un rechazo permanente no se reintenta solo: publicar de nuevo no vuelve a llamar a Meta", async () => {
  const { pub, log, tick } = setup({ start: [F({ detail: { code: 100 } })] });
  await pub.publish("o1", "p1");
  tick(60 * MIN);
  await pub.publish("o1", "p1");
  await pub.runDueTarget("o1", "p1", "t1");
  assert.equal(log.starts, 1);
});

test("código 100 sin subcódigo: el detalle guarda solo lo que Meta dijo, sin atribuir causa", async () => {
  const { pub, t } = setup({ start: [F({ reason: "Meta rechazó la publicación (código 100). Meta no indicó el motivo; la causa es indeterminada.", detail: { httpStatus: 400, code: 100 } })] });
  await pub.publish("o1", "p1");
  assert.deepEqual(parse(t.errorDetail), { httpStatus: 400, code: 100 });
  assert.equal(t.failKind, "PERMANENT");
  assert.doesNotMatch(String(t.error), /token|vencid|límite|bloque/i);
});

test("el token real no llega a la base, a los avisos, a la auditoría ni a los registros aunque venga en el texto de Meta", async () => {
  const { pub, t, log } = setup({ start: [F({ reason: `Meta rechazó (código 100). Token ${TOKEN}`, detail: { code: 100, message: `falló con ${TOKEN} en la llamada`, userMsg: `usa ${TOKEN}` } })] });
  await pub.publish("o1", "p1");
  const everything = JSON.stringify([t, log.fins, log.notes, log.audits, log.errors]);
  assert.equal(everything.includes(TOKEN), false);
  assert.match(String(t.errorDetail), /quitado/);
});

test("fallo pasajero: se guarda el detalle y se programa el reintento automático", async () => {
  const { pub, t } = setup({ start: [F({ reason: "Meta falló momentáneamente. Intenta de nuevo en unos minutos.", retriable: true, detail: { httpStatus: 500, code: 2, transient: true } })] });
  await pub.publish("o1", "p1");
  assert.equal(t.failKind, "TRANSIENT");
  assert.ok(t.nextCheckAt instanceof Date);
  assert.deepEqual(parse(t.errorDetail), { httpStatus: 500, code: 2, transient: true });
});

test("cuando el reintento sale bien, el detalle del fallo anterior se limpia", async () => {
  const { pub, t, tick } = setup({ start: [F({ retriable: true, detail: { code: 2, transient: true } }), { state: "DONE", externalPostId: "p9", permalink: "https://x/9" }] });
  await pub.publish("o1", "p1");
  assert.notEqual(t.errorDetail, null);
  tick(6 * MIN);
  await pub.runDueTarget("o1", "p1", "t1");
  assert.equal(t.status, "PUBLISHED");
  assert.equal(t.errorDetail, null);
  assert.equal(t.error, null);
});

test("la red falla al procesar el video: el detalle de la consulta se guarda", async () => {
  const { pub, t, tick } = setup({ check: [F({ reason: "Meta rechazó la publicación (código 100, subcódigo 2207003).", detail: { code: 100, subcode: 2207003, message: "Timeout" } })] });
  await pub.publish("o1", "p1");
  assert.equal(t.status, "PROCESSING");
  tick(6 * MIN);
  await pub.continueTarget("o1", "p1", "t1");
  assert.equal(t.status, "FAILED");
  assert.equal(parse(t.errorDetail)?.subcode, 2207003);
});

test("resultado incierto y acceso vencido también conservan el detalle", async () => {
  const unk = setup({ start: [F({ reason: "Meta no confirmó si la publicación se hizo.", outcomeUnknown: true, detail: { code: 1 } })] });
  await unk.pub.publish("o1", "p1");
  assert.equal(unk.t.failKind, "UNKNOWN");
  assert.equal(parse(unk.t.errorDetail)?.code, 1);
  const rec = setup({ start: [F({ reason: "Meta ya no permite publicar con esta cuenta. Vuelve a conectarla.", reconnect: true, detail: { code: 190, subcode: 463 } })] });
  await rec.pub.publish("o1", "p1");
  assert.equal(parse(rec.t.errorDetail)?.subcode, 463);
});

test("un fallo sin detalle (p. ej. sin respuesta de Meta) no inventa ninguno", async () => {
  const { pub, t } = setup({ start: [F({ reason: "No se pudo contactar a Meta. Intenta de nuevo.", retriable: true })] });
  await pub.publish("o1", "p1");
  assert.equal(t.errorDetail, null);
});

test("un detalle enorme o con campos desconocidos se recorta al guardarse", async () => {
  const huge = { code: 100, message: "x ".repeat(5000), userMsg: "y ".repeat(5000), token: "EAAsecreto", extra: { a: 1 } } as unknown as Detail;
  const { pub, t } = setup({ start: [F({ detail: huge })] });
  await pub.publish("o1", "p1");
  assert.ok(String(t.errorDetail).length <= 1500);
  assert.equal(String(t.errorDetail).includes("EAAsecreto"), false);
  assert.equal("extra" in (parse(t.errorDetail) ?? {}), false);
});

test("una imagen rechazada (ruta publishStep) también guarda el detalle, sin el token", async () => {
  const { pub, t, log } = setup({ kind: "POST", step: [{ ok: false, reason: `Meta rechazó la publicación (código 100, subcódigo 2207052). ${TOKEN}`, retriable: false, outcomeUnknown: false, reconnect: false, detail: { httpStatus: 400, code: 100, subcode: 2207052, message: `no se pudo bajar ${TOKEN}` } }] });
  await pub.publish("o1", "p1");
  assert.equal(t.failKind, "PERMANENT");
  assert.equal(parse(t.errorDetail)?.subcode, 2207052);
  assert.equal(JSON.stringify([t, log.fins, log.notes, log.audits]).includes(TOKEN), false);
});

test("fallo al procesar el video: tampoco se guarda el token que venga en el texto de la consulta", async () => {
  const { pub, t, log, tick } = setup({ check: [F({ reason: `rechazó ${TOKEN}`, detail: { code: 100, subcode: 2207003, message: `error con ${TOKEN}` } })] });
  await pub.publish("o1", "p1");
  tick(6 * MIN);
  await pub.continueTarget("o1", "p1", "t1");
  assert.equal(t.status, "FAILED");
  assert.equal(JSON.stringify([t, log.fins, log.notes, log.audits]).includes(TOKEN), false);
  assert.equal(parse(t.errorDetail)?.subcode, 2207003);
});

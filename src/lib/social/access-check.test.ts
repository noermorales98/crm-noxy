import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error node --test carga el .ts directo
import { AccessCheck, parseDebugToken } from "./access-check.ts";

const NOW = new Date("2026-12-10T12:00:00Z");
const DAY = 86_400_000;
type Acc = { id: string; orgId: string; name: string; network: string; tokenEnc: string | null; status: string; tokenCheckedAt: Date | null; reconnectNotifiedAt: Date | null };
type Dbg = { valid: boolean; expiresAt: Date | null; dataAccessExpiresAt: Date | null } | null;

function setup(accounts: Acc[], debug: (token: string) => Dbg | Promise<Dbg>, opts: { emailFails?: boolean; open?: (b: string) => string | null; budget?: number; batch?: number } = {}) {
  const notes: { orgId: string; accountId: string; title: string; body: string }[] = [];
  const emails: { to: string; subject: string; html: string }[] = [];
  const audits: { event: string; detail: Record<string, unknown> }[] = [];
  const errors: string[] = [];
  const db = {
    async accountsToCheck(cutoff: Date, limit: number) {
      return accounts.filter((a) => a.status === "CONNECTED" && (a.tokenCheckedAt === null || a.tokenCheckedAt < cutoff)).slice(0, limit);
    },
    async markChecked(_o: string, id: string, i: { checkedAt: Date; expiresAt: Date | null }) {
      const a = accounts.find((x) => x.id === id)!;
      a.tokenCheckedAt = i.checkedAt;
      (a as Acc & { tokenExpiresAt?: Date | null }).tokenExpiresAt = i.expiresAt;
    },
    async flagReconnect(_o: string, id: string, at: Date) {
      const a = accounts.find((x) => x.id === id)!;
      if (a.status !== "CONNECTED") return false;
      a.status = "RECONNECT_NEEDED"; a.reconnectNotifiedAt = at; a.tokenCheckedAt = at; return true;
    },
    async markWarned(_o: string, id: string, at: Date) {
      const a = accounts.find((x) => x.id === id)!;
      if (a.reconnectNotifiedAt) return false;
      a.reconnectNotifiedAt = at; return true;
    },
    async notify(orgId: string, n: { accountId: string; title: string; body: string }) { notes.push({ orgId, ...n }); },
  };
  const check = new AccessCheck({
    db,
    debug: async (t: string) => debug(t),
    open: opts.open ?? ((b: string) => `tok-${b}`),
    sendEmail: async (m: { to: string; subject: string; html: string }) => { if (opts.emailFails) throw new Error("smtp caído"); emails.push(m); },
    audit: async (_o: string, event: string, d: { detail: Record<string, unknown> }) => { audits.push({ event, detail: d.detail }); },
    contactEmail: "info@noxy.digital",
    now: () => NOW,
    batchSize: opts.batch,
    onError: (w: string) => errors.push(w),
  });
  return { check, accounts, notes, emails, audits, errors };
}
const A = (id: string, over: Partial<Acc> = {}): Acc => ({ id, orgId: "o1", name: `Cuenta ${id}`, network: "INSTAGRAM", tokenEnc: `box-${id}`, status: "CONNECTED", tokenCheckedAt: null, reconnectNotifiedAt: null, ...over });
const VALID = { valid: true, expiresAt: null, dataAccessExpiresAt: new Date(NOW.getTime() + 60 * DAY) };

test("token vencido o revocado → «Reconectar», una notificación, un correo y auditoría", async () => {
  const { check, accounts, notes, emails, audits } = setup([A("a")], () => ({ valid: false, expiresAt: null, dataAccessExpiresAt: null }));
  const r = await check.run();
  assert.deepEqual({ checked: r.checked, flagged: r.flagged }, { checked: 1, flagged: 1 });
  assert.equal(accounts[0].status, "RECONNECT_NEEDED");
  assert.equal(notes.length, 1);
  assert.match(notes[0].body, /Cuenta a/);
  assert.equal(emails.length, 1);
  assert.equal(emails[0].to, "info@noxy.digital");
  assert.equal(audits[0].event, "ACCESS_EXPIRED");
});

test("una segunda pasada no repite aviso, correo ni auditoría", async () => {
  const { check, notes, emails, audits } = setup([A("a")], () => ({ valid: false, expiresAt: null, dataAccessExpiresAt: null }));
  await check.run();
  const again = await check.run();
  assert.equal(again.checked, 0);
  assert.deepEqual([notes.length, emails.length, audits.length], [1, 1, 1]);
});

test("acceso sano: se anota la revisión y la fecha de vencimiento, sin avisar", async () => {
  const exp = new Date(NOW.getTime() + 40 * DAY);
  const { check, accounts, notes } = setup([A("a")], () => ({ valid: true, expiresAt: exp, dataAccessExpiresAt: exp }));
  const r = await check.run();
  assert.equal(r.flagged, 0);
  assert.equal(accounts[0].status, "CONNECTED");
  assert.equal(accounts[0].tokenCheckedAt?.getTime(), NOW.getTime());
  assert.equal((accounts[0] as unknown as { tokenExpiresAt: Date }).tokenExpiresAt.getTime(), exp.getTime());
  assert.equal(notes.length, 0);
});

test("a menos de 7 días de vencer avisa una sola vez, sin cambiar el estado de la cuenta", async () => {
  const soon = new Date(NOW.getTime() + 3 * DAY);
  const { check, accounts, notes, emails } = setup([A("a")], () => ({ valid: true, expiresAt: soon, dataAccessExpiresAt: soon }));
  const r = await check.run();
  assert.equal(r.warned, 1);
  assert.equal(accounts[0].status, "CONNECTED");
  assert.equal(notes.length, 1);
  assert.match(notes[0].title, /pronto|vence/i);
  assert.equal(emails.length, 1);
  accounts[0].tokenCheckedAt = new Date(NOW.getTime() - 2 * DAY); // otro día
  await check.run();
  assert.equal(notes.length, 1, "no se repite el aviso previo");
});

test("el vencimiento del acceso a datos también cuenta, aunque el token no venza", async () => {
  const soon = new Date(NOW.getTime() + 2 * DAY);
  const { check, notes } = setup([A("a")], () => ({ valid: true, expiresAt: null, dataAccessExpiresAt: soon }));
  assert.equal((await check.run()).warned, 1);
  assert.equal(notes.length, 1);
});

test("si Meta no responde, la cuenta NO se marca y se vuelve a intentar", async () => {
  const { check, accounts, notes } = setup([A("a")], () => null);
  const r = await check.run();
  assert.deepEqual({ checked: r.checked, flagged: r.flagged, unknown: r.unknown }, { checked: 1, flagged: 0, unknown: 1 });
  assert.equal(accounts[0].status, "CONNECTED");
  assert.equal(accounts[0].tokenCheckedAt, null, "sin revisión anotada para reintentar");
  assert.equal(notes.length, 0);
});

test("un token que no se puede descifrar se trata como acceso perdido, sin llamar a Meta", async () => {
  let calls = 0;
  const { check, accounts } = setup([A("a")], () => { calls++; return VALID; }, { open: () => null });
  const r = await check.run();
  assert.equal(r.flagged, 1);
  assert.equal(calls, 0);
  assert.equal(accounts[0].status, "RECONNECT_NEEDED");
});

test("si el correo falla, la cuenta igual queda marcada y avisada en la app", async () => {
  const { check, accounts, notes, errors } = setup([A("a")], () => ({ valid: false, expiresAt: null, dataAccessExpiresAt: null }), { emailFails: true });
  await check.run();
  assert.equal(accounts[0].status, "RECONNECT_NEEDED");
  assert.equal(notes.length, 1);
  assert.deepEqual(errors, ["email"]);
});

test("un error al revisar una cuenta no frena a las demás", async () => {
  const { check, accounts, errors } = setup([A("a"), A("b")], (t: string) => { if (t === "tok-box-a") throw new Error("boom"); return VALID; });
  const r = await check.run();
  assert.equal(r.checked, 2);
  assert.equal(accounts[1].tokenCheckedAt?.getTime(), NOW.getTime());
  assert.deepEqual(errors, ["check"]);
});

test("las cuentas desconectadas o ya en «Reconectar» no se revisan", async () => {
  const { check } = setup([A("a", { status: "DISCONNECTED" }), A("b", { status: "RECONNECT_NEEDED" })], () => VALID);
  assert.equal((await check.run()).checked, 0);
});

test("lote acotado: avisa que quedan cuentas por revisar", async () => {
  const { check } = setup([A("a"), A("b"), A("c")], () => VALID, { batch: 2 });
  const r = await check.run();
  assert.deepEqual({ checked: r.checked, remaining: r.remaining }, { checked: 2, remaining: true });
  const r2 = await check.run();
  assert.deepEqual({ checked: r2.checked, remaining: r2.remaining }, { checked: 1, remaining: false });
});

test("parseDebugToken: lee is_valid y las fechas (0 = nunca vence) y rechaza lo ilegible", () => {
  const ok = parseDebugToken({ data: { is_valid: true, expires_at: 0, data_access_expires_at: 1796000000 } });
  assert.equal(ok?.valid, true);
  assert.equal(ok?.expiresAt, null);
  assert.equal(ok?.dataAccessExpiresAt?.getTime(), 1796000000 * 1000);
  assert.equal(parseDebugToken({ data: { is_valid: false } })?.valid, false);
  assert.equal(parseDebugToken({ data: { is_valid: "sí" } }), null);
  assert.equal(parseDebugToken(null), null);
  assert.equal(parseDebugToken({}), null);
});

test("si Meta dice que el acceso a datos ya terminó, se marca «Reconectar» aunque el token siga válido", async () => {
  const gone = new Date(NOW.getTime() - DAY);
  const { check, accounts } = setup([A("a")], () => ({ valid: true, expiresAt: null, dataAccessExpiresAt: gone }));
  assert.equal((await check.run()).flagged, 1);
  assert.equal(accounts[0].status, "RECONNECT_NEEDED");
});

test("dos pasadas a la vez sobre la misma cuenta avisan una sola vez", async () => {
  const { check, notes, emails, audits } = setup([A("a")], () => ({ valid: false, expiresAt: null, dataAccessExpiresAt: null }));
  await Promise.all([check.run(), check.run()]);
  assert.deepEqual([notes.length, emails.length, audits.length], [1, 1, 1]);
});

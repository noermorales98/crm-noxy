import test from "node:test";
import assert from "node:assert/strict";
import {
  completeFollowUp,
  undoFollowUp,
  followUpBodySchema,
  UndoConflictError,
  type FollowUpDeps,
} from "./follow-up-complete.ts";

type Deal = { id: string; organizationId: string; followUpAt: Date | null; followUpNotifiedAt: Date | null };
type Act = { id: string; type: string; description: string; dealId: string; organizationId: string; createdById: string | null; createdAt: Date };

const NOW = new Date("2026-12-18T10:00:00.000Z");
const FU = new Date("2026-12-17T09:00:00.000Z");

function makeDb(deals: Deal[], acts: Act[] = []) {
  let n = 0;
  const deps: FollowUpDeps = {
    async findDeal(organizationId, dealId) {
      const d = deals.find((x) => x.id === dealId && x.organizationId === organizationId);
      return d ? { id: d.id, followUpAt: d.followUpAt } : null;
    },
    async clearFollowUpIfSet(dealId, organizationId) {
      const d = deals.find((x) => x.id === dealId && x.organizationId === organizationId);
      if (!d || d.followUpAt === null) return false;
      d.followUpAt = null;
      return true;
    },
    async restoreFollowUpIfNull(dealId, organizationId, value) {
      const d = deals.find((x) => x.id === dealId && x.organizationId === organizationId);
      if (!d || d.followUpAt !== null) return false;
      d.followUpAt = value;
      return true;
    },
    async createActivity(data) {
      const a: Act = { id: `act${++n}`, createdAt: NOW, ...data };
      acts.push(a);
      return { id: a.id };
    },
    async deleteDoneActivityIfRecent({ id, dealId, organizationId, description, createdAfter }) {
      const i = acts.findIndex(
        (a) =>
          a.id === id && a.dealId === dealId && a.organizationId === organizationId &&
          a.type === "NOTA" && a.description === description && a.createdAt.getTime() >= createdAfter.getTime(),
      );
      if (i < 0) return false;
      acts.splice(i, 1);
      return true;
    },
  };
  return { deps, deals, acts };
}

const mkDeal = (over: Partial<Deal> = {}): Deal => ({
  id: "d1", organizationId: "o1", followUpAt: FU, followUpNotifiedAt: FU, ...over,
});

test("complete: limpia followUpAt, crea NOTA y no toca followUpNotifiedAt", async () => {
  const { deps, deals, acts } = makeDb([mkDeal()]);
  const r = await completeFollowUp(deps, { organizationId: "o1", dealId: "d1", userId: "u1", now: NOW });
  assert.deepEqual(r, { ok: true, previousFollowUpAt: FU.toISOString(), activityId: "act1" });
  assert.equal(deals[0].followUpAt, null);
  assert.equal(deals[0].followUpNotifiedAt, FU);
  assert.equal(acts.length, 1);
  assert.equal(acts[0].type, "NOTA");
  assert.equal(acts[0].description, "Seguimiento hecho");
  assert.equal(acts[0].createdById, "u1");
  assert.equal(acts[0].dealId, "d1");
  assert.equal(acts[0].organizationId, "o1");
});

test("complete: deal de otra organización -> 404 sin cambios", async () => {
  const { deps, deals, acts } = makeDb([mkDeal({ organizationId: "o2" })]);
  const r = await completeFollowUp(deps, { organizationId: "o1", dealId: "d1", userId: "u1", now: NOW });
  assert.deepEqual(r, { ok: false, status: 404 });
  assert.equal(deals[0].followUpAt, FU);
  assert.equal(acts.length, 0);
});

test("complete: deal sin seguimiento -> 409 sin actividad", async () => {
  const { deps, acts } = makeDb([mkDeal({ followUpAt: null })]);
  const r = await completeFollowUp(deps, { organizationId: "o1", dealId: "d1", userId: "u1", now: NOW });
  assert.deepEqual(r, { ok: false, status: 409 });
  assert.equal(acts.length, 0);
});

test("undo: restaura la fecha y borra la actividad", async () => {
  const { deps, deals, acts } = makeDb([mkDeal()]);
  const c = await completeFollowUp(deps, { organizationId: "o1", dealId: "d1", userId: "u1", now: NOW });
  assert.ok(c.ok);
  const later = new Date(NOW.getTime() + 60_000);
  const r = await undoFollowUp(deps, { organizationId: "o1", dealId: "d1", previousFollowUpAt: c.previousFollowUpAt, activityId: c.activityId, now: later });
  assert.deepEqual(r, { ok: true });
  assert.equal(deals[0].followUpAt?.toISOString(), FU.toISOString());
  assert.equal(acts.length, 0);
});

test("undo: previousFollowUpAt null deja la fecha en null", async () => {
  const { deps, deals } = makeDb([mkDeal({ followUpAt: null })], [
    { id: "a1", type: "NOTA", description: "Seguimiento hecho", dealId: "d1", organizationId: "o1", createdById: null, createdAt: NOW },
  ]);
  const r = await undoFollowUp(deps, { organizationId: "o1", dealId: "d1", previousFollowUpAt: null, activityId: "a1", now: NOW });
  assert.deepEqual(r, { ok: true });
  assert.equal(deals[0].followUpAt, null);
});

const goodAct: Act = { id: "a1", type: "NOTA", description: "Seguimiento hecho", dealId: "d1", organizationId: "o1", createdById: "u1", createdAt: NOW };

for (const [name, act, now] of [
  ["de otro deal", { ...goodAct, dealId: "d2" }, NOW],
  ["de otra organización", { ...goodAct, organizationId: "o2" }, NOW],
  ["de otro tipo", { ...goodAct, type: "LLAMADA" }, NOW],
  ["con otra descripción", { ...goodAct, description: "Otra nota" }, NOW],
  ["de hace más de 10 min", goodAct, new Date(NOW.getTime() + 10 * 60_000 + 1)],
  ["inexistente", { ...goodAct, id: "zzz" }, NOW],
] as const) {
  test(`undo: actividad ${name} -> 404 sin tocar fecha ni actividad`, async () => {
    const deal = mkDeal({ followUpAt: null });
    const { deps, deals, acts } = makeDb([deal], [act]);
    const r = await undoFollowUp(deps, { organizationId: "o1", dealId: "d1", previousFollowUpAt: FU.toISOString(), activityId: "a1", now });
    assert.deepEqual(r, { ok: false, status: 404 });
    assert.equal(deals[0].followUpAt, null);
    assert.equal(acts.length, 1);
  });
}

test("undo: justo en el límite de 10 min se acepta", async () => {
  const { deps } = makeDb([mkDeal({ followUpAt: null })], [goodAct]);
  const r = await undoFollowUp(deps, { organizationId: "o1", dealId: "d1", previousFollowUpAt: FU.toISOString(), activityId: "a1", now: new Date(NOW.getTime() + 10 * 60_000) });
  assert.deepEqual(r, { ok: true });
});

test("undo: deal ajeno -> 404", async () => {
  const { deps, acts } = makeDb([mkDeal({ organizationId: "o2" })], [goodAct]);
  const r = await undoFollowUp(deps, { organizationId: "o1", dealId: "d1", previousFollowUpAt: FU.toISOString(), activityId: "a1", now: NOW });
  assert.deepEqual(r, { ok: false, status: 404 });
  assert.equal(acts.length, 1);
});

test("complete: pierde la carrera (clear condicional false) -> 409 y ninguna actividad", async () => {
  const { deps, acts } = makeDb([mkDeal()]);
  deps.clearFollowUpIfSet = async () => false;
  const r = await completeFollowUp(deps, { organizationId: "o1", dealId: "d1", userId: "u1", now: NOW });
  assert.deepEqual(r, { ok: false, status: 409 });
  assert.equal(acts.length, 0);
});

test("undo: delete condicional reporta 0 (undo concurrente) -> 404 sin tocar la fecha", async () => {
  const { deps, deals } = makeDb([mkDeal({ followUpAt: null })], [goodAct]);
  deps.deleteDoneActivityIfRecent = async () => false;
  const r = await undoFollowUp(deps, { organizationId: "o1", dealId: "d1", previousFollowUpAt: FU.toISOString(), activityId: "a1", now: NOW });
  assert.deepEqual(r, { ok: false, status: 404 });
  assert.equal(deals[0].followUpAt, null);
});

test("undo: deal con fecha nueva -> 409, actividad intacta y fecha sin cambiar", async () => {
  const NEW = new Date("2026-12-25T09:00:00.000Z");
  const { deps, deals, acts } = makeDb([mkDeal({ followUpAt: NEW })], [goodAct]);
  const r = await undoFollowUp(deps, { organizationId: "o1", dealId: "d1", previousFollowUpAt: FU.toISOString(), activityId: "a1", now: NOW });
  assert.deepEqual(r, { ok: false, status: 409 });
  assert.equal(acts.length, 1);
  assert.equal(deals[0].followUpAt, NEW);
});

test("undo: fecha fijada entre la lectura y la escritura -> lanza UndoConflictError (rollback)", async () => {
  const { deps } = makeDb([mkDeal({ followUpAt: null })], [goodAct]);
  deps.restoreFollowUpIfNull = async () => false;
  await assert.rejects(
    undoFollowUp(deps, { organizationId: "o1", dealId: "d1", previousFollowUpAt: FU.toISOString(), activityId: "a1", now: NOW }),
    UndoConflictError,
  );
});

test("schema: acepta complete y undo válidos", () => {
  assert.ok(followUpBodySchema.safeParse({ action: "complete" }).success);
  assert.ok(followUpBodySchema.safeParse({ action: "undo", previousFollowUpAt: null, activityId: "a1" }).success);
  assert.ok(followUpBodySchema.safeParse({ action: "undo", previousFollowUpAt: FU.toISOString(), activityId: "a1" }).success);
});

test("schema: rechaza cuerpos inválidos", () => {
  for (const bad of [
    {},
    { action: "otra" },
    { action: "undo" },
    { action: "undo", previousFollowUpAt: "ayer", activityId: "a1" },
    { action: "undo", previousFollowUpAt: null },
    { action: "undo", previousFollowUpAt: null, activityId: "" },
    null,
    "complete",
  ]) {
    assert.equal(followUpBodySchema.safeParse(bad).success, false, JSON.stringify(bad));
  }
});

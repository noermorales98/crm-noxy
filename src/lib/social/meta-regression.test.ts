// Pruebas de caracterización de Meta (fase 0 multi-red). Se escribieron SOBRE el código anterior al cambio y
// no se modifican después: si una falla, Facebook o Instagram cambiaron de comportamiento.
import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error node --test carga el .ts directo
import { NETWORK_LABEL, captionLimit, composerBlock, limitOf } from "./ui-rules.ts";
// @ts-expect-error node --test carga el .ts directo
import { createPrismaAccessDb } from "./access-db.factory.ts";
// @ts-expect-error node --test carga el .ts directo
import { createPrismaMetricsDb } from "./metrics-db.factory.ts";

test("límites de texto de Meta: Instagram 2200, Facebook 63206", () => {
  assert.equal(limitOf("INSTAGRAM"), 2200);
  assert.equal(limitOf("FACEBOOK"), 63206);
  assert.equal(captionLimit(["INSTAGRAM"]), 2200);
  assert.equal(captionLimit(["FACEBOOK"]), 63206);
  assert.equal(captionLimit(["FACEBOOK", "INSTAGRAM"]), 2200);
  assert.equal(captionLimit([]), 0);
});

test("etiquetas de Meta", () => {
  assert.equal(NETWORK_LABEL.INSTAGRAM, "Instagram");
  assert.equal(NETWORK_LABEL.FACEBOOK, "Facebook");
});

const now = new Date("2026-12-10T12:00:00Z");
const base = { hasImage: true, kind: "POST" as const, accountIds: ["a1"], networks: ["INSTAGRAM"], mode: "same" as const, text: "hola", texts: {}, when: "now" as const, scheduledAt: null, now, busy: false };

test("composerBlock con Meta: mismos mensajes que antes", () => {
  assert.equal(composerBlock(base), null);
  assert.equal(composerBlock({ ...base, busy: true }), "Publicando…");
  assert.equal(composerBlock({ ...base, hasImage: false }), "Elige una imagen.");
  assert.equal(composerBlock({ ...base, accountIds: [], networks: [] }), "Elige al menos una cuenta.");
  assert.equal(composerBlock({ ...base, text: "  " }), "Escribe el texto.");
  assert.equal(composerBlock({ ...base, text: "x".repeat(2201) }), `El texto supera el límite de ${(2200).toLocaleString("es")} caracteres.`);
  assert.equal(composerBlock({ ...base, networks: ["FACEBOOK"], text: "x".repeat(2201) }), null);
  assert.equal(composerBlock({ ...base, networks: ["FACEBOOK"], text: "x".repeat(63207) }), `El texto supera el límite de ${(63206).toLocaleString("es")} caracteres.`);
  const diff = { ...base, mode: "diff" as const, accountIds: ["a1", "a2"], networks: ["INSTAGRAM", "FACEBOOK"], text: "" };
  assert.equal(composerBlock({ ...diff, texts: { a2: "ok" } }), "Falta el texto de Instagram.");
  assert.equal(composerBlock({ ...diff, texts: { a1: "ok" } }), "Falta el texto de Facebook.");
  assert.equal(composerBlock({ ...diff, texts: { a1: "x".repeat(2201), a2: "ok" } }), `El texto de Instagram supera el límite de ${(2200).toLocaleString("es")} caracteres.`);
  assert.equal(composerBlock({ ...diff, texts: { a1: "ok", a2: "ok" } }), null);
});

// Cliente de Prisma simulado: captura los argumentos reales de `findMany` y devuelve filas fijas.
function fakeClient(rows: Record<string, unknown>[]) {
  const calls: { where: Record<string, unknown>; select: Record<string, unknown>; orderBy: unknown; take: number }[] = [];
  const client = {
    socialAccount: {
      async findMany(args: (typeof calls)[number]) {
        calls.push(args);
        return rows;
      },
    },
  };
  return { client: client as never, calls };
}

test("accountsToCheck: solo conectadas, sin revisar desde el corte, más atrasadas primero, con tope y filas con la forma de siempre", async () => {
  const cutoff = new Date("2026-12-09T00:00:00Z");
  const { client, calls } = fakeClient([{ id: "a1", organizationId: "o1", name: "Marca", network: "INSTAGRAM", accessTokenEnc: "enc" }]);
  const out = await createPrismaAccessDb(client).accountsToCheck(cutoff, 51);
  assert.deepEqual(out, [{ id: "a1", orgId: "o1", name: "Marca", network: "INSTAGRAM", tokenEnc: "enc" }]);
  const q = calls[0];
  assert.equal(q.where.status, "CONNECTED");
  assert.deepEqual(q.where.OR, [{ tokenCheckedAt: null }, { tokenCheckedAt: { lt: cutoff } }]);
  assert.deepEqual(q.orderBy, { tokenCheckedAt: "asc" });
  assert.equal(q.take, 51);
  assert.deepEqual(q.select, { id: true, organizationId: true, name: true, network: true, accessTokenEnc: true });
});

test("accountsToMeasure: solo conectadas, sin medir desde el corte, orden, tope y filas con la forma de siempre", async () => {
  const since = new Date("2026-12-09T00:00:00Z");
  const { client, calls } = fakeClient([{ id: "a1", organizationId: "o1", contentClientId: "c1", network: "FACEBOOK", externalId: "x1", accessTokenEnc: "enc", scopes: "pages_read_engagement" }]);
  const db = createPrismaMetricsDb(client);
  const out = await db.accountsToMeasure(20, since, undefined);
  assert.deepEqual(out, [{ id: "a1", orgId: "o1", clientId: "c1", network: "FACEBOOK", externalId: "x1", tokenEnc: "enc", scopes: "pages_read_engagement" }]);
  const q = calls[0];
  assert.equal(q.where.status, "CONNECTED");
  assert.deepEqual(q.where.OR, [{ insightsCheckedAt: null }, { insightsCheckedAt: { lt: since } }]);
  assert.deepEqual(q.orderBy, [{ insightsCheckedAt: { sort: "asc", nulls: "first" } }, { createdAt: "asc" }]);
  assert.equal(q.take, 20);
  assert.equal("organizationId" in q.where, false);
  await db.accountsToMeasure(5, since, { orgId: "o1", clientId: "c1" });
  assert.equal(calls[1].where.organizationId, "o1");
  assert.equal(calls[1].where.contentClientId, "c1");
});

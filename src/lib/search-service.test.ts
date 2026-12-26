import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { ALL_PERMISSIONS, MEMBER_DEFAULT_PERMISSIONS, type ModulePermissions } from "./permissions.ts";
import { HIT_PERMISSION, searchCrm, searchableTypes, type SearchDb } from "./search-service.ts";

type Call = { model: string; where: Record<string, unknown>; select: Record<string, unknown>; take: number };

/** Base simulada: apunta cada consulta y devuelve las filas dadas para ese modelo. */
function fakeDb(rows: Record<string, unknown[] | Error | ((where: string) => unknown[])> = {}) {
  const calls: Call[] = [];
  const db = new Proxy({}, {
    get: (_target, model: string) => ({
      findMany: async (args: Omit<Call, "model">) => {
        calls.push({ model, ...args });
        const found = rows[model] ?? [];
        if (found instanceof Error) throw found;
        return typeof found === "function" ? found(JSON.stringify(args.where)) : found;
      },
    }),
  }) as SearchDb;
  return { db, calls };
}
const only = (...modules: (keyof ModulePermissions)[]): ModulePermissions => Object.fromEntries(Object.keys(ALL_PERMISSIONS).map((key) => [key, modules.includes(key as keyof ModulePermissions)])) as ModulePermissions;
const quiet = async <T>(run: () => Promise<T>) => {
  const original = console.error;
  console.error = () => {};
  try {
    return await run();
  } finally {
    console.error = original;
  }
};

test("cada consulta lleva la organización abierta y un tope de filas", async () => {
  const { db, calls } = fakeDb();
  await searchCrm(db, { organizationId: "orgA", userId: "yo", role: "OWNER", permissions: null }, "ana");
  assert.deepEqual(new Set(calls.map((call) => call.model)).size, Object.keys(HIT_PERMISSION).length);
  for (const call of calls) {
    assert.equal(call.where.organizationId, "orgA", call.model);
    if (call.model === "aiConversation") assert.equal(call.where.userId, "yo", "ni la dueña ve los chats de otra persona");
    assert.ok(call.take > 0 && call.take <= 12, `${call.model} sin tope`);
  }
});

test("un módulo sin permiso ni siquiera se consulta", async () => {
  const member = fakeDb();
  await searchCrm(member.db, { organizationId: "orgA", role: "MEMBER", permissions: MEMBER_DEFAULT_PERMISSIONS }, "ana");
  const models = member.calls.map((call) => call.model);
  for (const hidden of ["kbPage", "email", "contentClient"]) assert.ok(!models.includes(hidden), hidden);
  assert.ok(models.includes("contact"));

  const docs = fakeDb();
  await searchCrm(docs.db, { organizationId: "orgA", role: "MEMBER", permissions: only("kb") }, "ana");
  assert.deepEqual(docs.calls.map((call) => call.model), ["kbPage"]);

  const nobody = fakeDb();
  assert.deepEqual(await searchCrm(nobody.db, { organizationId: "orgA", role: "MEMBER", permissions: only() }, "ana"), { hits: [], failed: [] });
  assert.equal(nobody.calls.length, 0);
});

test("la Bóveda no se busca: ni con su permiso, ni sus clientes, ni sus datos", async () => {
  assert.deepEqual(searchableTypes("MEMBER", only("vault")), []);
  const { db, calls } = fakeDb({ client: [{ id: "c1", name: "Acme", isActive: true }] });
  const { hits } = await searchCrm(db, { organizationId: "orgA", role: "OWNER", permissions: null }, "acme");
  const client = calls.find((call) => call.model === "client")!;
  assert.equal(client.where.listedInClients, true, "los que solo viven en la Bóveda no salen");
  assert.deepEqual(Object.keys(client.select).sort(), ["id", "isActive", "name"]);
  assert.ok(hits.every((hit) => !hit.href.startsWith("/boveda")));
  assert.ok(!JSON.stringify(calls).toLowerCase().includes("vault"));
});

test("busca por palabras en varios campos y pone delante lo que empieza por lo escrito", async () => {
  const contact = (id: string, firstName: string, lastName: string) => ({ id, firstName, lastName, email: `${id}@x.mx`, phone: null, company: null });
  const { db, calls } = fakeDb({ contact: [contact("1", "Mariana", "Ruiz"), contact("2", "Ana", "López")] });
  const { hits } = await searchCrm(db, { organizationId: "orgA", role: "MEMBER", permissions: only("crm") }, "ana lopez");
  assert.equal(hits[0].title, "Ana López");
  assert.equal(hits[0].email, "2@x.mx");
  const and = (calls.find((call) => call.model === "contact")!.where.AND as { AND?: unknown[] }[])[1].AND!;
  assert.equal(and.length, 2, "una condición por palabra");
});

test("los contactos de una empresa con contactos ocultos quedan fuera", async () => {
  const { db, calls } = fakeDb();
  await searchCrm(db, { organizationId: "orgA", role: "OWNER", permissions: null }, "ana");
  assert.match(JSON.stringify(calls.find((call) => call.model === "contact")!.where), /"hideContacts":false/);
});

test("una letra no busca en la base", async () => {
  const { db, calls } = fakeDb();
  assert.deepEqual(await searchCrm(db, { organizationId: "orgA", role: "OWNER", permissions: null }, " a "), { hits: [], failed: [] });
  assert.equal(calls.length, 0);
});

test("si falla un tipo, los demás salen y se dice cuál faltó; si fallan todos, es un fallo", async () => {
  const partial = fakeDb({ kbPage: new Error("lento"), company: [{ id: "e1", name: "Acme", industry: null }] });
  const result = await quiet(() => searchCrm(partial.db, { organizationId: "orgA", role: "OWNER", permissions: null }, "acme"));
  assert.deepEqual(result.failed, ["kb"]);
  assert.equal(result.hits[0].title, "Acme");
  const down = fakeDb({ kbPage: new Error("caída") });
  await assert.rejects(() => searchCrm(down.db, { organizationId: "orgA", role: "MEMBER", permissions: only("kb") }, "acme"), /caída/);
});

test("la ruta exige sesión y organización, y pasa rol y permisos de la sesión", () => {
  const route = readFileSync(new URL("../../app/api/search/route.ts", import.meta.url), "utf8");
  assert.match(route, /status: 401/);
  assert.match(route, /role: session\.role, permissions: session\.permissions/);
  assert.doesNotMatch(route, /searchParams\.get\("(org|role)/);
});

test("los chats del asistente: solo los propios, con permiso, por nombre, agente o mensajes", async () => {
  const chat = (id: string, title: string, agentId: string | null) => ({ id, title, agentId, updatedAt: new Date("2026-12-20T18:00:00Z") });
  const { db, calls } = fakeDb({ aiConversation: (where) => (where.includes("notIn") ? [chat("1", "⏰ Mi día", null)] : [chat("2", "Ferrer: cuotas", "agenda")]) });
  const scope = { organizationId: "orgA", role: "MEMBER" as const, permissions: only("assistant") };
  const { hits } = await searchCrm(db, { ...scope, userId: "yo" }, "ferrer");
  assert.equal(calls.length, 2, "por nombre y luego por mensajes");
  for (const call of calls) assert.deepEqual([call.where.userId, call.where.organizationId], ["yo", "orgA"]);
  assert.doesNotMatch(JSON.stringify(calls[0].where), /content/, "el nombre se busca aparte");
  assert.match(JSON.stringify(calls[1].where), /"notIn":\["2"\][\s\S]*"messages":\{"some":\{"content":\{"contains":"ferrer"/);
  assert.deepEqual(hits.map((hit) => [hit.title, hit.href]), [["Ferrer: cuotas", "/assistant/2"], ["Mi día", "/assistant/1"]]);
  assert.match(hits[0].subtitle!, /^Sunny, Agenda · 20 dic 2026$/);
  assert.match(hits[1].subtitle!, /Lo dice en los mensajes$/);

  const agent = fakeDb();
  await searchCrm(agent.db, { ...scope, userId: "yo" }, "sunny");
  assert.match(JSON.stringify(agent.calls[0].where), /"agentId":\{"in":\["agenda"\]\}/);

  for (const [who, permissions] of [[undefined, only("assistant")], ["yo", only("crm")]] as const) {
    const hidden = fakeDb();
    await searchCrm(hidden.db, { ...scope, permissions, userId: who }, "ferrer");
    assert.ok(!hidden.calls.some((call) => call.model === "aiConversation"));
  }
  assert.match(readFileSync(new URL("../../app/api/search/route.ts", import.meta.url), "utf8"), /userId: session\.user\.id/);
});

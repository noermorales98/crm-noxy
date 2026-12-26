import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { ALL_PERMISSIONS, MEMBER_DEFAULT_PERMISSIONS, type ModulePermissions } from "./permissions.ts";
import { HIT_PERMISSION, searchCrm, searchableTypes, type SearchDb } from "./search-service.ts";

type Call = { model: string; where: Record<string, unknown>; select: Record<string, unknown>; take: number };

/** Base simulada: apunta cada consulta y devuelve las filas dadas para ese modelo. */
function fakeDb(rows: Record<string, unknown[] | Error> = {}) {
  const calls: Call[] = [];
  const db = new Proxy({}, {
    get: (_target, model: string) => ({
      findMany: async (args: Omit<Call, "model">) => {
        calls.push({ model, ...args });
        const found = rows[model] ?? [];
        if (found instanceof Error) throw found;
        return found;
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
  await searchCrm(db, { organizationId: "orgA", role: "OWNER", permissions: null }, "ana");
  assert.equal(calls.length, Object.keys(HIT_PERMISSION).length);
  for (const call of calls) {
    assert.equal(call.where.organizationId, "orgA", call.model);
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

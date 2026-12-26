import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { pickClient, readProjectFields, type ProjectForm } from "./project-form.ts";

const empty: ProjectForm = { name: "", description: "", icon: "folder", companyId: "", clientId: "", contactId: "", emailAccountCompanyId: "" };
const clients = [
  { id: "c1", name: "Uno", company: { id: "e1" }, contact: { id: "p1" } },
  { id: "c2", name: "Dos", company: { id: "e2" }, contact: null },
];

test("elegir un cliente rellena su empresa y su contacto", () => {
  const form = pickClient(empty, "c1", clients);
  assert.deepEqual([form.clientId, form.companyId, form.contactId], ["c1", "e1", "p1"]);
});

test("cambiar de cliente no deja los datos del anterior", () => {
  const form = pickClient(pickClient(empty, "c1", clients), "c2", clients);
  assert.deepEqual([form.clientId, form.companyId, form.contactId], ["c2", "e2", ""]);
});

test("quitar un cliente y elegir otro tampoco deja los datos del primero", () => {
  const removed = pickClient(pickClient(empty, "c1", clients), "", clients);
  const form = pickClient(removed, "c2", clients, "c1");
  assert.deepEqual([form.clientId, form.companyId, form.contactId], ["c2", "e2", ""]);
});

test("lo elegido a mano no se pisa, y quitar el cliente no borra nada", () => {
  const manual = pickClient({ ...empty, companyId: "otra" }, "c1", clients);
  assert.deepEqual([manual.companyId, manual.contactId], ["otra", "p1"]);
  const cleared = pickClient(manual, "", clients);
  assert.deepEqual([cleared.clientId, cleared.companyId, cleared.contactId], ["", "otra", "p1"]);
});

test("el servidor limpia los datos y rechaza nombres vacíos, largos y tipos raros", () => {
  assert.deepEqual(readProjectFields({ name: "  Web  ", description: " ", companyId: "", organizationId: "ajena" }), { ok: true, data: { name: "Web", description: null, companyId: null } });
  for (const bad of [null, "x", { name: "  " }, { name: null }, { name: "a".repeat(191) }, { name: 3 }, { name: "Web", icon: {} }]) assert.equal(readProjectFields(bad).ok, false, JSON.stringify(bad)?.slice(0, 40));
  // Editar solo la descripción no obliga a mandar el nombre.
  assert.deepEqual(readProjectFields({ description: "x" }), { ok: true, data: { description: "x" } });
});

test("crear y editar leen los datos igual, y crear exige el nombre y responde en español", () => {
  const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
  const create = read("app/api/projects/route.ts");
  assert.match(create, /readProjectFields\(/);
  assert.match(read("app/api/projects/[id]/route.ts"), /readProjectFields\(fields\)/);
  assert.match(create, /if \(!name\) return/);
  assert.doesNotMatch(create, /"(Unauthorized|No organization context|Project name is required|Internal Server Error)"/);
});

test("un deal en pesos se guarda en pesos", () => {
  const route = readFileSync(new URL("../../app/api/deals/route.ts", import.meta.url), "utf8");
  assert.match(route.slice(route.indexOf("prisma.deal.create"), route.indexOf("export async function PATCH")), /currency: currency === "MXN" \? "MXN" : "USD"/);
});

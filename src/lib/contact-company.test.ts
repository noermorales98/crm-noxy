import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { contactCompany, groupByCompany, matchCompany, matchesWords, readContactInput, withCompanyName } from "./contact-company.ts";

test("la ficha manda sobre el nombre escrito a mano", () => {
  assert.equal(contactCompany({ company: { name: "Ficha" }, companyName: "Texto" }), "Ficha");
  assert.equal(contactCompany({ company: null, companyName: " Texto " }), "Texto");
  assert.equal(contactCompany({ company: null, companyName: "  " }), null);
});

test("reconoce una empresa existente sin mirar tildes ni mayúsculas", () => {
  const companies = [{ id: "1", name: "Clínica Sol" }];
  assert.equal(matchCompany(companies, "clinica sol ")?.id, "1");
  assert.equal(matchCompany(companies, "clinica"), null);
  assert.equal(matchCompany(companies, ""), null);
});

test("busca por palabras sueltas en cualquier orden", () => {
  assert.ok(matchesWords("acme ana", "Ana", "López", "ACMÉ"));
  assert.ok(!matchesWords("acme ana", "Ana", null));
  assert.ok(matchesWords("", "Ana"));
});

test("agrupa sin mezclar fichas con el mismo nombre y deja «sin empresa» al final", () => {
  const groups = groupByCompany([
    { n: 1 },
    { n: 2, companyName: "zeta" },
    { n: 3, companyName: "Zeta" },
    { n: 4, company: { id: "a", name: "Beta" } },
    { n: 5, company: { id: "b", name: "Beta" } },
    { n: 6, companyName: "constructor" },
  ] as never[]) as unknown as { key: string; name: string | null; items: { n: number }[] }[];
  assert.deepEqual(groups.map((g) => [g.name, g.items.map((i) => i.n)]), [["Beta", [4]], ["Beta", [5]], ["constructor", [6]], ["zeta", [2, 3]], [null, [1]]]);
});

test("el cuerpo de un contacto: nombre obligatorio, vacíos a null, ausentes sin tocar y ficha sobre texto", () => {
  assert.equal(readContactInput({ firstName: "  " }).ok, false);
  assert.equal(readContactInput(null).ok, false);
  const free = readContactInput({ firstName: " Ana ", email: "", companyId: null, companyName: " Taller Luna " });
  assert.ok(free.ok);
  assert.deepEqual(free.data, { firstName: "Ana", lastName: undefined, email: null, phone: undefined, companyId: null, companyName: "Taller Luna", createCompany: false });
  const linked = readContactInput({ firstName: "Ana", companyId: "c1", companyName: "Taller Luna" });
  assert.ok(linked.ok && linked.data.companyId === "c1" && linked.data.companyName === null);
  assert.equal(readContactInput({ firstName: "Ana", companyName: "x".repeat(191) }).ok, false);
});

test("sin la columna en la base, la consulta se repite sin ella; otro fallo no se esconde", async () => {
  const seen: boolean[] = [];
  const result = await withCompanyName(async (omit) => {
    seen.push(omit.companyName);
    if (!omit.companyName) throw Object.assign(new Error("no existe"), { code: "P2022" });
    return "ok";
  });
  assert.deepEqual([result, seen], [{ data: "ok", stored: false }, [false, true]]);
  await assert.rejects(withCompanyName(async () => { throw new Error("otra cosa"); }), /otra cosa/);
});

test("todos los campos llegan limpios y solo createCompany === true pide crear la ficha", () => {
  const full = readContactInput({ firstName: "Ana", lastName: "  ", email: " a@b.co ", phone: " 55 ", companyId: "  ", companyName: "Luna", createCompany: true });
  assert.ok(full.ok);
  assert.deepEqual(full.data, { firstName: "Ana", lastName: null, email: "a@b.co", phone: "55", companyId: null, companyName: "Luna", createCompany: true });
  const loose = readContactInput({ firstName: "Ana", companyName: "Luna", createCompany: "false" });
  assert.ok(loose.ok && loose.data.createCompany === false && loose.data.companyId === undefined && loose.data.companyName === "Luna");
});

test("190 letras caben y 191 no, en cualquier campo", () => {
  for (const field of ["firstName", "lastName", "email", "phone", "companyName"]) {
    assert.equal(readContactInput({ firstName: "Ana", [field]: "x".repeat(190) }).ok, true, field);
    assert.equal(readContactInput({ firstName: "Ana", [field]: "x".repeat(191) }).ok, false, field);
  }
});

test("la búsqueda ignora tildes y mayúsculas de lo tecleado y no pega un campo con otro", () => {
  assert.ok(matchesWords("  LÓPEZ Acmé ", "Ana", "Lopez", null, "acme"));
  assert.ok(!matchesWords("anal", "Ana", "López"));
});

test("con la columna se avisa stored y solo P2022 provoca el reintento", async () => {
  assert.deepEqual(await withCompanyName(async (omit) => omit.companyName), { data: false, stored: true });
  for (const code of ["P2021", "P2002"]) {
    let calls = 0;
    await assert.rejects(withCompanyName(async () => { calls++; throw Object.assign(new Error(code), { code }); }), new RegExp(code));
    assert.equal(calls, 1);
  }
});

const read = (rel: string) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");

test("contrato: la ficha solo se crea si se pide, y sin la columna nada se rompe", () => {
  assert.match(read("src/lib/db.ts"), /omit: \{ contact: \{ companyName: true \} \}/);
  const route = read("app/api/contacts/route.ts");
  assert.equal(route.match(/company\.create\(/g)?.length, 1);
  assert.match(route, /input\.createCompany \? await tx\.company\.create\(/);
  assert.match(route, /withCompanyName\(\(omit\) => prisma\.contact\.findMany\(\{\s*omit,/);
  assert.equal(route.match(/isMissingColumn\(error\)\) return[^\n]*status: 409/g)?.length, 2);
});

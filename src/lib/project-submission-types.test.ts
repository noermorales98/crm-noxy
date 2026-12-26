import assert from "node:assert/strict";
import test from "node:test";
import { mergeSubmissions, readExtraFields, submissionFromLead } from "./project-submission-types.ts";

const lead = {
  id: "t1",
  createdAt: new Date("2026-12-20T10:00:00Z"),
  description: "Form Details:\nPresupuesto: 100",
  form: { id: "f1", name: "Contacto" },
  deal: { id: "d1", title: "Ana Prueba — Contacto", notes: "Nombre: Ana Prueba\nEmail: ana@example.com\nTeléfono: 555 000\n\nForm Details:\nPresupuesto: 100", contactId: null },
};

test("un envío nuevo se lee del deal y enlaza al deal mientras no haya contacto", () => {
  assert.deepEqual(submissionFromLead(lead), {
    id: "t1",
    firstName: "Ana",
    lastName: "Prueba",
    email: "ana@example.com",
    phone: "555 000",
    createdAt: "2026-12-20T10:00:00.000Z",
    sourceForm: { id: "f1", name: "Contacto" },
    sourceVariant: null,
    extraFields: "Form Details:\nPresupuesto: 100",
    href: "/pipeline/d1",
  });
});

test("con contacto enlaza al contacto; sin deal no hay registro", () => {
  assert.equal(submissionFromLead({ ...lead, deal: { ...lead.deal, contactId: "c1" } })?.href, "/contacts/c1");
  assert.equal(submissionFromLead({ ...lead, deal: null }), null);
});

test("si las notas del deal se vaciaron, queda el título y no falla", () => {
  const row = submissionFromLead({ ...lead, deal: { ...lead.deal, notes: null } });
  assert.equal(row?.firstName, "Ana");
  assert.equal(row?.email, null);
});

test("las respuestas salen sin rótulos internos y la variante aparte", () => {
  assert.deepEqual(readExtraFields("Variante: Feria\nForm Details:\nTalla: M\nColor: rojo"), { variant: "Feria", answers: "Talla: M\nColor: rojo" });
  assert.deepEqual(readExtraFields("Variante: Feria\nNo additional fields provided."), { variant: "Feria", answers: null });
  assert.deepEqual(readExtraFields("No additional fields provided."), { variant: null, answers: null });
  assert.deepEqual(readExtraFields(null), { variant: null, answers: null });
  assert.deepEqual(readExtraFields("Talla: M\nVariante: algo"), { variant: null, answers: "Talla: M\nVariante: algo" });
});

const contact = { id: "c1", firstName: "Luis", lastName: null, email: null, phone: null, createdAt: "2026-12-01T10:00:00.000Z", sourceForm: null, sourceVariant: null, extraFields: null, href: "/contacts/c1" };

test("el enlace público no enseña los envíos nuevos ni enlaces a fichas, aunque le lleguen", () => {
  const rows = mergeSubmissions([contact], [lead], { formIds: ["f1"] });
  assert.deepEqual(rows.map((row) => row.id), ["c1"]);
  assert.equal("href" in rows[0], false);
  assert.deepEqual(mergeSubmissions([contact], [lead], { formIds: ["f1"], includeLeads: true }).map((row) => row.id), ["t1", "c1"]);
});

test("quien ya era contacto y vuelve a escribir cuenta; la ficha que nació del envío no se repite", () => {
  const linked = (createdAt: string) => ({ ...lead, deal: { ...lead.deal, contactId: "c1", contact: { sourceFormId: "f1", createdAt: new Date(createdAt) } } });
  const ids = (task: typeof lead) => mergeSubmissions([contact], [task], { formIds: ["f1"], includeLeads: true }).length;
  assert.equal(ids(linked("2026-11-01T10:00:00Z") as never), 2);
  assert.equal(ids(linked("2026-12-21T10:00:00Z") as never), 1);
});

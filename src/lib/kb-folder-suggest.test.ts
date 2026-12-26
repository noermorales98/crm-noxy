import assert from "node:assert/strict";
import test from "node:test";
import { suggestFolder, type SuggestLibrary } from "./kb-folder-suggest.ts";

const library: SuggestLibrary = {
  folders: [
    { id: "aurora", title: "Clínica Aurora" },
    { id: "guiones", title: "Guiones" },
    { id: "ventas", title: "Propuestas comerciales" },
    { id: "interno", title: "Procesos internos" },
    { id: "varios", title: "Trabajo externo" },
  ],
  docs: [
    { id: "g1", title: "Guion video 01", excerpt: "Gancho de tres segundos. Escena uno: plano cerrado. Cierre con llamada a la acción y música.", parentId: "guiones" },
    { id: "g2", title: "Guion video 02", excerpt: "Gancho con pregunta. Escena en cocina, plano medio, voz en off y subtítulos.", parentId: "guiones" },
    { id: "g3", title: "Guion reel verano", excerpt: "Gancho visual, escena de playa, plano general, cierre con oferta.", parentId: "guiones" },
    { id: "v1", title: "Propuesta anual", excerpt: "Alcance, precios, condiciones de pago y vigencia de la cotización.", parentId: "ventas" },
    { id: "v2", title: "Propuesta campaña", excerpt: "Presupuesto de anuncios, precios por mes, alcance y condiciones.", parentId: "ventas" },
    { id: "i1", title: "Alta de una persona", excerpt: "Crear correo, dar accesos, firmar contrato y presentar al equipo.", parentId: "interno" },
    { id: "n1", title: "Entrega de marzo", excerpt: "Fotos y textos.", parentId: "varios" },
    { id: "n2", title: "Entrega de abril", excerpt: "Fotos y textos.", parentId: "varios" },
    { id: "suelta", title: "Lista de la compra", excerpt: "Café y azúcar.", parentId: null },
  ],
  clients: [
    { id: "c1", name: "Clínica Aurora" },
    { id: "c2", name: "Panadería Sol" },
    { id: "c3", name: "Norte Legal" },
    { id: "c4", name: "Al" },
  ],
  links: [{ pageId: "n1", clientId: "c3" }, { pageId: "n2", clientId: "c3" }],
};
const pick = (title: string, content = "") => suggestFolder({ title, content }, library);

/** Juego de ejemplos con su carpeta esperada (criterio de la spec). */
const EXAMPLES: Array<[string, string, string, string | null]> = [
  ["un cliente en el título", "Propuesta Clinica AURORA 2027", "Texto cualquiera.", "aurora"],
  ["un cliente en el texto", "Resumen", "Hoy hablamos con Clínica Aurora de sus citas.", "aurora"],
  ["cliente con documentos en una carpeta de otro nombre", "Entrega para Norte Legal", "", "varios"],
  ["dos clientes empatados", "Comparativa", "Clínica Aurora y Panadería Sol piden lo mismo.", null],
  ["dos clientes en el título", "Clínica Aurora y Panadería Sol", "", null],
  ["uno manda sobre otro que solo se cita", "Reunión de Clínica Aurora", "Se citó de ejemplo a Panadería Sol.", "aurora"],
  ["ningún cliente, parecido por tema", "Guion video 07", "Gancho inicial, escena en oficina, plano cerrado y cierre.", "guiones"],
  ["parecido por tema sin repetir el nombre", "Oferta de mayo", "Precios por mes, alcance, condiciones de pago y vigencia.", "ventas"],
  ["cliente sin carpeta: decide el tema", "Guion para Panadería Sol", "Gancho, escena en el horno, plano cerrado y cierre con música.", "guiones"],
  ["nada claro", "Notas", "Comprar pilas y llamar al fontanero.", null],
  ["vacío", "Sin título", "", null],
  ["una sola palabra en común no basta", "Precios", "Ideas sueltas para el fin de semana.", null],
];
for (const [name, title, content, expected] of EXAMPLES) {
  test(`sugerencia: ${name}`, () => assert.equal(pick(title, content)?.folderId ?? null, expected));
}

test("toda sugerencia dice por qué", () => {
  assert.equal(pick("Propuesta Clínica Aurora")?.reason, "Nombra a «Clínica Aurora» en el título.");
  assert.match(pick("Entrega para Norte Legal")!.reason, /ahí hay 2 documentos de ese cliente/);
  assert.match(pick("Guion video 07", "Gancho inicial, escena, plano cerrado y cierre.")!.reason, /Se parece a lo que hay/);
});

test("un nombre de cliente dentro de otra palabra no cuenta", () => {
  assert.equal(pick("Alcalde almuerza", "Al final no."), null);
});

test("dos carpetas con el mismo nombre de cliente: no elige a ciegas", () => {
  const twice = { ...library, folders: [...library.folders, { id: "aurora2", title: "Clínica Aurora" }] };
  assert.equal(suggestFolder({ title: "Clínica Aurora", content: "" }, twice), null);
});

test("sin carpetas no hay sugerencia", () => assert.equal(suggestFolder({ title: "Clínica Aurora", content: "" }, { ...library, folders: [] }), null));

test("dos carpetas igual de parecidas por tema: ninguna", () => {
  const excerpt = "Gancho inicial, escena en oficina, plano cerrado y cierre con música.";
  const tie = { folders: [{ id: "a", title: "Uno" }, { id: "b", title: "Dos" }], docs: [{ id: "d1", title: "Guion", parentId: "a", excerpt }, { id: "d2", title: "Guion", parentId: "b", excerpt }], clients: [], links: [] };
  const input = { title: "Guion video 07", content: excerpt };
  assert.equal(suggestFolder(input, { ...tie, docs: tie.docs.slice(0, 1) })?.folderId, "a");
  assert.equal(suggestFolder(input, tie), null);
});

test("si el título nombra la carpeta, basta: aunque esté vacía", () => {
  const library: SuggestLibrary = {
    folders: [{ id: "fac", title: "Facturas" }, { id: "camp", title: "Campañas" }, { id: "campred", title: "Campañas de redes" }, { id: "sin", title: "Notas" }],
    docs: [], clients: [], links: [],
  };
  const at = (title: string) => suggestFolder({ title, content: "" }, library);
  assert.deepEqual(at("Factura de la luz"), { folderId: "fac", reason: "El título nombra la carpeta «Facturas»." });
  assert.equal(at("Campaña de otoño")?.folderId, "camp");
  // La más concreta gana a la general; dos distintas a la vez, ninguna.
  assert.equal(at("Campaña en redes de enero")?.folderId, "campred");
  assert.equal(at("Factura de la campaña"), null);
  assert.equal(at("Factura de campaña en redes"), null);
  // Una parte del nombre no es el nombre: cuentan también las palabras cortas y los números.
  for (const [folder, title] of [["Casa Sol", "Cómo pintar la casa"], ["Plan 2026", "Plan de comidas 2025"], ["Video IA", "Video de la boda"], ["Equipo A", "Equipo de sonido"]]) {
    const one = { ...library, folders: [{ id: "x", title: folder }] };
    assert.equal(suggestFolder({ title, content: "" }, one), null, `${title} → ${folder}`);
    assert.equal(suggestFolder({ title: `Resumen ${folder}`, content: "" }, one)?.folderId, "x");
  }
  // «Notas» no dice de qué trata, y nombrarla solo en el texto no cuenta.
  assert.equal(at("Notas del lunes"), null);
  assert.equal(suggestFolder({ title: "Lunes", content: "Hay una factura" }, library), null);
});

import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import * as nodeModule from "node:module";
import { beforeEach, test } from "node:test";
import { buildKbReaderScript, changeKbReaderLine, lineAnchor } from "./kb-reader-script.ts";
import { kbTextVersion } from "./kb-version.ts";

/** Ejecuta de verdad la ruta con la que el equipo deja una nota desde el lector, con sesión y base de mentira. */
const ROOT = new URL("../../", import.meta.url);
const fake = (code: string) => `data:text/javascript,${encodeURIComponent(code)}`;
type Next = (specifier: string, context: unknown) => unknown;
const { registerHooks } = nodeModule as unknown as { registerHooks: (hooks: { resolve: (specifier: string, context: unknown, next: Next) => unknown }) => void };
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "@/src/lib/db") return { url: fake("export const prisma = globalThis.kbFakeDb"), shortCircuit: true };
    if (specifier === "@/auth") return { url: fake("export const auth = async () => globalThis.kbFakeSession"), shortCircuit: true };
    if (specifier === "next/server") return next("next/server.js", context);
    if (!specifier.startsWith("@/")) return next(specifier, context);
    const file = [".ts", ".tsx", "/index.ts"].map((end) => new URL(specifier.slice(2) + end, ROOT)).find((url) => existsSync(url));
    return next(file?.href ?? specifier, context);
  },
});

type Row = Record<string, unknown>;
const world = globalThis as unknown as { kbFakeDb: unknown; kbFakeSession: unknown };
const page = { id: "doc", organizationId: "org", isFolder: false, deletedAt: null, content: "Hola a **todos**. Adiós. Hola a todos." };
let created: Row[] = [];
const tx = {
  $queryRaw: async () => [{ content: page.content }],
  kbSuggestion: { create: async ({ data }: { data: Row }) => { created.push(data); return { id: "nota", ...data }; } },
};
world.kbFakeDb = {
  kbPage: { findFirst: async ({ where }: { where: Row }) => (where.id === page.id && where.organizationId === page.organizationId && where.isFolder === false && where.deletedAt === null ? page : null) },
  $transaction: async (run: (db: typeof tx) => unknown) => run(tx),
};
const session = (over: Row = {}) => ({ user: { id: "u", name: "Noeli" }, currentOrganizationId: "org", role: "OWNER", permissions: null, ...over });

beforeEach(() => {
  created = [];
  world.kbFakeSession = session();
});

const version = () => kbTextVersion({ title: "", content: page.content });
async function send(body: unknown, id = "doc") {
  const { POST } = (await import(new URL("app/api/kb/[id]/suggestions/route.ts", ROOT).href)) as { POST: (req: Request, context: { params: Promise<{ id: string }> }) => Promise<Response> };
  return POST(new Request("http://x", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }), { params: Promise.resolve({ id }) });
}
const note = (over: Row = {}) => ({ text: "Hola a todos.", startOffset: page.content.lastIndexOf("Hola"), version: version(), comment: "Más corto", ...over });

test("la nota queda ligada a su frase, sin resolver y con el nombre de quien la escribe", async () => {
  const res = await send(note());
  assert.equal(res.status, 201);
  assert.equal(created.length, 1);
  assert.deepEqual(created[0], {
    organizationId: "org", pageId: "doc", authorName: "Noeli", type: "COMMENT", selectedText: "Hola a todos.", comment: "Más corto",
    startOffset: page.content.lastIndexOf("Hola"), endOffset: page.content.length,
  });
});

test("si el documento cambió, la posición no se cree: con dos frases iguales queda sin sitio, con una sola se encuentra", async () => {
  await send(note({ version: "otra" }));
  assert.equal(created[0].startOffset, null);
  await send(note({ version: "otra", text: "Adiós.", startOffset: 0 }));
  assert.equal(created[1].startOffset, page.content.indexOf("Adiós"));
});

test("en un libro de 500.000 letras la nota también queda en su frase", async () => {
  const { content } = page;
  page.content = "Hola a todos.\n\n".repeat(33_500);
  const startOffset = "Hola a todos.\n\n".length * 200;
  await send(note({ startOffset, version: version() }));
  page.content = content;
  assert.deepEqual([created[0].startOffset, created[0].endOffset], [startOffset, startOffset + "Hola a todos.".length]);
});

test("con una frase alargada y su nota, el ancla se calcula sobre el bloque nuevo", () => {
  const before = "Hola a todos.\n\n".repeat(33_500) + "Hola.";
  const lines = buildKbReaderScript("Libro", before).lines;
  const line = lines[lines.length - 1];
  const wanted = "Hola a todos los clientes de la empresa.";
  const done = changeKbReaderLine(before, line, wanted);
  assert.ok(done.ok);
  const block = { ...line.block!, end: line.block!.end + done.content.length - before.length };
  assert.equal(lineAnchor(done.content, { ...line, source: wanted, block }), before.length - "Hola.".length);
});

test("una nota sobre todo el documento no necesita frase", async () => {
  assert.equal((await send(note({ text: null, startOffset: null }))).status, 201);
  assert.deepEqual([created[0].selectedText, created[0].startOffset], [null, null]);
});

test("sin sesión, sin permiso o de otra organización no se guarda nada", async () => {
  world.kbFakeSession = null;
  assert.equal((await send(note())).status, 401);
  world.kbFakeSession = session({ role: "MEMBER", permissions: [] });
  assert.equal((await send(note())).status, 403);
  world.kbFakeSession = session({ currentOrganizationId: "otra" });
  assert.equal((await send(note())).status, 404);
  assert.equal(created.length, 0);
});

test("una nota vacía, enorme o mal escrita se rechaza", async () => {
  for (const bad of [note({ comment: "  " }), note({ comment: "á".repeat(40_000) }), note({ startOffset: "1" }), "no es json"]) assert.equal((await send(bad)).status, 400);
  assert.equal(created.length, 0);
});

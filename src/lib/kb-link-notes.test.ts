import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import * as nodeModule from "node:module";
import { beforeEach, test } from "node:test";
import { kbTextVersion } from "./kb-version.ts";

/** Lo que alguien puede escribir desde un enlace: ejecuta las rutas de verdad con una base de mentira. */
const ROOT = new URL("../../", import.meta.url);
type Next = (specifier: string, context: unknown) => unknown;
const { registerHooks } = nodeModule as unknown as { registerHooks: (hooks: { resolve: (specifier: string, context: unknown, next: Next) => unknown }) => void };
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "@/src/lib/db") return { url: "data:text/javascript,export const prisma = globalThis.kbFakeDb", shortCircuit: true };
    if (specifier === "@/src/lib/notifications") return { url: "data:text/javascript,export const notifyKbSuggestion = async () => {}", shortCircuit: true };
    if (specifier === "next/server") return next("next/server.js", context);
    if (!specifier.startsWith("@/")) return next(specifier, context);
    const file = [".ts", ".tsx", "/index.ts"].map((end) => new URL(specifier.slice(2) + end, ROOT)).find((url) => existsSync(url));
    return next(file?.href ?? specifier, context);
  },
});
process.env.AUTH_SECRET = "solo-para-esta-prueba";

type Note = Record<string, unknown> & { id: string };
type Where = { id?: string; status?: string; createdAt?: { gt: Date } };
const page = { id: "pagina", organizationId: "org", title: "Hola", isFolder: false, parentId: null, content: "Un texto cualquiera", children: [{ id: "hija", title: "Secreta" }] };
const share = { token: "bueno", pageId: "pagina", organizationId: "org", role: "COMMENTATOR", isEnabled: true, includeChildren: false, page };
let notes: Note[] = [];
const matching = ({ id, status, createdAt }: Where) => notes.filter((note) => (!id || note.id === id) && (!status || note.status === status) && (!createdAt || (note.createdAt as Date) > createdAt.gt));
const pick = (note: Note, select?: Record<string, true>) => (select ? Object.fromEntries(Object.keys(select).map((key) => [key, note[key]])) : note);
const db = {
  kbShare: { findFirst: async () => share },
  kbPage: { findFirst: async () => page },
  kbPageRelation: { findMany: async () => [{ page: { id: page.id, isFolder: page.isFolder } }] },
  kbSuggestion: {
    count: async ({ where }: { where: Where }) => matching(where).length,
    findFirst: async ({ where }: { where: Where }) => matching(where)[0] ?? null,
    findMany: async ({ where, select }: { where: Where; select?: Record<string, true> }) => matching(where).map((note) => pick(note, select)),
    create: async ({ data, select }: { data: object; select?: Record<string, true> }) => {
      const note = { id: `n${notes.length}`, status: "PENDING", createdAt: new Date(), ...data };
      notes.push(note);
      return pick(note, select);
    },
    update: async ({ where, data }: { where: Where; data: object }) => Object.assign(matching(where)[0], data),
    delete: async ({ where }: { where: Where }) => void (notes = notes.filter((note) => note.id !== where.id)),
  },
  $queryRaw: async () => [{ content: page.content }],
  $transaction: async (run: (tx: unknown) => unknown) => run(db),
};
(globalThis as unknown as { kbFakeDb: unknown }).kbFakeDb = db;
beforeEach(() => void (notes = []));

type Handler = (req: Request, context: { params: Promise<object> }) => Promise<Response>;
const call = async (path: string, method: string, body?: object, suggestionId?: string) => {
  const routes = (await import(new URL(`app/api/public/kb/share/[token]/pages/[pageId]/${path}route.ts`, ROOT).href)) as Record<string, Handler>;
  const res = await routes[method](new Request("http://x", { method, ...(body && { body: JSON.stringify(body) }) }), { params: Promise.resolve({ token: "bueno", pageId: "pagina", suggestionId }) });
  return { status: res.status, body: await res.json() };
};
const write = (authorName: string) => call("suggestions/", "POST", { authorName, authorEmail: "ana@example.com", type: "COMMENT", comment: "hola", baseVersion: kbTextVersion({ title: "", content: page.content }) });

test("una nota solo la cambia o la borra quien la escribió: saber su nombre no basta", async () => {
  const mine = (await write("Ana")).body;
  const other = (await write("Berta")).body;
  assert.equal("authorEmail" in mine, false);
  const seen = (await call("suggestions/", "GET")).body;
  assert.equal(seen.length, 2);
  assert.doesNotMatch(JSON.stringify(seen), /noteKey|example\.com/);

  for (const body of [{ authorName: "Ana" }, { authorName: "Ana", noteKey: other.noteKey }, { noteKey: "" }, { noteKey: 1 }]) {
    assert.equal((await call("suggestions/[suggestionId]/", "PATCH", { ...body, type: "COMMENT", comment: "falsa" }, mine.id)).status, 403);
    assert.equal((await call("suggestions/[suggestionId]/", "DELETE", body, mine.id)).status, 403);
  }
  assert.equal(notes[0].comment, "hola");
  assert.equal((await call("suggestions/[suggestionId]/", "PATCH", { noteKey: mine.noteKey, type: "COMMENT", comment: "cambiada" }, mine.id)).status, 200);
  assert.equal(notes[0].comment, "cambiada");
  assert.equal((await call("suggestions/[suggestionId]/", "DELETE", { noteKey: mine.noteKey }, mine.id)).status, 200);
  assert.deepEqual(notes.map(({ id }) => id), [other.id]);
});

test("desde un enlace no se pueden mandar notas sin fin", async () => {
  for (let i = 0; i < 20; i++) assert.equal((await write("Ana")).status, 201);
  assert.equal((await write("Ana")).status, 429);
  for (const note of notes) note.createdAt = new Date(0);
  assert.equal((await write("Ana")).status, 201);
  notes = Array.from({ length: 200 }, (_, i) => ({ id: `v${i}`, status: "PENDING", createdAt: new Date(0) }));
  assert.equal((await write("Ana")).status, 429);
  // Al revisarlas el equipo, se puede seguir.
  notes[0].status = "ACCEPTED";
  assert.equal((await write("Ana")).status, 201);
});

test("desde un enlace no se guarda un documento de más de 1 MB", async () => {
  share.role = "EDITOR";
  const res = await call("", "PATCH", { content: "ñ".repeat(600_000) });
  assert.equal(res.status, 413);
  share.role = "COMMENTATOR";
  const { isTooBigForLink } = await import("./kb-suggestions.ts");
  assert.equal(isTooBigForLink("a".repeat(1_048_576), ""), false);
  assert.equal(isTooBigForLink("漢".repeat(900_000), "a".repeat(900_000)), true);
  // Uno que ya era más grande se puede recortar.
  assert.equal(isTooBigForLink("a".repeat(1_500_000), "a".repeat(2_000_000)), false);
});

test("un proyecto público no enseña las subpáginas de un documento; las de una carpeta, sí", async () => {
  const { getPublicProjectPage } = (await import(new URL("src/lib/project-public.ts", ROOT).href)) as typeof import("./project-public");
  const read = async () => (await getPublicProjectPage({ projectId: "p", organizationId: "org", pageId: "pagina" }))!.children.length;
  assert.equal(await read(), 0);
  page.isFolder = true;
  assert.equal(await read(), 1);
  page.isFolder = false;
});

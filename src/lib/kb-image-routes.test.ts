import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import * as nodeModule from "node:module";
import { test } from "node:test";
import { kbImagePath } from "./kb-image.ts";

/** Ejecuta de verdad las rutas públicas, con sus reglas de acceso y una base de mentira. */
const ROOT = new URL("../../", import.meta.url);
const FAKE_DB = "data:text/javascript,export const prisma = globalThis.kbFakeDb";
type Next = (specifier: string, context: unknown) => unknown;
// Los tipos de Node instalados aún no traen `registerHooks`.
const { registerHooks } = nodeModule as unknown as { registerHooks: (hooks: { resolve: (specifier: string, context: unknown, next: Next) => unknown }) => void };
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "@/src/lib/db") return { url: FAKE_DB, shortCircuit: true };
    if (specifier === "next/server") return next("next/server.js", context);
    if (!specifier.startsWith("@/")) return next(specifier, context);
    const file = [".ts", ".tsx", "/index.ts"].map((end) => new URL(specifier.slice(2) + end, ROOT)).find((url) => existsSync(url));
    return next(file?.href ?? specifier, context);
  },
});

const ID = "3f2b8c1a-9d4e-4f6a-8b7c-0a1b2c3d4e5f";
const page = { id: "pagina", organizationId: "org", isFolder: false, parentId: null as string | null, content: `![x](${kbImagePath(ID)})` };
const share = { token: "bueno", pageId: "pagina", organizationId: "org", role: "READER", isEnabled: true, includeChildren: false, page };
const project = { id: "proyecto", organizationId: "org", publicToken: "publico", isPublic: true };
const image = { id: ID, organizationId: "org", pageId: "pagina", contentType: "image/png", content: new Uint8Array([1, 2, 3]) };
let linked = ["pagina"];
type Where = Record<string, unknown>;
const same = (row: object, where: Where, names: string[]) => names.every((name) => where[name] === undefined || where[name] === (row as Where)[name]);
(globalThis as unknown as { kbFakeDb: unknown }).kbFakeDb = {
  kbShare: { findFirst: async ({ where }: { where: Where }) => (same(share, where, ["token", "isEnabled"]) ? share : null) },
  project: { findFirst: async ({ where }: { where: Where }) => (same(project, where, ["publicToken", "isPublic"]) ? project : null) },
  kbPageRelation: { findMany: async () => linked.map((id) => ({ page: { id, isFolder: false } })) },
  kbPage: { findFirst: async ({ where }: { where: Where }) => (same(page, where, ["id", "organizationId"]) ? page : null) },
  kbImage: {
    findFirst: async ({ where }: { where: Where }) => {
      const { contains } = (where.page as { content?: { contains: string } }).content ?? { contains: "" };
      return same(image, where, ["id", "organizationId", "pageId"]) && page.content.includes(contains) ? image : null;
    },
  },
};

type Get = (req: Request, context: { params: Promise<{ token: string; pageId: string; imageId: string }> }) => Promise<Response>;
const route = async (path: string): Promise<Get> => ((await import(new URL(`app/api/public/${path}/images/[imageId]/route.ts`, ROOT).href)) as { GET: Get }).GET;
const status = async (get: Get, token: string, pageId = "pagina") => (await get(new Request("http://x"), { params: Promise.resolve({ token, pageId, imageId: ID }) })).status;

test("por el enlace de un documento: solo con el enlace encendido, su página y la imagen en el texto", async () => {
  const get = await route("kb/share/[token]/pages/[pageId]");
  assert.equal(await status(get, "bueno"), 200);
  assert.equal(await status(get, "inventado"), 404);
  assert.equal(await status(get, "bueno", "otra"), 404);
  share.isEnabled = false;
  assert.equal(await status(get, "bueno"), 404);
  share.isEnabled = true;
  const { content } = page;
  page.content = "Ya sin imagen";
  assert.equal(await status(get, "bueno"), 404);
  page.content = content;
});

test("por un proyecto público: solo los documentos de ese proyecto, y mientras sea público", async () => {
  const get = await route("projects/[token]/docs/[pageId]");
  assert.equal(await status(get, "publico"), 200);
  linked = [];
  assert.equal(await status(get, "publico"), 404);
  linked = ["pagina"];
  project.isPublic = false;
  assert.equal(await status(get, "publico"), 404);
});

test("el PDF dibuja las imágenes de párrafos y listas, y en las celdas pone su descripción", async () => {
  const { jsPDF } = await import("jspdf");
  const { renderVectorPagesToPdf } = (await import(new URL("src/lib/kb-pdf-vector.ts", ROOT).href)) as typeof import("./kb-pdf-vector");
  const { getMarkdownTheme } = (await import(new URL("src/lib/kb-markdown-themes.ts", ROOT).href)) as typeof import("./kb-markdown-themes");
  const { kbImageUrls } = (await import(new URL("src/lib/kb-pdf-markdown.ts", ROOT).href)) as typeof import("./kb-pdf-markdown");
  const src = kbImagePath(ID);
  const content = `Antes ![logo](${src}) después\n\n- punto ![logo](${src})\n\n| A | B |\n| - | - |\n| ![foto](${src}) | \`codigo\` |`;
  assert.deepEqual([...new Set(kbImageUrls(content))], [src]);
  const doc = new jsPDF({ unit: "mm", format: "letter" });
  const drawn: number[] = [];
  doc.addImage = ((...args: unknown[]) => (drawn.push(args[4] as number), doc)) as typeof doc.addImage;
  renderVectorPagesToPdf(doc, [{ title: "Hola", content }], getMarkdownTheme("minimal"), new Map([[src, { data: "data:image/png;base64,", format: "PNG", width: 5000, height: 100 }]]));
  assert.equal(drawn.length, 2);
  assert.ok(drawn.every((width) => width > 0 && width <= 175.91), String(drawn));
  const text = doc.output();
  for (const word of ["Antes", "[foto]", "codigo"]) assert.ok(text.includes(word), `${word}\n${text.match(/\(.*\) Tj/g)}`);
});

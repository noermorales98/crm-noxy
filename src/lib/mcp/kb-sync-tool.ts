import type { Prisma } from "@prisma/client";
import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { prisma } from "@/src/lib/db";
import { createKbPageIn } from "@/src/lib/kb-create";
import { editKbPage } from "@/src/lib/kb-edit";
import { KB_LIVE } from "@/src/lib/kb-live";
import { matchSent, readSynced, rebuildFile, syncOrder, syncPath, syncStatus } from "@/src/lib/kb-sync";
import { lockOrgDocs, writeKbOrder } from "@/src/lib/kb-trash";
import { kbDescendants } from "@/src/lib/kb-trash-plan";
import { titleFromName } from "@/src/lib/kb-upload";
import { kbTextVersion } from "@/src/lib/kb-version";
import { tryPublicUrls } from "@/src/lib/url";
import { applyKbReplacements, findKbFolder, kbPath } from "./kb-folder.ts";

const TX = { timeout: 20_000, maxWait: 10_000 } as const;
const MAX_LIST = 200;
/** Archivos con texto por llamada: se guardan uno a uno y la ruta corta a los 60 s. */
const MAX_SENT = 15;

const json = (data: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] });
const err = (message: string) => ({ content: [{ type: "text" as const, text: `Error: ${message}` }], isError: true });

const fileInput = z.object({
  path: z.string().min(1).describe("Ruta dentro de la carpeta local, p. ej. «01-inicio.md» o «Parte 1/01-inicio.md»"),
  sha256: z.string().regex(/^[0-9a-f]{64}$/i).describe("Huella del archivo local: shasum -a 256"),
  content: z.string().min(1).optional().describe("Texto completo y exacto del archivo, con su título. Para archivos nuevos o muy cambiados"),
  replace: z.array(z.object({ find: z.string().min(1), replaceWith: z.string(), all: z.boolean().optional() })).min(1).optional()
    .describe("En vez de content, si cambió poco: qué texto había y cuál hay ahora. El resultado debe tener la huella indicada"),
  pageId: z.string().optional().describe("Documento del CRM que corresponde a este archivo: al enlazar uno que ya existía o al cambiar el nombre del archivo"),
  overwrite: z.boolean().optional().describe("Sustituir aunque se haya editado en el CRM. Solo si la persona lo aprueba"),
});
type FileInput = z.infer<typeof fileInput>;
type Result = { path: string; status: string; pageId?: string; note?: string };

export function registerKbSyncTool(server: McpServer, organizationId: string) {
  const loadTree = () =>
    prisma.kbPage.findMany({
      where: { ...KB_LIVE, organizationId },
      select: { id: true, title: true, parentId: true, isFolder: true },
      orderBy: [{ sortOrder: "asc" }, { updatedAt: "desc" }],
    });

  /** Entra en la carpeta `name` de `parentId`; si no existe, la crea. */
  async function ensureFolder(parentId: string | null, name: string): Promise<string> {
    return prisma.$transaction(async (tx) => {
      await lockOrgDocs(tx, organizationId);
      const folders = await tx.kbPage.findMany({ where: { ...KB_LIVE, organizationId, parentId, isFolder: true }, select: { id: true, title: true }, orderBy: { sortOrder: "asc" } });
      const same = (a: string, b: string) => a.trim().normalize("NFC").toLowerCase() === b.trim().normalize("NFC").toLowerCase();
      const found = folders.find((folder) => same(folder.title, name)) ?? folders.find((folder) => same(folder.title, titleFromName(name)));
      if (found) return found.id;
      const created = await createKbPageIn(tx, { organizationId, title: titleFromName(name), parentId, isFolder: true });
      if (!created.ok) throw new Error("La carpeta de destino ya no existe");
      return created.page.id;
    }, TX);
  }

  const saveLink = (folderId: string, pageId: string, path: string, sha: string, version: string) => {
    const data = { organizationId, folderId, path, sha256: sha, version };
    return prisma.kbFileLink.upsert({ where: { pageId }, create: { pageId, ...data }, update: data });
  };

  /** Pone por nombre de archivo los capítulos de esas carpetas. Llamar con el árbol apartado. */
  async function reorder(tx: Prisma.TransactionClient, folderId: string, parentIds: ReadonlySet<string>) {
    const links = await tx.kbFileLink.findMany({ where: { organizationId, folderId }, select: { pageId: true, path: true } });
    const pathOf = new Map(links.map((link) => [link.pageId, link.path]));
    for (const parentId of parentIds) {
      const siblings = await tx.kbPage.findMany({ where: { ...KB_LIVE, organizationId, parentId }, select: { id: true }, orderBy: [{ sortOrder: "asc" }, { updatedAt: "desc" }] });
      await writeKbOrder(tx, organizationId, syncOrder(siblings.map((row) => row.id), pathOf));
    }
  }
  const reorderNow = (folderId: string, parentIds: ReadonlySet<string>) =>
    prisma.$transaction(async (tx) => {
      await lockOrgDocs(tx, organizationId);
      await reorder(tx, folderId, parentIds);
    }, TX);

  /** Lo que hay ahora: páginas de la carpeta con su texto y con qué archivo está enlazada cada una. */
  async function loadFolder(folderId: string) {
    const ids = kbDescendants(await loadTree(), folderId).filter((page) => !page.isFolder).map((page) => page.id);
    const [pages, links] = await Promise.all([
      prisma.kbPage.findMany({ where: { ...KB_LIVE, organizationId, id: { in: ids } }, select: { id: true, title: true, content: true, parentId: true } }),
      prisma.kbFileLink.findMany({ where: { organizationId, folderId } }),
    ]);
    const live = new Set(pages.map((page) => page.id));
    return { pages, byId: new Map(pages.map((page) => [page.id, page])), linkOf: new Map(links.map((link) => [link.pageId, link])), byPath: new Map(links.filter((link) => live.has(link.pageId)).map((link) => [link.path, link])), gone: links.filter((link) => !live.has(link.pageId)) };
  }

  /** Compara sin escribir texto. Solo apunta el enlace cuando el documento ya es idéntico al archivo. */
  async function check(folderId: string, files: FileInput[]) {
    const state = await loadFolder(folderId);
    const listed = new Set(files.map((file) => file.path));
    const claimed = new Set<string>();
    const renamedIn = new Set<string>();
    const results: Result[] = [];
    for (const { path, sha256: sha } of files) {
      const link = state.byPath.get(path) ?? null;
      const page = link && state.byId.get(link.pageId)!;
      const status = syncStatus(link, page, sha);
      if (page) claimed.add(page.id);
      if (page && status === "same" && link!.sha256 !== sha) await saveLink(folderId, page.id, path, sha, kbTextVersion(page));
      if (page) {
        results.push({ path, status, pageId: page.id });
        continue;
      }
      // Subido antes por la web, o archivo que solo cambió de nombre: es el mismo texto.
      const twins = state.pages.filter((candidate) => {
        const old = state.linkOf.get(candidate.id);
        return !claimed.has(candidate.id) && !(old && listed.has(old.path)) && rebuildFile(candidate, sha) !== null;
      });
      if (twins.length === 1) {
        claimed.add(twins[0].id);
        if (state.linkOf.has(twins[0].id) && twins[0].parentId) renamedIn.add(twins[0].parentId);
        await saveLink(folderId, twins[0].id, path, sha, kbTextVersion(twins[0]));
        results.push({ path, status: "same", pageId: twins[0].id, note: "Enlazado ahora con el documento que ya tenía este texto" });
      } else if (state.gone.some((old) => old.path === path)) {
        results.push({ path, status: "removed-in-crm", note: "Su documento se borró o se movió de carpeta en el CRM. Con overwrite: true se crea otro" });
      } else results.push({ path, status: "new" });
    }
    if (renamedIn.size > 0) await reorderNow(folderId, renamedIn);
    const onlyInCrm = state.pages.filter((page) => !claimed.has(page.id)).map((page) => ({ pageId: page.id, title: page.title, previousPath: state.linkOf.get(page.id)?.path ?? null }));
    return { results, onlyInCrm };
  }

  async function writeOne(folderId: string, file: FileInput): Promise<Result> {
    const { path, sha256: sha, overwrite } = file;
    const fail = (status: string, note: string, pageId?: string): Result => ({ path, status, note, ...(pageId && { pageId }) });
    const state = await loadFolder(folderId);
    const pathLink = state.byPath.get(path);
    if (file.pageId && pathLink && pathLink.pageId !== file.pageId) return fail("error", "Este archivo ya está enlazado con otro documento", pathLink.pageId);
    const pageId = file.pageId ?? pathLink?.pageId;
    const page = pageId ? state.byId.get(pageId) : undefined;
    if (pageId && !page) return fail("error", "Ese documento no está en esta carpeta");
    const link = page ? state.linkOf.get(page.id) : undefined;

    let raw: string | null;
    if (file.replace) {
      const base = page && link ? rebuildFile(page, link.sha256) : null;
      if (base === null) return fail("error", "Aquí no se puede usar replace: envía content", page?.id);
      const replaced = applyKbReplacements(base, file.replace);
      if (!replaced.ok) return fail("error", replaced.error, page?.id);
      raw = matchSent(replaced.value, sha);
      if (raw === null) return fail("error", "Con esos cambios no queda igual que el archivo local: faltan cambios, o envía content", page?.id);
    } else {
      raw = matchSent(file.content!, sha);
      if (raw === null) return fail("error", "El texto no llegó igual que el archivo local (huella distinta). Vuelve a leer el archivo y envíalo entero y exacto", page?.id);
    }
    const doc = readSynced(path, raw);
    if (!doc.ok) return fail("error", doc.reason);

    if (page) {
      const status = syncStatus(link ?? null, page, sha);
      // Sin enlace no se sabe si alguien lo editó: si el texto es otro, hace falta permiso.
      if (!overwrite && !link && rebuildFile(page, sha) === null) return fail("conflict", "Ese documento del CRM tiene otro texto y nunca se había enlazado. Compáralo con get_kb_page y pregunta antes de usar overwrite", page.id);
      if (!overwrite && (status === "conflict" || status === "edited-in-crm")) return fail("conflict", "También se editó en el CRM. Compáralo con get_kb_page y pregunta antes de usar overwrite", page.id);
      const saved = await editKbPage(organizationId, page.id, { title: doc.title, content: doc.content }, kbTextVersion(page));
      if (!saved.ok) return fail("conflict", "Cambió en el CRM mientras se guardaba; vuelve a comprobar", page.id);
      await saveLink(folderId, page.id, path, sha, saved.version);
      if (link && link.path !== path && page.parentId) await reorderNow(folderId, new Set([page.parentId]));
      return { path, status: "updated", pageId: page.id };
    }

    if (!overwrite && state.gone.some((old) => old.path === path)) return fail("removed-in-crm", "Su documento se borró o se movió en el CRM. Pregunta antes de usar overwrite para crear otro");
    let parentId = folderId;
    for (const name of path.split("/").slice(0, -1)) parentId = await ensureFolder(parentId, name);
    const twin = state.pages.find((other) => other.parentId === parentId && other.title.trim().toLowerCase() === doc.title.trim().toLowerCase());
    if (twin && !overwrite) return fail("conflict", "Ya hay un documento con ese título. Si es el mismo capítulo (p. ej. con otro nombre de archivo), repite con su pageId; si son dos distintos, con overwrite: true se crea otro", twin.id);

    return prisma.$transaction(async (tx): Promise<Result> => {
      await lockOrgDocs(tx, organizationId);
      // Dos sincronizaciones a la vez no crean el capítulo dos veces.
      const links = await tx.kbFileLink.findMany({ where: { organizationId, folderId }, select: { pageId: true, path: true } });
      const goneIds = new Set(state.gone.map((old) => old.pageId));
      if (links.some((other) => other.path === path && !goneIds.has(other.pageId))) return fail("conflict", "Otra sincronización lo acaba de crear; vuelve a comprobar");
      const created = await createKbPageIn(tx, { organizationId, title: doc.title, content: doc.content, parentId, isFolder: false });
      if (!created.ok) return fail("error", "La carpeta de destino ya no existe");
      await tx.kbFileLink.deleteMany({ where: { organizationId, folderId, path } });
      await tx.kbFileLink.create({ data: { pageId: created.page.id, organizationId, folderId, path, sha256: sha, version: kbTextVersion(created.page) } });
      await reorder(tx, folderId, new Set([parentId]));
      return { path, status: "created", pageId: created.page.id };
    }, TX);
  }

  server.registerTool(
    "sync_kb_folder",
    {
      description: [
        "Pone al día una carpeta de Docs con una carpeta LOCAL de archivos Markdown (p. ej. un libro, un .md por capítulo). Va de local al CRM; no cambia los archivos locales y nunca borra documentos.",
        "Paso 1: envía TODOS los .md con path y sha256 (shasum -a 256), sin texto. Responde cuáles están «same», «changed», «new», «edited-in-crm», «conflict» o «removed-in-crm», y qué hay solo en el CRM.",
        `Paso 2: envía solo los «changed» y «new», hasta ${MAX_SENT} por llamada, con el mismo sha256 y «replace» (cambios pequeños) o «content» (texto entero).`,
        "«conflict», «edited-in-crm» y «removed-in-crm»: pregunta a la persona antes de usar overwrite: sustituye lo que hay en el CRM (queda en su historial). Si un archivo cambió de nombre y de texto, envíalo con el pageId del documento que quedó en onlyInCrm.",
      ].join("\n"),
      inputSchema: {
        folder: z.string().min(1).describe("ID de la carpeta del CRM o su ruta por nombres"),
        createFolder: z.boolean().default(false).describe("Crear la carpeta si no existe"),
        files: z.array(fileInput).min(1).max(MAX_LIST),
      },
    },
    async ({ folder, createFolder, files: sent }) => {
      const errors: string[] = [];
      const seen = new Set<string>();
      const files = sent.map((file) => {
        const read = syncPath(file.path);
        if (!read.ok) errors.push(`${file.path}: ${read.error}`);
        const path = read.ok ? read.path : file.path;
        if (seen.has(path)) errors.push(`${path}: está dos veces`);
        seen.add(path);
        if (file.content !== undefined && file.replace) errors.push(`${path}: usa content o replace, no los dos`);
        return { ...file, path, sha256: file.sha256.toLowerCase() };
      });
      const withText = files.filter((file) => file.content !== undefined || file.replace);
      if (withText.length > 0 && withText.length < files.length) errors.push("No mezcles: o todos los archivos sin texto (comprobar) o todos con texto (guardar)");
      if (withText.length > MAX_SENT) errors.push(`Máximo ${MAX_SENT} archivos con texto por llamada`);
      if (errors.length) return err(`No se cambió nada.\n${errors.map((line) => `- ${line}`).join("\n")}`);

      const found = findKbFolder(await loadTree(), folder);
      let folderId = found.ok ? found.value.id : "";
      if (!found.ok) {
        if (!createFolder || !found.missing) return err(found.error);
        let parentId: string | null = null;
        for (const name of folder.split("/").map((part) => part.trim()).filter(Boolean)) parentId = await ensureFolder(parentId, name);
        if (!parentId) return err(found.error);
        folderId = parentId;
      }

      try {
        const where = async () => ({ id: folderId, path: kbPath(new Map((await loadTree()).map((page) => [page.id, page])), folderId), crmUrl: tryPublicUrls()?.kbPageCrm(folderId) ?? null });
        if (withText.length === 0) {
          const { results, onlyInCrm } = await check(folderId, files);
          return json({ folder: await where(), pending: results.filter((r) => r.status !== "same").length, files: results, onlyInCrm });
        }
        const results: Result[] = [];
        for (const file of files) {
          try {
            results.push(await writeOne(folderId, file));
          } catch (error) {
            console.error("[mcp sync_kb_folder]", error);
            results.push({ path: file.path, status: "error", note: "No se pudo guardar" });
          }
        }
        const saved = results.filter((r) => r.status === "updated" || r.status === "created").length;
        return { ...json({ folder: await where(), saved, notSaved: results.length - saved, files: results }), ...(saved < results.length && { isError: true }) };
      } catch (error) {
        console.error("[mcp sync_kb_folder]", error);
        return err("No se pudo sincronizar");
      }
    },
  );
}

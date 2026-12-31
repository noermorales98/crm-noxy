import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { prisma } from "@/src/lib/db";
import { editKbPage } from "@/src/lib/kb-edit";
import { KB_LIVE } from "@/src/lib/kb-live";
import { kbTextVersion } from "@/src/lib/kb-version";
import { tryPublicUrls } from "@/src/lib/url";
import { findKbFolder, kbFolderFiles, kbPath, planKbFolderEdit } from "./kb-folder.ts";

// Docs por carpetas: leer una carpeta entera y editar varios de sus archivos en una llamada.

/** Letras de texto que caben en una respuesta; lo que no cabe se pide con get_kb_page. */
const MAX_CONTENT = 100_000;
/** Se guardan uno a uno y la ruta corta a los 60 s. */
const MAX_FILES = 20;

const json = (data: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] });
const err = (message: string) => ({ content: [{ type: "text" as const, text: `Error: ${message}` }], isError: true });
const FOLDER = z.string().min(1).describe("ID de la carpeta o su ruta por nombres, p. ej. «English On/Semana 1»");

export function registerKbFolderTools(server: McpServer, organizationId: string) {
  const loadTree = () =>
    prisma.kbPage.findMany({
      where: { ...KB_LIVE, organizationId },
      select: { id: true, title: true, parentId: true, isFolder: true, isPublished: true, updatedAt: true },
      orderBy: [{ sortOrder: "asc" }, { updatedAt: "desc" }],
    });
  const loadTexts = async (ids: string[]) =>
    new Map((await prisma.kbPage.findMany({ where: { ...KB_LIVE, organizationId, id: { in: ids } }, select: { id: true, title: true, content: true } })).map((page) => [page.id, page]));

  server.registerTool(
    "get_kb_folder",
    {
      description: "Abre una carpeta de Docs y devuelve sus archivos (también los de sus subcarpetas) con ruta, id y versión. Con includeContent trae el Markdown de cada uno. Úsala antes de edit_kb_folder.",
      inputSchema: {
        folder: FOLDER,
        includeContent: z.boolean().default(false).describe("Traer el texto de los archivos"),
        recursive: z.boolean().default(true).describe("Incluir las subcarpetas"),
      },
    },
    async ({ folder, includeContent, recursive }) => {
      const pages = await loadTree();
      const found = findKbFolder(pages, folder);
      if (!found.ok) return err(found.error);
      const files = kbFolderFiles(pages, found.value.id, recursive);
      const texts = await loadTexts(files.map(({ page }) => page.id));
      const byId = new Map(pages.map((page) => [page.id, page]));
      let left = MAX_CONTENT;
      return json({
        folder: { id: found.value.id, path: kbPath(byId, found.value.id), crmUrl: tryPublicUrls()?.kbPageCrm(found.value.id) ?? null },
        subfolders: pages.filter((page) => page.isFolder && page.parentId === found.value.id).map(({ id, title }) => ({ id, title })),
        files: files.flatMap(({ page, path }) => {
          const text = texts.get(page.id);
          if (!text) return [];
          const content = text.content ?? "";
          const fits = includeContent && content.length <= left;
          if (fits) left -= content.length;
          return [{
            path, id: page.id, title: text.title, isPublished: page.isPublished, updatedAt: page.updatedAt, length: content.length, version: kbTextVersion(text),
            ...(includeContent && (fits ? { content } : { contentOmitted: "No cabe en esta respuesta: léelo con get_kb_page" })),
          }];
        }),
      });
    },
  );

  server.registerTool(
    "edit_kb_folder",
    {
      description: "Edita varios archivos de una carpeta de Docs en una llamada. Cada archivo se nombra por su ruta dentro de la carpeta o por su id. Para cambios puntuales usa «replace»; para el texto entero, «content» con la «version» leída. Si algo de la petición no vale, no se escribe nada. El texto anterior queda en el historial.",
      inputSchema: {
        folder: FOLDER,
        files: z.array(z.object({
          file: z.string().min(1).describe("Ruta dentro de la carpeta (p. ej. «Guion 1» o «Semana 1/Guion 1») o id"),
          title: z.string().max(190).optional().describe("Título nuevo"),
          replace: z.array(z.object({
            find: z.string().min(1).describe("Texto exacto que hay ahora; debe aparecer una sola vez"),
            replaceWith: z.string(),
            all: z.boolean().optional().describe("Cambiar todas las veces que aparece"),
          })).min(1).optional(),
          content: z.string().optional().describe("Markdown completo que sustituye al actual"),
          version: z.string().optional().describe("La que dio get_kb_folder o get_kb_page; obligatoria con content"),
        })).min(1).max(MAX_FILES),
      },
    },
    async ({ folder, files: edits }) => {
      const pages = await loadTree();
      const found = findKbFolder(pages, folder);
      if (!found.ok) return err(found.error);
      const files = kbFolderFiles(pages, found.value.id);
      const texts = await loadTexts(files.map(({ page }) => page.id));
      // La ruta sale del árbol; el texto y el título para la versión, de la segunda lectura.
      const docs = files.flatMap(({ page, path }) => {
        const text = texts.get(page.id);
        return text ? [{ path, page: { ...page, ...text } }] : [];
      });
      const plan = planKbFolderEdit(docs, edits);
      if (!plan.ok) return err(`No se cambió nada.\n${plan.errors.map((line) => `- ${line}`).join("\n")}`);

      const results: Array<{ path: string; id: string; ok: boolean; version?: string; error?: string }> = [];
      for (const { page, path, data } of plan.changes) {
        try {
          const saved = await editKbPage(organizationId, page.id, data, kbTextVersion(page));
          results.push(saved.ok
            ? { path, id: page.id, ok: true, version: saved.version }
            : { path, id: page.id, ok: false, error: saved.reason === "missing" ? "Ya no existe" : "Cambió mientras se editaba; vuelve a leerlo" });
        } catch (error) {
          console.error("[mcp edit_kb_folder]", page.id, error);
          results.push({ path, id: page.id, ok: false, error: "No se pudo guardar" });
        }
      }
      const failed = results.filter((result) => !result.ok).length;
      return { ...json({ edited: results.length - failed, failed, files: results }), ...(failed > 0 && { isError: true }) };
    },
  );
}

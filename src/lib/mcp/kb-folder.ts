import { kbDescendants } from "../kb-trash-plan.ts";
import { kbTextVersion } from "../kb-version.ts";

/** Cálculos para leer y editar una carpeta de Docs desde el MCP, sin base de datos. */
export type KbNode = { id: string; title: string; parentId: string | null; isFolder: boolean };
/** `missing`: no hay ninguna, y no varias iguales. */
type Found<T> = { ok: true; value: T } | { ok: false; error: string; missing?: boolean };

const no = (error: string) => ({ ok: false as const, error });
const nameOf = (page: KbNode) => page.title.trim() || "Sin título";
/** «Guiones / Día 1» y «guiones/día 1» son la misma ruta. */
const pathKey = (path: string) => path.normalize("NFC").toLowerCase().split("/").map((part) => part.trim()).filter(Boolean).join("/");

/** Ruta de una página por los títulos de sus carpetas, desde `rootId` (sin incluirlo) o desde el inicio de Docs. */
export function kbPath(byId: ReadonlyMap<string, KbNode>, id: string, rootId: string | null = null): string {
  const parts: string[] = [];
  const seen = new Set<string>();
  for (let page = byId.get(id); page && page.id !== rootId && !seen.has(page.id); page = page.parentId ? byId.get(page.parentId) : undefined) {
    seen.add(page.id);
    parts.unshift(nameOf(page));
  }
  return parts.join("/");
}

/** Busca por id o por ruta. Si dos se llaman igual no elige: pide el id. */
function pick<T extends KbNode>(pages: readonly T[], ref: string, pathOf: (page: T) => string, what: string): Found<T> {
  const byId = pages.find((page) => page.id === ref);
  if (byId) return { ok: true, value: byId };
  const key = pathKey(ref);
  const same = key ? pages.filter((page) => pathKey(pathOf(page)) === key) : [];
  if (same.length === 1) return { ok: true, value: same[0] };
  if (same.length === 0) return { ...no(`${what} no encontrada: «${ref}»`), missing: true };
  return no(`Hay ${same.length} con la ruta «${ref}». Usa el id: ${same.map((page) => page.id).join(", ")}`);
}

export function findKbFolder<T extends KbNode>(pages: readonly T[], ref: string): Found<T> {
  const byId = new Map(pages.map((page) => [page.id, page]));
  return pick(pages.filter((page) => page.isFolder), ref, (page) => kbPath(byId, page.id), "Carpeta");
}

/** Los documentos de la carpeta con su ruta dentro de ella, en el orden en que se leen. */
export function kbFolderFiles<T extends KbNode>(pages: readonly T[], folderId: string, recursive = true): Array<{ page: T; path: string }> {
  const byId = new Map(pages.map((page) => [page.id, page]));
  const inside = new Set(kbDescendants(pages, folderId).map((page) => page.id));
  const files: Array<{ page: T; path: string }> = [];
  const walk = (parentId: string) => {
    for (const page of pages) {
      if (page.parentId !== parentId || !inside.delete(page.id)) continue;
      if (!page.isFolder) files.push({ page, path: kbPath(byId, page.id, folderId) });
      if (recursive) walk(page.id);
    }
  };
  walk(folderId);
  return files;
}

export type KbReplacement = { find: string; replaceWith: string; all?: boolean };
export type KbFileEdit = { file: string; title?: string; content?: string; version?: string; replace?: KbReplacement[] };

/** Aplica los cambios en orden. Un texto que no está, o que está varias veces sin `all`, es un error: no se adivina cuál. */
export function applyKbReplacements(content: string, replacements: readonly KbReplacement[]): Found<string> {
  let text = content;
  for (const { find, replaceWith, all } of replacements) {
    if (!find) return no("«find» no puede estar vacío");
    const parts = text.split(find);
    if (parts.length === 1) return no(`No está este texto: «${find.slice(0, 80)}»`);
    if (parts.length > 2 && !all) return no(`Este texto aparece ${parts.length - 1} veces: «${find.slice(0, 80)}». Añade más contexto o usa all: true`);
    text = parts.join(replaceWith);
  }
  return { ok: true, value: text };
}

export type KbDoc = KbNode & { content: string | null };
export type KbFileChange = { page: KbDoc; path: string; data: { title?: string; content?: string } };

/** Resuelve todos los cambios antes de escribir ninguno. Con un solo error no hay cambios que aplicar. */
export function planKbFolderEdit(files: ReadonlyArray<{ page: KbDoc; path: string }>, edits: readonly KbFileEdit[]): { ok: true; changes: KbFileChange[] } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const changes: KbFileChange[] = [];
  const used = new Set<string>();
  const pathOf = new Map(files.map(({ page, path }) => [page.id, path]));
  for (const edit of edits) {
    const fail = (message: string) => errors.push(`${edit.file}: ${message}`);
    const found = pick(files.map(({ page }) => page), edit.file, (page) => pathOf.get(page.id)!, "Página");
    if (!found.ok) {
      errors.push(`${found.error} (en esta carpeta)`);
      continue;
    }
    const page = found.value;
    if (used.has(page.id)) {
      fail("está dos veces en la petición");
      continue;
    }
    used.add(page.id);
    if (edit.content !== undefined && edit.replace) {
      fail("usa «content» o «replace», no los dos");
      continue;
    }
    const version = kbTextVersion(page);
    if (edit.content !== undefined && !edit.version) {
      fail("para cambiar el texto entero hace falta la «version» que da get_kb_folder");
      continue;
    }
    if (edit.version && edit.version !== version) {
      fail("cambió desde que se leyó; vuelve a leerlo antes de editar");
      continue;
    }
    const title = edit.title?.trim();
    if (edit.title !== undefined && !title) {
      fail("el título no puede quedar vacío");
      continue;
    }
    let content = edit.content;
    if (edit.replace) {
      const replaced = applyKbReplacements(page.content ?? "", edit.replace);
      if (!replaced.ok) {
        fail(replaced.error);
        continue;
      }
      content = replaced.value;
    }
    if (title === undefined && content === undefined) {
      fail("no hay nada que cambiar");
      continue;
    }
    changes.push({ page, path: pathOf.get(page.id)!, data: { ...(title !== undefined && { title }), ...(content !== undefined && { content }) } });
  }
  return errors.length ? { ok: false, errors } : { ok: true, changes };
}

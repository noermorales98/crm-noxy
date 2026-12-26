import { kbDescendants } from "./kb-trash-plan.ts";

/** Cálculos de la lista de Docs: dónde está cada página, si está compartida y en qué orden sale. */
export type KbListRow = {
  id: string;
  title: string;
  parentId: string | null;
  isFolder: boolean;
  updatedAt: string;
  /** Enlace público propio y activo. */
  isShared?: boolean;
  /** Si el enlace de esta carpeta incluye lo de dentro. */
  sharesChildren?: boolean;
  /** Nombre del proyecto público que la enseña, si está en alguno. */
  publicProject?: string | null;
};

/** Enseña también lo de dentro: su enlace lo incluye, o es una carpeta de un proyecto público. */
const showsInside = (page: KbListRow) => Boolean((page.isShared && page.sharesChildren) || (page.isFolder && page.publicProject));

/** Quién la vería, para los avisos: «Quien tenga el enlace de …». */
export function kbAudience(page: KbListRow): string {
  return page.isShared && page.sharesChildren
    ? `Quien tenga el enlace de «${page.title || "Sin título"}»`
    : `Quien tenga el enlace del proyecto público «${page.publicProject ?? ""}»`;
}

/** Antecesores de una página, del más lejano al más cercano. Aguanta ciclos y padres que ya no existen. */
export function kbAncestors<T extends KbListRow>(byId: ReadonlyMap<string, T>, id: string): T[] {
  const path: T[] = [];
  const seen = new Set<string>([id]);
  let parentId = byId.get(id)?.parentId ?? null;
  while (parentId && !seen.has(parentId)) {
    seen.add(parentId);
    const parent = byId.get(parentId);
    if (!parent) break;
    path.unshift(parent);
    parentId = parent.parentId;
  }
  return path;
}

export function kbLocation<T extends KbListRow>(byId: ReadonlyMap<string, T>, id: string): string {
  return kbAncestors(byId, id).map((page) => page.title || "Sin título").join(" / ");
}

/** Se puede abrir desde fuera: por su enlace, el de una carpeta que la contiene o un proyecto público. */
export function kbIsShared<T extends KbListRow>(byId: ReadonlyMap<string, T>, id: string): boolean {
  const own = byId.get(id);
  if (own?.isShared || own?.publicProject) return true;
  return kbAncestors(byId, id).some(showsInside);
}

/** Página o carpeta cuyo enlace público alcanza también a lo que se ponga dentro de `id`. */
export function kbSharedThrough<T extends KbListRow>(byId: ReadonlyMap<string, T>, id: string | null): T[] {
  if (!id) return [];
  const own = byId.get(id);
  return [...kbAncestors(byId, id), ...(own ? [own] : [])].filter(showsInside);
}

/** Lo que `id` tiene dentro, a cualquier nivel. `shared`: lo que se abre desde fuera, también por una carpeta que lo contiene. */
export function kbInside<T extends KbListRow>(pages: readonly T[], id: string): { docs: number; folders: number; shared: number; ids: string[] } {
  const inside = kbDescendants(pages, id);
  const byId = new Map(pages.map((page) => [page.id, page]));
  const folders = inside.filter((page) => page.isFolder).length;
  return { docs: inside.length - folders, folders, shared: inside.filter((page) => kbIsShared(byId, page.id)).length, ids: inside.map((page) => page.id) };
}

/** Qué enlace empezaría a enseñar la página si se mueve ahí; `null` si nadie nuevo podría abrirla. */
export function kbNewExposure<T extends KbListRow>(byId: ReadonlyMap<string, T>, id: string, destinationId: string | null): T | null {
  const already = new Set(kbSharedThrough(byId, id).map((page) => page.id));
  return kbSharedThrough(byId, destinationId).reverse().find((page) => !already.has(page.id)) ?? null;
}

/** Carpetas a las que se puede mover: nunca a sí misma ni a algo que está dentro de ella. */
export function kbMoveTargets<T extends KbListRow>(pages: readonly T[], id: string): Array<{ page: T; depth: number }> {
  const byId = new Map(pages.map((page) => [page.id, page]));
  return pages
    .filter((page) => page.isFolder && page.id !== id && !kbAncestors(byId, page.id).some((ancestor) => ancestor.id === id))
    .map((page) => ({ page, depth: kbAncestors(byId, page.id).length, key: [...kbAncestors(byId, page.id), page].map((p) => p.title).join("\u0000") }))
    .sort((a, b) => a.key.localeCompare(b.key, "es"))
    .map(({ page, depth }) => ({ page, depth }));
}

export type KbSort = "recent" | "title";

export function sortKbRows<T extends KbListRow>(rows: readonly T[], sort: KbSort): T[] {
  return [...rows].sort((a, b) =>
    sort === "title"
      ? (a.title || "Sin título").localeCompare(b.title || "Sin título", "es", { numeric: true })
      : new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  );
}

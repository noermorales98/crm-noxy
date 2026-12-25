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
};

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

/** Se puede abrir desde un enlace público: el suyo o el de una carpeta que la contiene. */
export function kbIsShared<T extends KbListRow>(byId: ReadonlyMap<string, T>, id: string): boolean {
  if (byId.get(id)?.isShared) return true;
  return kbAncestors(byId, id).some((page) => page.isShared && page.sharesChildren);
}

/** Página o carpeta cuyo enlace público alcanza también a lo que se ponga dentro de `id`. */
export function kbSharedThrough<T extends KbListRow>(byId: ReadonlyMap<string, T>, id: string | null): T[] {
  if (!id) return [];
  const own = byId.get(id);
  return [...kbAncestors(byId, id), ...(own ? [own] : [])].filter((page) => page.isShared && page.sharesChildren);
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

import type { KbNode } from "@/src/context/KbContext";

/** Una fila visible del árbol. El árbol se pinta como una sola lista: la librería de arrastre no admite listas anidadas. */
export type KbTreeRow = {
  page: KbNode;
  parentId: string | null;
  depth: number;
  /** Posición entre sus hermanas. */
  index: number;
};

type Children = (id: string) => KbNode[] | null;

/** Filas visibles, de arriba abajo. Lo que hay dentro de `collapsedId` no sale: es lo que se está arrastrando. */
export function kbTreeRows(root: readonly KbNode[], childrenOf: Children, isExpanded: (id: string) => boolean, collapsedId: string | null = null): KbTreeRow[] {
  const rows: KbTreeRow[] = [];
  const seen = new Set<string>();
  const add = (pages: readonly KbNode[], parentId: string | null, depth: number) => {
    pages.forEach((page, index) => {
      if (seen.has(page.id)) return;
      seen.add(page.id);
      rows.push({ page, parentId, depth, index });
      if (page.id !== collapsedId && isExpanded(page.id)) add(childrenOf(page.id) ?? [], page.id, depth + 1);
    });
  };
  add(root, null, 0);
  return rows;
}

export type KbTreeDrop = { parentId: string | null; index: number };

/**
 * Dónde cae lo arrastrado. Sobre una carpeta: dentro, al final. Entre dos filas: en ese hueco. Debajo de lo último de
 * una carpeta hay dos sitios posibles; se queda en su carpeta si venía de ella y, si no, fuera: para meter algo en una
 * carpeta hay que soltarlo encima o entre lo que ya tiene. `null` si no cambia nada o no se puede.
 */
export function kbTreeDrop(
  rows: readonly KbTreeRow[],
  draggedId: string,
  target: { onto: string } | { at: number },
  childrenOf: Children,
): KbTreeDrop | null {
  const dragged = rows.find((row) => row.page.id === draggedId);
  if (!dragged) return null;
  const rest = rows.filter((row) => row !== dragged);
  const byId = new Map(rest.map((row) => [row.page.id, row]));

  const changed = (drop: KbTreeDrop) => (drop.parentId === dragged.parentId && drop.index === dragged.index ? null : drop);

  let at: number;
  if ("onto" in target) {
    const onto = byId.get(target.onto);
    if (!onto) return null;
    if (onto.page.isFolder) {
      const inside = childrenOf(onto.page.id);
      const count = inside ? inside.filter((page) => page.id !== draggedId).length : onto.page._count.children;
      return changed({ parentId: onto.page.id, index: count });
    }
    at = rest.indexOf(onto) + 1;
  } else {
    at = Math.min(Math.max(target.at, 0), rest.length);
  }

  // Del hueco se sale hacia arriba: la carpeta de la fila anterior, la que la contiene… hasta el nivel de la siguiente.
  const next = rest[at];
  const candidates: Array<string | null> = [];
  if (next && (at === 0 || next.depth > rest[at - 1].depth)) candidates.push(next.parentId);
  else if (at === 0) candidates.push(null);
  else {
    for (let row: KbTreeRow | undefined = rest[at - 1]; row && row.depth >= (next?.depth ?? 0); row = row.parentId ? byId.get(row.parentId) : undefined) {
      candidates.push(row.parentId);
    }
  }
  const parentId = candidates.includes(dragged.parentId) ? dragged.parentId : candidates[candidates.length - 1];
  // El servidor no deja meter una carpeta dentro de una página.
  if (parentId && dragged.page.isFolder && parentId !== dragged.parentId && !byId.get(parentId)?.page.isFolder) return null;
  return changed({ parentId, index: rest.slice(0, at).filter((row) => row.parentId === parentId).length });
}

export function reorderList<T>(list: T[], fromIndex: number, toIndex: number): T[] {
  const next = [...list];
  const [removed] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, removed);
  return next;
}

export function moveBetweenLists(
  fromList: KbNode[],
  toList: KbNode[],
  fromIndex: number,
  toIndex: number
): { from: KbNode[]; to: KbNode[]; moved: KbNode } {
  const from = [...fromList];
  const to = [...toList];
  const [moved] = from.splice(fromIndex, 1);
  to.splice(toIndex, 0, moved);
  return { from, to, moved };
}

/** Cálculos de la papelera de Docs, sin base de datos. */
export const TRASH_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

type Node = { id: string; parentId: string | null };

/** Lo que cuelga de `rootId`, a cualquier nivel, sin la propia raíz. Aguanta ciclos. */
export function kbDescendants<T extends Node>(pages: readonly T[], rootId: string): T[] {
  const byParent = new Map<string, T[]>();
  for (const page of pages) {
    if (!page.parentId) continue;
    const list = byParent.get(page.parentId);
    if (list) list.push(page);
    else byParent.set(page.parentId, [page]);
  }
  const seen = new Set([rootId]);
  const found: T[] = [];
  const queue = [rootId];
  for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
    for (const child of byParent.get(id) ?? []) {
      if (seen.has(child.id)) continue;
      seen.add(child.id);
      found.push(child);
      queue.push(child.id);
    }
  }
  return found;
}

/** Orden de los hermanos cuando `removedId` se va y deja en su sitio lo que tenía dentro. */
export function liftChildren(siblings: readonly string[], removedId: string, children: readonly string[]): string[] {
  const at = siblings.indexOf(removedId);
  if (at < 0) return [...siblings, ...children];
  return [...siblings.slice(0, at), ...children, ...siblings.slice(at + 1)];
}

export const trashCutoff = (now: Date): Date => new Date(now.getTime() - TRASH_DAYS * DAY_MS);

/** Días completos o empezados que quedan antes de eliminarse del todo. */
export function trashDaysLeft(deletedAt: Date | string, now: Date): number {
  const end = new Date(deletedAt).getTime() + TRASH_DAYS * DAY_MS;
  return Math.max(0, Math.ceil((end - now.getTime()) / DAY_MS));
}

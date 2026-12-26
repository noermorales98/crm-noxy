import type { Prisma } from "@prisma/client";
import { prisma } from "@/src/lib/db";
import { rebaseAnchors, type Anchor } from "@/src/lib/kb-anchor-rebase";
import { KB_LIVE } from "@/src/lib/kb-live";
import { claimKbParent } from "@/src/lib/kb-trash";

type Tx = Prisma.TransactionClient;
type PlacedAnchor = Anchor & { id: string };

/** Aparta la página hasta que acabe la operación y devuelve su texto de ahora mismo; `null` si ya no existe. */
export async function lockKbPageContent(tx: Tx, id: string): Promise<{ content: string } | null> {
  const [row] = await tx.$queryRaw<Array<{ content: string | null }>>`SELECT content FROM KbPage WHERE id = ${id} AND deletedAt IS NULL FOR UPDATE`;
  return row ? { content: row.content ?? "" } : null;
}

/** Guarda las posiciones que cambiaron. Las que se desplazan lo mismo van juntas: puede haber muchas. */
export async function moveKbAnchors(tx: Tx, before: readonly PlacedAnchor[], after: readonly Anchor[]): Promise<void> {
  const groups = new Map<string, { ids: string[]; data: Prisma.KbSuggestionUpdateManyMutationInput }>();
  before.forEach((old, i) => {
    const { startOffset, endOffset } = after[i];
    if (startOffset === old.startOffset && endOffset === old.endOffset) return;
    const slides = [old.startOffset, old.endOffset, startOffset, endOffset].every((value) => value !== null && value >= 0);
    const by = slides ? [startOffset! - old.startOffset!, endOffset! - old.endOffset!] : [];
    const key = slides ? `+${by}` : `=${startOffset},${endOffset}`;
    const group = groups.get(key) ?? { ids: [], data: slides ? { startOffset: { increment: by[0] }, endOffset: { increment: by[1] } } : { startOffset, endOffset } };
    group.ids.push(old.id);
    groups.set(key, group);
  });
  for (const { ids, data } of groups.values()) await tx.kbSuggestion.updateMany({ where: { id: { in: ids } }, data });
}

/**
 * Guarda una página de Docs. Si cambia el texto, en la misma operación recoloca las sugerencias pendientes: así cada
 * una sigue señalando su frase y no otra igual. Todo lo que escriba `content` debe pasar por aquí.
 * Si cambia de carpeta, el destino se comprueba en la misma operación (`KbParentError` si no vale).
 * Devuelve cuántas páginas se escribieron: 0 si `where` ya no coincide o está en la papelera.
 */
export async function saveKbPage(where: Prisma.KbPageWhereInput & { id: string; organizationId: string }, data: Prisma.KbPageUncheckedUpdateManyInput): Promise<number> {
  const liveWhere = { ...where, ...KB_LIVE };
  const content = data.content;
  const parentId = typeof data.parentId === "string" ? data.parentId : null;
  const keepsText = content === undefined || (typeof content === "object" && content !== null);
  if (keepsText && !parentId) return (await prisma.kbPage.updateMany({ where: liveWhere, data })).count;

  return prisma.$transaction(
    async (tx) => {
      if (parentId) await claimKbParent(tx, where.organizationId, parentId, where.id);
      if (keepsText) return (await tx.kbPage.updateMany({ where: liveWhere, data })).count;
      const old = await lockKbPageContent(tx, where.id);
      if (!old) return 0;
      const saved = await tx.kbPage.updateMany({ where: liveWhere, data });
      if (saved.count === 0 || old.content === (content ?? "")) return saved.count;
      const pending = await tx.kbSuggestion.findMany({
        where: { pageId: where.id, status: "PENDING", startOffset: { not: null } },
        select: { id: true, startOffset: true, endOffset: true, selectedText: true },
      });
      await moveKbAnchors(tx, pending, rebaseAnchors(old.content, content ?? "", pending));
      return saved.count;
    },
    { timeout: 15_000, maxWait: 10_000 },
  );
}

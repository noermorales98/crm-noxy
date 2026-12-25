import type { Prisma } from "@prisma/client";
import { prisma } from "@/src/lib/db";
import { rebaseAnchors } from "@/src/lib/kb-suggestions";

/**
 * Guarda una página de Docs. Si cambia el texto, en la misma operación recoloca las sugerencias pendientes: así cada
 * una sigue señalando su frase y no otra igual. Todo lo que escriba `content` debe pasar por aquí.
 * Devuelve cuántas páginas se escribieron: 0 si `where` ya no coincide.
 */
export async function saveKbPage(where: Prisma.KbPageWhereInput & { id: string }, data: Prisma.KbPageUncheckedUpdateManyInput): Promise<number> {
  const content = data.content;
  if (content === undefined || typeof content === "object" && content !== null) return (await prisma.kbPage.updateMany({ where, data })).count;

  return prisma.$transaction(async (tx) => {
    const old = await tx.kbPage.findFirst({ where, select: { content: true } });
    if (!old) return 0;
    const saved = await tx.kbPage.updateMany({ where, data });
    if (saved.count === 0 || (old.content ?? "") === (content ?? "")) return saved.count;
    const pending = await tx.kbSuggestion.findMany({
      where: { pageId: where.id, status: "PENDING", startOffset: { gte: 0 } },
      select: { id: true, startOffset: true, endOffset: true },
    });
    const moved = rebaseAnchors(old.content ?? "", content ?? "", pending);
    for (const [i, { id, startOffset, endOffset }] of moved.entries()) {
      if (startOffset === pending[i].startOffset && endOffset === pending[i].endOffset) continue;
      await tx.kbSuggestion.update({ where: { id }, data: { startOffset, endOffset } });
    }
    return saved.count;
  });
}

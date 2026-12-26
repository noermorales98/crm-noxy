import type { PrismaClient } from "@prisma/client";
import type { SuggestLibrary } from "./kb-folder-suggest.ts";
import { KB_LIVE } from "./kb-live.ts";

const MAX_DOCS = 1500;

/** Lo que hay en Docs para comparar: carpetas, principio de cada texto, clientes y sus relaciones. */
export async function loadSuggestLibrary(db: PrismaClient, organizationId: string): Promise<SuggestLibrary> {
  const [folders, docs, clients, links] = await Promise.all([
    db.kbPage.findMany({ where: { ...KB_LIVE, organizationId, isFolder: true }, select: { id: true, title: true } }),
    // Solo el principio: los textos enteros pesarían demasiado.
    db.$queryRaw<Array<{ id: string; title: string; excerpt: string | null; parentId: string | null }>>`
      SELECT id, title, LEFT(content, 1500) AS excerpt, parentId FROM KbPage
      WHERE organizationId = ${organizationId} AND deletedAt IS NULL AND isFolder = false AND parentId IS NOT NULL
      ORDER BY updatedAt DESC LIMIT ${MAX_DOCS}`,
    db.client.findMany({ where: { organizationId }, select: { id: true, name: true }, take: 2000 }),
    db.kbPageRelation.findMany({ where: { entityType: "CLIENT", page: { ...KB_LIVE, organizationId } }, select: { pageId: true, entityId: true }, take: 5000 }),
  ]);
  return { folders, docs: docs.map((doc) => ({ ...doc, excerpt: doc.excerpt ?? "" })), clients, links: links.map(({ pageId, entityId }) => ({ pageId, clientId: entityId })) };
}

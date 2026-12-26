import type { Prisma, PrismaClient } from "@prisma/client";
import { kbDescendants, liftChildren, trashCutoff } from "./kb-trash-plan.ts";
import { KB_LIVE } from "./kb-live.ts";

/**
 * Papelera de Docs. Lo borrado se marca con la fecha y con la página raíz del lote: lo que se borró junto se recupera
 * junto. Las marcas y el orden se escriben con SQL directo para no tocar `updatedAt`: borrar o recuperar no es editar.
 */
type Db = PrismaClient;
type Tx = Prisma.TransactionClient;

const TX = { timeout: 20_000, maxWait: 10_000 } as const;
const CHUNK = 500;

/** Una sola operación de árbol a la vez por organización: borrar, recuperar y crear carpetas propias no se cruzan. */
export async function lockOrgDocs(tx: Tx, organizationId: string): Promise<void> {
  await tx.$queryRaw`SELECT id FROM Organization WHERE id = ${organizationId} FOR UPDATE`;
}

/** Deja a los hermanos en ese orden, sin tocar su fecha de edición. */
export async function writeKbOrder(tx: Tx, organizationId: string, ids: readonly string[]): Promise<void> {
  for (const [i, id] of ids.entries()) {
    await tx.$executeRaw`UPDATE KbPage SET sortOrder = ${i} WHERE id = ${id} AND organizationId = ${organizationId} AND sortOrder <> ${i}`;
  }
}

/** Si `targetId` es la propia página o algo que cuelga de ella. No se cuelga aunque el árbol ya tenga un ciclo. */
export async function isInside(db: Pick<Tx, "kbPage">, organizationId: string, targetId: string, id: string): Promise<boolean> {
  if (targetId === id) return true;
  const pages = await db.kbPage.findMany({ where: { ...KB_LIVE, organizationId }, select: { id: true, parentId: true } });
  return kbDescendants(pages, id).some((page) => page.id === targetId);
}

/** No se puede colgar una página de ese sitio; `message` se enseña tal cual. */
export class KbParentError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

/** Comprueba el destino con el árbol apartado: entre mirar y escribir nadie más mueve ni borra. Llamar dentro de la transacción que escribe. */
export async function claimKbParent(tx: Tx, organizationId: string, parentId: string, id: string): Promise<void> {
  await lockOrgDocs(tx, organizationId);
  if ((await tx.kbPage.count({ where: { ...KB_LIVE, id: parentId, organizationId } })) === 0) throw new KbParentError("Esa carpeta ya no existe.", 404);
  if (await isInside(tx, organizationId, parentId, id)) throw new KbParentError("No puedes mover una carpeta dentro de sí misma", 400);
}

const inOrder = [{ sortOrder: "asc" as const }, { updatedAt: "desc" as const }];

/** Manda una página a la papelera. Sin `withContents`, lo de dentro sube al sitio donde estaba. `null` si ya no existe. */
export async function trashKbPage(db: Db, organizationId: string, id: string, withContents: boolean): Promise<{ count: number } | null> {
  return db.$transaction(async (tx) => {
    await lockOrgDocs(tx, organizationId);
    const pages = await tx.kbPage.findMany({ where: { ...KB_LIVE, organizationId }, select: { id: true, parentId: true }, orderBy: inOrder });
    const page = pages.find((p) => p.id === id);
    if (!page) return null;

    let gone = [id];
    if (withContents) {
      gone = [id, ...kbDescendants(pages, id).map((p) => p.id)];
    } else {
      const children = pages.filter((p) => p.parentId === id).map((p) => p.id);
      if (children.length > 0) {
        const siblings = pages.filter((p) => p.parentId === page.parentId).map((p) => p.id);
        await tx.$executeRaw`UPDATE KbPage SET parentId = ${page.parentId} WHERE parentId = ${id} AND organizationId = ${organizationId} AND deletedAt IS NULL`;
        await writeKbOrder(tx, organizationId, liftChildren(siblings, id, children));
      }
    }

    const now = new Date();
    for (let i = 0; i < gone.length; i += CHUNK) {
      const ids = gone.slice(i, i + CHUNK);
      const marks = ids.map(() => "?").join(",");
      await tx.$executeRawUnsafe(`UPDATE KbPage SET deletedAt = ?, trashRootId = ? WHERE organizationId = ? AND id IN (${marks})`, now, id, organizationId, ...ids);
      // Recuperar no vuelve a publicar nada: el enlace queda apagado.
      await tx.kbShare.updateMany({ where: { organizationId, pageId: { in: ids } }, data: { isEnabled: false } });
    }
    return { count: gone.length };
  }, TX);
}

/** Devuelve un lote entero a su sitio o, si ya no existe, al inicio de Docs. */
export async function restoreKbPage(db: Db, organizationId: string, rootId: string): Promise<{ parentId: string | null } | null> {
  return db.$transaction(async (tx) => {
    await lockOrgDocs(tx, organizationId);
    const root = await tx.kbPage.findFirst({
      where: { id: rootId, organizationId, trashRootId: rootId, deletedAt: { gte: trashCutoff(new Date()) } },
      select: { parentId: true },
    });
    if (!root) return null;
    const parent = root.parentId ? await tx.kbPage.findFirst({ where: { ...KB_LIVE, id: root.parentId, organizationId }, select: { id: true } }) : null;
    const parentId = parent?.id ?? null;
    const last = await tx.kbPage.aggregate({ where: { ...KB_LIVE, organizationId, parentId }, _max: { sortOrder: true } });
    await tx.$executeRaw`UPDATE KbPage SET parentId = ${parentId}, sortOrder = ${(last._max.sortOrder ?? -1) + 1} WHERE id = ${rootId} AND organizationId = ${organizationId}`;
    await tx.$executeRaw`UPDATE KbPage SET deletedAt = NULL, trashRootId = NULL WHERE organizationId = ${organizationId} AND trashRootId = ${rootId}`;
    return { parentId };
  }, TX);
}

/** Elimina del todo un lote que ya está en la papelera. No se puede recuperar. */
export async function purgeKbPage(db: Db, organizationId: string, rootId: string): Promise<number> {
  return (await db.kbPage.deleteMany({ where: { organizationId, trashRootId: rootId, deletedAt: { not: null } } })).count;
}

/** Elimina lo que lleva más de 30 días en la papelera, de todas las organizaciones. */
export async function purgeExpiredKbPages(db: Db, now = new Date()): Promise<number> {
  return (await db.kbPage.deleteMany({ where: { deletedAt: { lt: trashCutoff(now) } } })).count;
}

export type TrashRow = {
  id: string;
  title: string;
  emoji: string | null;
  iconColor: string | null;
  iconBg: string | null;
  isFolder: boolean;
  deletedAt: Date;
  /** Cuántas páginas y carpetas más se borraron con ella. */
  inside: number;
  /** Carpeta donde volvería; `null`, al inicio. */
  parent: { id: string; title: string } | null;
};

const TRASH_PAGE = 100;

export async function listKbTrash(db: Db, organizationId: string): Promise<{ rows: TrashRow[]; more: boolean }> {
  const found = await db.kbPage.findMany({
    where: { organizationId, deletedAt: { gte: trashCutoff(new Date()) }, trashRootId: { equals: db.kbPage.fields.id } },
    orderBy: { deletedAt: "desc" },
    take: TRASH_PAGE + 1,
    select: { id: true, title: true, emoji: true, iconColor: true, iconBg: true, isFolder: true, deletedAt: true, parent: { select: { id: true, title: true, deletedAt: true } } },
  });
  const roots = found.slice(0, TRASH_PAGE);
  const sizes = await db.kbPage.groupBy({ by: ["trashRootId"], where: { organizationId, deletedAt: { not: null }, trashRootId: { in: roots.map((r) => r.id) } }, _count: { _all: true } });
  const inside = new Map(sizes.map((s) => [s.trashRootId, s._count._all - 1]));
  return {
    more: found.length > TRASH_PAGE,
    rows: roots.map(({ parent, deletedAt, ...row }) => ({
      ...row,
      deletedAt: deletedAt!,
      inside: inside.get(row.id) ?? 0,
      parent: parent && !parent.deletedAt ? { id: parent.id, title: parent.title } : null,
    })),
  };
}

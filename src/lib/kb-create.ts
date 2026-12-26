import type { KbRelationType, Prisma, PrismaClient } from "@prisma/client";
import { KB_LIVE } from "./kb-live.ts";
import { lockOrgDocs } from "./kb-trash.ts";

export type NewKbPage = Omit<Prisma.KbPageUncheckedCreateInput, "id" | "sortOrder" | "relations" | "deletedAt" | "trashRootId"> & {
  relations?: Array<{ entityType: KbRelationType; entityId: string; entityLabel: string }>;
};

/**
 * Crea una página al final de su carpeta. Dice «parent-missing» si la carpeta no existe, es de otra organización o
 * está en la papelera, y «parent-not-folder» si se quiere meter una carpeta dentro de una página.
 */
export async function createKbPageIn(tx: Prisma.TransactionClient, { relations, ...data }: NewKbPage) {
  await lockOrgDocs(tx, data.organizationId);
  const parentId = data.parentId ?? null;
  if (parentId) {
    const parent = await tx.kbPage.findFirst({ where: { ...KB_LIVE, id: parentId, organizationId: data.organizationId }, select: { isFolder: true } });
    if (!parent) return { ok: false as const, reason: "parent-missing" as const };
    if (data.isFolder && !parent.isFolder) return { ok: false as const, reason: "parent-not-folder" as const };
  }
  const last = await tx.kbPage.aggregate({ where: { ...KB_LIVE, organizationId: data.organizationId, parentId }, _max: { sortOrder: true } });
  const page = await tx.kbPage.create({
    data: { ...data, parentId, sortOrder: (last._max.sortOrder ?? -1) + 1, ...(relations?.length && { relations: { create: relations } }) },
  });
  return { ok: true as const, page };
}

export const createKbPage = (db: PrismaClient, data: NewKbPage) => db.$transaction((tx) => createKbPageIn(tx, data), { timeout: 20_000, maxWait: 10_000 });

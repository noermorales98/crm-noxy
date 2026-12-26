import type { PrismaClient } from "@prisma/client";
import { KB_LIVE } from "./kb-live.ts";

/** Páginas que se abren desde el enlace de un proyecto público, con el nombre del proyecto. */
export async function publicProjectPages(db: PrismaClient, organizationId: string): Promise<Map<string, string>> {
  const projects = await db.project.findMany({ where: { organizationId, isPublic: true, publicToken: { not: null } }, select: { id: true, name: true } });
  if (projects.length === 0) return new Map();
  const names = new Map(projects.map((project) => [project.id, project.name]));
  const relations = await db.kbPageRelation.findMany({
    where: { entityType: "PROJECT", entityId: { in: [...names.keys()] }, page: { ...KB_LIVE, organizationId } },
    select: { pageId: true, entityId: true },
  });
  return new Map(relations.map((relation) => [relation.pageId, names.get(relation.entityId) ?? ""]));
}

/** De lo que está en la papelera, qué volvería a verse en un proyecto público al recuperarlo (la clave es la raíz del lote). */
export async function trashedInPublicProject(db: PrismaClient, organizationId: string, rootIds: string[]): Promise<Map<string, string>> {
  if (rootIds.length === 0) return new Map();
  const projects = await db.project.findMany({ where: { organizationId, isPublic: true, publicToken: { not: null } }, select: { id: true, name: true } });
  const names = new Map(projects.map((project) => [project.id, project.name]));
  if (names.size === 0) return new Map();
  const relations = await db.kbPageRelation.findMany({
    where: { entityType: "PROJECT", entityId: { in: [...names.keys()] }, page: { organizationId, deletedAt: { not: null }, trashRootId: { in: rootIds } } },
    select: { entityId: true, page: { select: { trashRootId: true } } },
  });
  return new Map(relations.map((relation) => [relation.page.trashRootId ?? "", names.get(relation.entityId) ?? ""]));
}

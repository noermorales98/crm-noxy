import type { PrismaClient } from "@prisma/client";
import { kbAudience, kbSharedThrough, type KbListRow } from "./kb-list.ts";
import { KB_LIVE } from "./kb-live.ts";
import { publicProjectPages, trashedInPublicProject } from "./kb-public-projects.ts";

/** Dice, para cada carpeta, quién de fuera vería lo que se ponga en ella; `null` si nadie. */
export async function kbExposureReader(db: PrismaClient, organizationId: string): Promise<(folderId: string | null) => string | null> {
  // Todas, no solo las carpetas: una página también puede tener páginas dentro.
  const [pages, inProjects] = await Promise.all([
    db.kbPage.findMany({ where: { ...KB_LIVE, organizationId }, select: { id: true, title: true, parentId: true, isFolder: true, share: { select: { isEnabled: true, includeChildren: true } } } }),
    publicProjectPages(db, organizationId),
  ]);
  const byId = new Map<string, KbListRow>(
    pages.map(({ share, ...page }) => [page.id, { ...page, updatedAt: "", isShared: Boolean(share?.isEnabled), sharesChildren: Boolean(share?.isEnabled && share.includeChildren), publicProject: inProjects.get(page.id) ?? null }]),
  );
  return (folderId) => {
    const through = kbSharedThrough(byId, folderId).at(-1);
    return through ? kbAudience(through) : null;
  };
}

/** Quién de fuera vería cada lote de la papelera al recuperarlo: por el sitio al que vuelve o por un proyecto público que aún lo enlaza. */
export async function trashExposure(db: PrismaClient, organizationId: string, rootIds: string[]): Promise<Map<string, string>> {
  if (rootIds.length === 0) return new Map();
  const [roots, exposureOf, inProjects] = await Promise.all([
    db.kbPage.findMany({ where: { organizationId, id: { in: rootIds }, deletedAt: { not: null } }, select: { id: true, parent: { select: { id: true, deletedAt: true } } } }),
    kbExposureReader(db, organizationId),
    trashedInPublicProject(db, organizationId, rootIds),
  ]);
  const found = new Map<string, string>();
  for (const { id, parent } of roots) {
    const project = inProjects.get(id);
    const who = exposureOf(parent && !parent.deletedAt ? parent.id : null) ?? (project === undefined ? null : `Quien tenga el enlace del proyecto público «${project}»`);
    if (who) found.set(id, who);
  }
  return found;
}

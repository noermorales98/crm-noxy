import { prisma } from "@/src/lib/db";
import type { ReconcileDb } from "./reconcile";
import type { JobGate } from "./daily-jobs";

export const prismaReconcileDb: ReconcileDb = {
  async rowsByKeys(keys) {
    if (keys.length === 0) return [];
    const rows = await prisma.socialMedia.findMany({ where: { r2Key: { in: keys } }, select: { id: true, organizationId: true, r2Key: true, deletedAt: true } });
    return rows.map((r) => ({ id: r.id, orgId: r.organizationId, r2Key: r.r2Key, deletedAt: r.deletedAt }));
  },
  async unattachedRows(cutoff, limit) {
    // Sin publicación viva: sin publicación o en borrador. Lo ligado a algo en curso o terminado lo gobierna `mediaDeletable`.
    const rows = await prisma.socialMedia.findMany({
      where: { deletedAt: null, createdAt: { lt: cutoff }, OR: [{ postId: null }, { post: { status: "DRAFT" } }] },
      select: { id: true, organizationId: true, r2Key: true, bytes: true },
      orderBy: { createdAt: "asc" },
      take: limit,
    });
    return rows.map((r) => ({ id: r.id, orgId: r.organizationId, r2Key: r.r2Key, bytes: r.bytes }));
  },
};

/** Marca diaria en `SocialJobRun`: el reclamo es atómico (compara la marca anterior) y se puede devolver si la tarea falla. */
export const prismaJobGate: JobGate = {
  async claim(name, now, minGapMs) {
    const row = await prisma.socialJobRun.findUnique({ where: { name } });
    if (!row) {
      try {
        await prisma.socialJobRun.create({ data: { name, lastRunAt: now } });
        return { previous: null };
      } catch {
        return null; // otra llamada la creó primero
      }
    }
    if (now.getTime() - row.lastRunAt.getTime() < minGapMs) return null;
    const r = await prisma.socialJobRun.updateMany({ where: { name, lastRunAt: row.lastRunAt }, data: { lastRunAt: now } });
    return r.count === 1 ? { previous: row.lastRunAt } : null;
  },
  async release(name, previous) {
    if (previous === null) await prisma.socialJobRun.deleteMany({ where: { name } });
    else await prisma.socialJobRun.updateMany({ where: { name }, data: { lastRunAt: previous } });
  },
};

import { prisma } from "@/src/lib/db";
import type { SchedulerDb } from "./scheduler";

export const prismaSchedulerDb: SchedulerDb = {
  async dueScheduled(now, staleBefore, limit) {
    const [due, stuck] = await Promise.all([
      prisma.socialPost.findMany({ where: { status: "SCHEDULED", scheduledAt: { lte: now } }, select: { id: true, organizationId: true }, orderBy: { scheduledAt: "asc" }, take: limit }),
      // Quedaron «publicando» y nadie los terminó (el proceso murió): se reanudan; cada destino se reclama de forma atómica.
      prisma.socialPost.findMany({ where: { status: "PUBLISHING", scheduledAt: { not: null }, updatedAt: { lt: staleBefore } }, select: { id: true, organizationId: true }, orderBy: { updatedAt: "asc" }, take: limit }),
    ]);
    return [...due.map((p) => ({ orgId: p.organizationId, postId: p.id, stuck: false })), ...stuck.map((p) => ({ orgId: p.organizationId, postId: p.id, stuck: true }))].slice(0, limit);
  },
  async dueTargets(now, staleBefore, limit) {
    const rows = await prisma.socialPostTarget.findMany({
      where: {
        OR: [
          // La red procesa un video y ya toca consultarlo.
          { status: "PROCESSING", OR: [{ nextCheckAt: null }, { nextCheckAt: { lte: now } }] },
          // Fallo pasajero con la espera cumplida. Lo incierto y lo permanente nunca se reintentan solos.
          { status: "FAILED", failKind: "TRANSIENT", outcomeUnknown: false, attempts: { lt: 3 }, nextCheckAt: { lte: now } },
          // Quedó «tomado» por un proceso que murió.
          { status: "CLAIMED", claimedAt: { lt: staleBefore } },
        ],
      },
      select: { id: true, postId: true, organizationId: true, status: true },
      orderBy: { updatedAt: "asc" },
      take: limit,
    });
    return rows.map((r) => ({ orgId: r.organizationId, postId: r.postId, targetId: r.id, kind: r.status === "PROCESSING" ? ("PROCESS" as const) : r.status === "CLAIMED" ? ("REAP" as const) : ("RETRY" as const) }));
  },
  async claimDue(orgId, postId, now) {
    const r = await prisma.socialPost.updateMany({ where: { id: postId, organizationId: orgId, status: "SCHEDULED", scheduledAt: { lte: now } }, data: { status: "PUBLISHING" } });
    return r.count === 1;
  },
};

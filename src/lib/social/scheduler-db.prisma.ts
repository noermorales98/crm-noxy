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
  async claimDue(orgId, postId, now) {
    const r = await prisma.socialPost.updateMany({ where: { id: postId, organizationId: orgId, status: "SCHEDULED", scheduledAt: { lte: now } }, data: { status: "PUBLISHING" } });
    return r.count === 1;
  },
};

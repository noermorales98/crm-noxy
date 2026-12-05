import { prisma } from "@/src/lib/db";
import type { AuditSink, DisconnectDb } from "./disconnect";

export const prismaDisconnectDb: DisconnectDb & AuditSink = {
  async findAccount(orgId, accountId) {
    return prisma.socialAccount.findFirst({ where: { id: accountId, organizationId: orgId }, select: { id: true, network: true, name: true } });
  },
  async postsOfAccount(orgId, accountId) {
    // Paginado por lotes: una cuenta grande no se corta en silencio (constitución #23).
    const ids = new Set<string>();
    let cursor: string | undefined;
    for (;;) {
      const batch = await prisma.socialPostTarget.findMany({ where: { organizationId: orgId, accountId }, select: { id: true, postId: true }, orderBy: { id: "asc" }, take: 1000, ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}) });
      for (const t of batch) ids.add(t.postId);
      if (batch.length < 1000) break;
      cursor = batch[batch.length - 1].id;
    }
    const all = [...ids];
    const withOthers = new Set<string>();
    for (let n = 0; n < all.length; n += 1000) {
      const chunk = all.slice(n, n + 1000);
      const others = await prisma.socialPostTarget.groupBy({ by: ["postId"], where: { organizationId: orgId, postId: { in: chunk }, accountId: { not: accountId } }, _count: { _all: true } });
      for (const o of others) withOthers.add(o.postId);
    }
    return all.map((postId) => ({ postId, otherTargets: withOthers.has(postId) ? 1 : 0 }));
  },
  async mediaOfPosts(orgId, postIds) {
    const out: { id: string; r2Key: string }[] = [];
    for (let n = 0; n < postIds.length; n += 1000) {
      const chunk = postIds.slice(n, n + 1000);
      let cursor: string | undefined;
      for (;;) {
        const batch = await prisma.socialMedia.findMany({ where: { organizationId: orgId, postId: { in: chunk }, deletedAt: null }, select: { id: true, r2Key: true }, orderBy: { id: "asc" }, take: 1000, ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}) });
        out.push(...batch);
        if (batch.length < 1000) break;
        cursor = batch[batch.length - 1].id;
      }
    }
    return out;
  },
  async busyTargets(orgId, accountId) {
    return prisma.socialPostTarget.count({ where: { organizationId: orgId, accountId, status: "CLAIMED" } });
  },
  async deleteTargets(orgId, accountId) {
    await prisma.socialPostTarget.deleteMany({ where: { organizationId: orgId, accountId } });
  },
  async deleteOrphanPosts(orgId, accountId, postIds) {
    for (let n = 0; n < postIds.length; n += 1000) {
      // Solo posts que de verdad no tienen destinos de otras cuentas; sus destinos caen en cascada.
      await prisma.socialPost.deleteMany({ where: { organizationId: orgId, id: { in: postIds.slice(n, n + 1000) }, targets: { none: { accountId: { not: accountId } } } } });
    }
  },
  async deleteAccount(orgId, accountId) {
    // Los videos que creó la medición automática se van con la cuenta (borrado de datos); los que registró una persona se quedan y solo pierden el enlace.
    await prisma.$transaction([
      prisma.video.deleteMany({ where: { organizationId: orgId, source: "SOCIAL", socialPostMetric: { accountId } } }),
      prisma.socialAccount.deleteMany({ where: { id: accountId, organizationId: orgId } }),
    ]);
  },
  async insertAudit(r) {
    await prisma.socialAuditLog.create({ data: { organizationId: r.organizationId, targetId: r.targetId, event: r.event, detail: r.detail as object } });
  },
};

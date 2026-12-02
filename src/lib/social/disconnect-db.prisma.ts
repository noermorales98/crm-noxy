import { prisma } from "@/src/lib/db";
import type { AuditSink, DisconnectDb } from "./disconnect";

export const prismaDisconnectDb: DisconnectDb & AuditSink = {
  async findAccount(orgId, accountId) {
    return prisma.socialAccount.findFirst({ where: { id: accountId, organizationId: orgId }, select: { id: true, network: true, name: true } });
  },
  async postsOfAccount(orgId, accountId) {
    const mine = await prisma.socialPostTarget.findMany({ where: { organizationId: orgId, accountId }, select: { postId: true }, take: 5000 });
    const ids = [...new Set(mine.map((t) => t.postId))];
    if (ids.length === 0) return [];
    const others = await prisma.socialPostTarget.groupBy({ by: ["postId"], where: { organizationId: orgId, postId: { in: ids }, accountId: { not: accountId } }, _count: { _all: true } });
    const byPost = new Map(others.map((o) => [o.postId, o._count._all]));
    return ids.map((postId) => ({ postId, otherTargets: byPost.get(postId) ?? 0 }));
  },
  async mediaOfPosts(orgId, postIds) {
    return prisma.socialMedia.findMany({ where: { organizationId: orgId, postId: { in: postIds }, deletedAt: null }, select: { id: true, r2Key: true }, take: 5000 });
  },
  async deleteTargets(orgId, accountId) {
    await prisma.socialPostTarget.deleteMany({ where: { organizationId: orgId, accountId } });
  },
  async deleteOrphanPosts(orgId, postIds) {
    // Solo los posts que de verdad se quedaron sin destinos.
    await prisma.socialPost.deleteMany({ where: { organizationId: orgId, id: { in: postIds }, targets: { none: {} } } });
  },
  async deleteAccount(orgId, accountId) {
    await prisma.socialAccount.deleteMany({ where: { id: accountId, organizationId: orgId } });
  },
  async insertAudit(r) {
    await prisma.socialAuditLog.create({ data: { organizationId: r.organizationId, targetId: r.targetId, event: r.event, detail: r.detail as object } });
  },
};

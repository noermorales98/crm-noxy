import { prisma } from "@/src/lib/db";
import type { MediaDb } from "./media-service";

/** Acceso a datos de los medios, siempre acotado a la organización. */
export const prismaMediaDb: MediaDb = {
  async findClient(orgId, clientId) {
    return prisma.contentClient.findFirst({ where: { id: clientId, organizationId: orgId }, select: { id: true } });
  },
  async findAccounts(orgId, clientId, ids) {
    const rows = await prisma.socialAccount.findMany({
      where: { id: { in: ids }, organizationId: orgId, contentClientId: clientId },
      select: { id: true, network: true },
      take: 20,
    });
    return rows.map((r) => ({ id: r.id, network: r.network as "INSTAGRAM" | "FACEBOOK" }));
  },
  async findMedia(orgId, mediaId) {
    const m = await prisma.socialMedia.findFirst({
      where: { id: mediaId, organizationId: orgId },
      select: { id: true, contentClientId: true, r2Key: true, bytes: true, contentType: true, width: true, height: true, durationSec: true, postId: true, createdAt: true, confirmedAt: true, deletedAt: true, post: { select: { status: true } } },
    });
    if (!m) return null;
    const { post, ...rest } = m;
    return { ...rest, postStatus: post?.status ?? null };
  },
  async confirmMedia(mediaId, d) {
    await prisma.socialMedia.updateMany({ where: { id: mediaId, deletedAt: null }, data: { bytes: d.bytes, width: d.width, height: d.height, confirmedAt: d.at, ...(d.durationSec !== undefined ? { durationSec: d.durationSec } : {}) } });
  },
  async listAbandonedCandidates(orgId, cutoff, take) {
    const rows = await prisma.socialMedia.findMany({
      where: { organizationId: orgId, deletedAt: null, createdAt: { lt: cutoff }, OR: [{ postId: null }, { post: { status: "DRAFT" } }] },
      select: { id: true, r2Key: true, createdAt: true, postId: true, deletedAt: true, post: { select: { status: true } } },
      orderBy: { createdAt: "asc" },
      take,
    });
    return rows.map(({ post, ...r }) => ({ ...r, postStatus: post?.status ?? null }));
  },
  async retainedBytes(orgId) {
    const r = await prisma.socialMedia.aggregate({ where: { organizationId: orgId, deletedAt: null, postId: { not: null } }, _sum: { bytes: true } });
    return r._sum.bytes ?? 0;
  },
  async deleteDraftPost(orgId, postId) {
    await prisma.socialPost.deleteMany({ where: { id: postId, organizationId: orgId, status: "DRAFT" } });
  },
};

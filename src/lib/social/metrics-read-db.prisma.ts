import { prisma } from "@/src/lib/db";
import type { MetricsReadDb } from "./metrics-read";

export const prismaMetricsReadDb: MetricsReadDb = {
  async posts(orgId, clientId, limit) {
    const rows = await prisma.socialPostMetric.findMany({
      where: { organizationId: orgId, contentClientId: clientId },
      select: { id: true, externalId: true, accountId: true, network: true, mediaType: true, permalink: true, caption: true, thumbnailUrl: true, publishedAt: true, views: true, reach: true, likes: true, comments: true, saves: true, shares: true, interactions: true },
      orderBy: { publishedAt: "desc" },
      take: limit,
    });
    return rows;
  },
  async dailies(orgId, clientId, from, to) {
    const rows = await prisma.socialAccountDaily.findMany({
      where: { organizationId: orgId, account: { contentClientId: clientId, organizationId: orgId }, day: { gte: from, lte: to } },
      select: { day: true, followers: true, reach: true, account: { select: { network: true } } },
      orderBy: { day: "asc" },
      take: 2000,
    });
    return rows.map((r) => ({ network: r.account.network, day: r.day, followers: r.followers, reach: r.reach }));
  },
  async accounts(orgId, clientId) {
    return prisma.socialAccount.findMany({
      where: { organizationId: orgId, contentClientId: clientId, status: { not: "DISCONNECTED" } },
      select: { id: true, network: true, name: true, insightsStatus: true, insightsCheckedAt: true },
      orderBy: { createdAt: "asc" },
      take: 100,
    });
  },
  async pieceLinks(orgId, clientId, externalIds) {
    if (externalIds.length === 0) return [];
    // Los ids de Facebook llegan como «página_publicación»: se buscan también por el tramo final.
    const ids = [...new Set(externalIds.flatMap((e) => [e, e.split("_").pop() ?? e]))];
    const rows = await prisma.socialPostTarget.findMany({
      where: { organizationId: orgId, externalPostId: { in: ids }, post: { contentClientId: clientId } },
      select: { externalPostId: true, post: { select: { contentItemId: true } } },
      take: 1000,
    });
    return rows.flatMap((r) => (r.externalPostId ? [{ externalPostId: r.externalPostId, contentItemId: r.post.contentItemId }] : []));
  },
};

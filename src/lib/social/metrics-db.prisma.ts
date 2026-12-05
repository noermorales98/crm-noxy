import { prisma } from "@/src/lib/db";
import type { MetricsDb } from "./metrics-collector";

export const prismaMetricsDb: MetricsDb = {
  async accountsToMeasure(limit, notCheckedSince, scope) {
    const rows = await prisma.socialAccount.findMany({
      where: { status: "CONNECTED", ...(scope ? { organizationId: scope.orgId, contentClientId: scope.clientId } : {}), OR: [{ insightsCheckedAt: null }, { insightsCheckedAt: { lt: notCheckedSince } }] },
      select: { id: true, organizationId: true, contentClientId: true, network: true, externalId: true, accessTokenEnc: true, scopes: true },
      orderBy: [{ insightsCheckedAt: { sort: "asc", nulls: "first" } }, { createdAt: "asc" }],
      take: limit,
    });
    return rows.map((r) => ({ id: r.id, orgId: r.organizationId, clientId: r.contentClientId, network: r.network, externalId: r.externalId, tokenEnc: r.accessTokenEnc, scopes: r.scopes }));
  },
  async claim(orgId, accountId, notCheckedSince, at) {
    const r = await prisma.socialAccount.updateMany({
      where: { id: accountId, organizationId: orgId, status: "CONNECTED", OR: [{ insightsCheckedAt: null }, { insightsCheckedAt: { lt: notCheckedSince } }] },
      data: { insightsCheckedAt: at },
    });
    return r.count === 1;
  },
  async setStatus(orgId, accountId, status, at) {
    await prisma.socialAccount.updateMany({ where: { id: accountId, organizationId: orgId }, data: { insightsStatus: status, insightsCheckedAt: at } });
  },
  async flagReconnect(orgId, accountId) {
    await prisma.socialAccount.updateMany({ where: { id: accountId, organizationId: orgId, status: "CONNECTED" }, data: { status: "RECONNECT_NEEDED" } });
  },
  async saveDaily(orgId, accountId, day, n) {
    await prisma.socialAccountDaily.upsert({
      where: { accountId_day: { accountId, day } },
      create: { organizationId: orgId, accountId, day, followers: n.followers, mediaCount: n.mediaCount, reach: n.reach },
      update: { followers: n.followers, mediaCount: n.mediaCount, reach: n.reach },
    });
  },
  async storedPosts(orgId, accountId, externalIds) {
    if (externalIds.length === 0) return [];
    return prisma.socialPostMetric.findMany({
      where: { organizationId: orgId, accountId, externalId: { in: externalIds } },
      select: { externalId: true, publishedAt: true, measuredAt: true },
      take: 200,
    });
  },
  async savePost(orgId, a, item, n, at) {
    const data = { mediaType: item.mediaType, permalink: item.permalink, caption: item.caption, thumbnailUrl: item.thumbnailUrl, publishedAt: item.publishedAt, ...n, measuredAt: at };
    await prisma.socialPostMetric.upsert({
      where: { accountId_externalId: { accountId: a.id, externalId: item.externalId } },
      create: { organizationId: orgId, contentClientId: a.clientId, accountId: a.id, network: a.network, externalId: item.externalId, ...data },
      update: data,
    });
  },
};

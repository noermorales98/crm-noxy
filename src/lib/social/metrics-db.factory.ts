import type { PrismaClient } from "@prisma/client";
// @ts-expect-error Node runner requires an explicit extension.
import { ENABLED_NETWORKS } from "./networks.ts";
import type { MetricsDb } from "./metrics-collector";
// @ts-expect-error Node runner requires an explicit extension.
import { isVideoType, syncVideo, type VideoPort } from "./video-sync.ts";

export const createPrismaMetricsDb = (prisma: PrismaClient): MetricsDb => ({
  async accountsToMeasure(limit, notCheckedSince, scope) {
    const rows = await prisma.socialAccount.findMany({
      where: { status: "CONNECTED", network: { in: [...ENABLED_NETWORKS] }, ...(scope ? { organizationId: scope.orgId, contentClientId: scope.clientId } : {}), OR: [{ insightsCheckedAt: null }, { insightsCheckedAt: { lt: notCheckedSince } }] },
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
  async syncVideos(orgId, a) {
    const rows = await prisma.socialPostMetric.findMany({
      where: { organizationId: orgId, contentClientId: a.clientId, network: a.network },
      select: { id: true, accountId: true, externalId: true, mediaType: true, caption: true, publishedAt: true },
      orderBy: { publishedAt: "desc" },
      take: 200,
    });
    const videoPort = createVideoPort(prisma);
    // Toda publicación medida entra a «Publicaciones». Los pares del día (para no adivinar el manual) son solo los videos.
    const peers = rows.filter((r) => isVideoType(r.mediaType)).map((r) => r.publishedAt);
    for (const r of rows.filter((v) => v.accountId === a.id)) {
      await syncVideo(videoPort, orgId, { clientId: a.clientId, network: a.network }, r, r.id, peers);
    }
  },
});

const createVideoPort = (prisma: PrismaClient): VideoPort => ({
  async isLinked(orgId, metricId) {
    return !!(await prisma.video.findFirst({ where: { organizationId: orgId, socialPostMetricId: metricId }, select: { id: true } }));
  },
  async candidates(orgId, clientId, from, to) {
    // Solo videos de una persona (source null), de esta marca, sin enlazar. take 50 basta: con más de uno el mismo día no se adivina.
    return prisma.video.findMany({ where: { organizationId: orgId, contentClientId: clientId, source: null, socialPostMetricId: null, publishedAt: { gte: from, lte: to } }, select: { id: true, platform: true, publishedAt: true }, take: 50 });
  },
  async link(orgId, videoId, metricId) {
    const r = await prisma.video.updateMany({ where: { id: videoId, organizationId: orgId, socialPostMetricId: null }, data: { socialPostMetricId: metricId } });
    return r.count === 1;
  },
  async contentItemFor(orgId, clientId, remoteIds) {
    const link = await prisma.socialPostTarget.findFirst({ where: { organizationId: orgId, externalPostId: { in: remoteIds }, post: { contentClientId: clientId } }, select: { post: { select: { contentItemId: true } } } });
    return link?.post.contentItemId ?? null;
  },
  async create(r) {
    try {
      await prisma.video.create({ data: { organizationId: r.orgId, contentClientId: r.clientId, contentItemId: r.contentItemId, socialPostMetricId: r.metricId, source: "SOCIAL", title: r.title, platform: r.platform, publishedAt: r.publishedAt } });
      return "created";
    } catch (e) {
      if ((e as { code?: string })?.code === "P2002") return "duplicate"; // dos pasadas a la vez: gana una
      throw e;
    }
  },
});

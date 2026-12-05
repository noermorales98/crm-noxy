import { prisma } from "@/src/lib/db";
import type { MetricsDb } from "./metrics-collector";
import { isVideoType, pickManualMatch, PLATFORM_LABEL, videoTitle } from "./video-sync";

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
    const row = await prisma.socialPostMetric.upsert({
      where: { accountId_externalId: { accountId: a.id, externalId: item.externalId } },
      create: { organizationId: orgId, contentClientId: a.clientId, accountId: a.id, network: a.network, externalId: item.externalId, ...data },
      update: data,
      select: { id: true },
    });
    // «Videos registrados»: un fallo aquí no debe perder la medición ya guardada.
    if (isVideoType(item.mediaType)) await syncVideo(orgId, a, item, row.id).catch((e) => console.error("[social/metrics] video:", e instanceof Error ? e.name : "error"));
  },
};

/** Una publicación de video medida = una fila en «Videos registrados» (los números salen en vivo de la medición). */
async function syncVideo(orgId: string, a: { clientId: string; network: string }, item: { externalId: string; mediaType: string; caption: string | null; publishedAt: Date }, metricId: string) {
  if (await prisma.video.findFirst({ where: { organizationId: orgId, socialPostMetricId: metricId }, select: { id: true } })) return; // ya enlazado: lo demás es en vivo
  // ¿La registró alguien a mano? Misma marca, red y día; solo si hay exactamente uno.
  const near = await prisma.video.findMany({
    where: { organizationId: orgId, contentClientId: a.clientId, source: null, socialPostMetricId: null, publishedAt: { gte: new Date(item.publishedAt.getTime() - 2 * 86_400_000), lte: new Date(item.publishedAt.getTime() + 2 * 86_400_000) } },
    select: { id: true, platform: true, publishedAt: true },
    take: 50,
  });
  const matched = pickManualMatch(near, a.network, item.publishedAt);
  if (matched) {
    await prisma.video.updateMany({ where: { id: matched, organizationId: orgId, socialPostMetricId: null }, data: { socialPostMetricId: metricId } });
    return;
  }
  // La pieza del calendario, si la publicación salió del CRM (el id remoto de Facebook llega como «página_publicación»).
  const link = await prisma.socialPostTarget.findFirst({
    where: { organizationId: orgId, externalPostId: { in: [item.externalId, item.externalId.split("_").pop() ?? item.externalId] }, post: { contentClientId: a.clientId } },
    select: { post: { select: { contentItemId: true } } },
  });
  await prisma.video.create({
    data: { organizationId: orgId, contentClientId: a.clientId, contentItemId: link?.post.contentItemId ?? null, socialPostMetricId: metricId, source: "SOCIAL", title: videoTitle(item.caption, item.publishedAt, item.mediaType), platform: PLATFORM_LABEL[a.network] ?? a.network, publishedAt: item.publishedAt },
  }).catch((e: { code?: string }) => { if (e?.code !== "P2002") throw e; }); // dos pasadas a la vez: gana una
}

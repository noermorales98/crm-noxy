import { prisma } from "@/src/lib/db";
import type { PublisherDb } from "./publisher";

export const prismaPublisherDb: PublisherDb = {
  async mediaInfo(orgId, clientId, mediaId) {
    return prisma.socialMedia.findFirst({
      where: { id: mediaId, organizationId: orgId, contentClientId: clientId, postId: null, deletedAt: null, confirmedAt: { not: null } },
      select: { contentType: true, bytes: true, width: true, height: true, durationSec: true },
    });
  },
  async accountNetworks(orgId, clientId, ids) {
    const unique = [...new Set(ids)];
    const rows = await prisma.socialAccount.findMany({ where: { id: { in: unique }, organizationId: orgId, contentClientId: clientId }, select: { network: true }, take: 20 });
    return rows.length === unique.length ? rows.map((r) => r.network) : null;
  },
  async createPost(i) {
    const ids = [...new Set(i.accounts.map((a) => a.accountId))];
    if (ids.length === 0 || ids.length !== i.accounts.length) return { ok: false };
    if (i.mediaIds.length === 0 || new Set(i.mediaIds).size !== i.mediaIds.length) return { ok: false };
    // Cuentas, archivos y pieza deben ser de la misma organización y del mismo cliente del post; si algo no cuadra → no se crea nada.
    const accounts = await prisma.socialAccount.count({ where: { id: { in: ids }, organizationId: i.orgId, contentClientId: i.clientId } });
    if (accounts !== ids.length) return { ok: false };
    return prisma.$transaction(async (tx) => {
      if (i.contentItemId) {
        const item = await tx.contentItem.count({ where: { id: i.contentItemId, organizationId: i.orgId, clientId: i.clientId } });
        if (item !== 1) return { ok: false as const };
      }
      const free = await tx.socialMedia.count({
        where: { id: { in: i.mediaIds }, organizationId: i.orgId, contentClientId: i.clientId, postId: null, deletedAt: null, confirmedAt: { not: null } },
      });
      if (free !== i.mediaIds.length) return { ok: false as const };
      const post = await tx.socialPost.create({
        data: { organizationId: i.orgId, contentClientId: i.clientId, captionBase: i.caption, kind: i.kind, contentItemId: i.contentItemId ?? null, status: i.scheduledAt ? "SCHEDULED" : "DRAFT", scheduledAt: i.scheduledAt ?? null, createdById: i.userId },
        select: { id: true },
      });
      await tx.socialPostTarget.createMany({
        data: i.accounts.map((a) => ({ organizationId: i.orgId, postId: post.id, accountId: a.accountId, captionOverride: a.caption ?? null })),
      });
      // Cada archivo se toma de forma atómica y recibe su lugar en el carrusel; si otro se lo llevó antes, todo se deshace.
      for (let n = 0; n < i.mediaIds.length; n++) {
        const claimed = await tx.socialMedia.updateMany({ where: { id: i.mediaIds[n], organizationId: i.orgId, postId: null }, data: { postId: post.id, sortOrder: n } });
        if (claimed.count !== 1) throw new Error("medio ya tomado");
      }
      return { ok: true as const, postId: post.id };
    }).catch((e) => {
      if (e instanceof Error && e.message === "medio ya tomado") return { ok: false as const };
      throw e; // una caída de la base no debe verse como «no encontrado»
    });
  },
  async reopenScheduled(orgId, postId) {
    const r = await prisma.socialPost.updateMany({ where: { id: postId, organizationId: orgId, status: "SCHEDULED" }, data: { status: "DRAFT", scheduledAt: null } });
    return r.count === 1;
  },
  async deletePost(orgId, postId) {
    // Los destinos se van en cascada; los archivos ya se borraron de R2 y quedan con la marca de borrado.
    await prisma.socialPost.deleteMany({ where: { id: postId, organizationId: orgId } });
  },
  async deleteDraftPost(orgId, postId) {
    await prisma.socialPost.deleteMany({ where: { id: postId, organizationId: orgId, status: "DRAFT" } });
  },
  async getPost(orgId, postId) {
    const p = await prisma.socialPost.findFirst({
      where: { id: postId, organizationId: orgId },
      select: {
        id: true, contentClientId: true, captionBase: true, status: true, kind: true, contentItemId: true,
        targets: { select: { id: true, accountId: true, status: true, attempts: true, lastAttemptAt: true, outcomeUnknown: true, permalink: true, error: true, captionOverride: true, containerId: true, nextCheckAt: true, failKind: true, externalPostId: true, account: { select: { network: true, externalId: true, name: true, status: true, accessTokenEnc: true } } }, orderBy: { createdAt: "asc" }, take: 20 },
        media: { select: { id: true, url: true, r2Key: true, deletedAt: true, kind: true, sortOrder: true }, orderBy: { sortOrder: "asc" }, take: 10 },
      },
    });
    if (!p) return null;
    return {
      id: p.id, clientId: p.contentClientId, captionBase: p.captionBase, status: p.status, kind: p.kind, contentItemId: p.contentItemId,
      targets: p.targets.map((t) => ({ id: t.id, accountId: t.accountId, network: t.account.network, externalId: t.account.externalId, accountName: t.account.name, accountStatus: t.account.status, tokenEnc: t.account.accessTokenEnc, status: t.status, attempts: t.attempts, lastAttemptAt: t.lastAttemptAt, outcomeUnknown: t.outcomeUnknown, permalink: t.permalink, error: t.error, captionOverride: t.captionOverride, containerId: t.containerId, nextCheckAt: t.nextCheckAt, failKind: t.failKind, externalPostId: t.externalPostId })),
      media: p.media,
    };
  },
  async claimTarget(orgId, targetId, claimToken, now, allowUnknown) {
    const r = await prisma.socialPostTarget.updateMany({
      where: { id: targetId, organizationId: orgId, status: { in: ["PENDING", "FAILED"] }, attempts: { lt: 3 }, ...(allowUnknown ? {} : { outcomeUnknown: false }) },
      data: { status: "CLAIMED", claimToken, claimedAt: now, lastAttemptAt: now },
    });
    return r.count === 1;
  },
  async finishTarget(orgId, targetId, claimToken, r) {
    await prisma.socialPostTarget.updateMany({
      where: { id: targetId, organizationId: orgId, claimToken },
      data: { status: r.status, externalPostId: r.externalPostId, permalink: r.permalink, error: r.error ?? null, outcomeUnknown: r.outcomeUnknown, attempts: r.attempts, lastAttemptAt: r.at, claimToken: null, claimedAt: null, publishedAt: r.status === "PUBLISHED" ? r.at : null, failKind: r.failKind ?? null, nextCheckAt: r.nextCheckAt ?? null, errorDetail: r.errorDetail ?? null },
    });
  },
  async markProcessing(orgId, targetId, claimToken, i) {
    await prisma.socialPostTarget.updateMany({
      where: { id: targetId, organizationId: orgId, claimToken },
      data: { status: "PROCESSING", containerId: i.containerId, nextCheckAt: i.nextCheckAt, attempts: i.attempts, claimToken: null, claimedAt: null, ...(i.startedAt ? { lastAttemptAt: i.startedAt } : {}) },
    });
  },
  async claimCheck(orgId, targetId, claimToken, now) {
    // Atómico: solo una llamada del cron gana la consulta. No toca `lastAttemptAt` (de ahí se cuentan los 30 min).
    const r = await prisma.socialPostTarget.updateMany({
      where: { id: targetId, organizationId: orgId, status: "PROCESSING", claimToken: null, OR: [{ nextCheckAt: null }, { nextCheckAt: { lte: now } }] },
      data: { status: "CLAIMED", claimToken, claimedAt: now },
    });
    return r.count === 1;
  },
  async setAccountStatus(orgId, accountId, status) {
    await prisma.socialAccount.updateMany({ where: { id: accountId, organizationId: orgId }, data: { status } });
  },
  async setPostStatus(orgId, postId, status, publishedAt) {
    await prisma.socialPost.updateMany({ where: { id: postId, organizationId: orgId }, data: { status, ...(publishedAt ? { publishedAt } : {}) } });
  },
  async staleClaimed(orgId, before) {
    const rows = await prisma.socialPostTarget.findMany({ where: { organizationId: orgId, status: "CLAIMED", claimedAt: { lt: before } }, select: { id: true, postId: true, accountId: true, claimToken: true, attempts: true }, take: 100 });
    return rows;
  },
  async notifyReconnect(orgId, account) {
    // Un aviso por cuenta mientras no se haya leído.
    const exists = await prisma.notification.findFirst({ where: { organizationId: orgId, type: "SOCIAL_ACCOUNT_RECONNECT", isRead: false, entityId: account.id }, select: { id: true } });
    if (exists) return;
    await prisma.notification.create({ data: { organizationId: orgId, type: "SOCIAL_ACCOUNT_RECONNECT", title: "Reconecta una cuenta", body: `La cuenta ${account.name} perdió el acceso. Reconéctala en Social Hub para seguir publicando.`, link: "/contenido/social", entityId: account.id } });
  },
  async markContentUploaded(orgId, itemId, at) {
    // Solo si aún no está «subido»: una pieza ya subida conserva su fecha original.
    await prisma.contentItem.updateMany({ where: { id: itemId, organizationId: orgId, publishStatus: { not: "subido" } }, data: { publishStatus: "subido", uploadedAt: at } });
  },
  async notifyPostFailed(orgId, i) {
    // Un aviso por cuenta y publicación (nunca con tokens ni con el texto de la publicación).
    const body = `No se pudo publicar en ${i.accountName}. ${i.reason}`.slice(0, 500);
    const exists = await prisma.notification.findFirst({ where: { organizationId: orgId, type: "SOCIAL_POST_FAILED", entityId: i.postId, body }, select: { id: true } });
    if (exists) return;
    await prisma.notification.create({ data: { organizationId: orgId, type: "SOCIAL_POST_FAILED", title: "Una publicación falló", body, link: "/contenido/social", entityId: i.postId } });
  },
};

import { Prisma } from "@prisma/client";
import { prisma } from "@/src/lib/db";
import type { QuotaStore, QuotaTx } from "./quota-service";
import type { Threshold } from "./rules/quota";

type Client = Prisma.TransactionClient;

function makeTx(c: Client): QuotaTx {
  return {
    async sumBytes(orgId) {
      const r = await c.socialMedia.aggregate({ where: { organizationId: orgId, deletedAt: null }, _sum: { bytes: true } });
      return r._sum.bytes ?? 0;
    },
    async retainedBy(orgId) {
      const g = await c.socialMedia.groupBy({
        by: ["postId"],
        where: { organizationId: orgId, deletedAt: null },
        _sum: { bytes: true },
        orderBy: { _sum: { bytes: "desc" } },
        take: 10,
      });
      return g.map((x) => ({ postId: x.postId, bytes: x._sum.bytes ?? 0 }));
    },
    async createMedia(i) {
      const m = await c.socialMedia.create({ data: i, select: { id: true } });
      return { id: m.id };
    },
    async markDeleted(orgId, mediaId, at) {
      const m = await c.socialMedia.findFirst({ where: { id: mediaId, organizationId: orgId, deletedAt: null }, select: { bytes: true } });
      if (!m) return null;
      const r = await c.socialMedia.updateMany({ where: { id: mediaId, organizationId: orgId, deletedAt: null }, data: { deletedAt: at } });
      return r.count === 1 ? m.bytes : null;
    },
    async activeThresholds(orgId) {
      const rows = await c.storageAlert.findMany({ where: { organizationId: orgId }, select: { threshold: true }, take: 10 });
      return rows.map((r) => r.threshold as Threshold);
    },
    async insertAlert(orgId, threshold) {
      try {
        await c.storageAlert.create({ data: { organizationId: orgId, threshold } });
        return true;
      } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return false;
        throw e;
      }
    },
    async deleteAlerts(orgId, thresholds) {
      await c.storageAlert.deleteMany({ where: { organizationId: orgId, threshold: { in: thresholds } } });
    },
  };
}

/** Almacén de cuota sobre Prisma: serializa por organización bloqueando su fila (`SELECT … FOR UPDATE`) dentro de una transacción. */
export const prismaQuotaStore: QuotaStore = {
  async readUsage(orgId) {
    const r = await prisma.socialMedia.aggregate({ where: { organizationId: orgId, deletedAt: null }, _sum: { bytes: true } });
    return r._sum.bytes ?? 0;
  },
  async withOrgLock(orgId, fn) {
    return prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM Organization WHERE id = ${orgId} FOR UPDATE`;
        return fn(makeTx(tx));
      },
      { timeout: 15000, maxWait: 10000 },
    );
  },
  async notify({ organizationId, title, body, link }) {
    await prisma.notification.create({ data: { organizationId, type: "STORAGE_ALERT", title, body, link } });
  },
};

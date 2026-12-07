import { prisma } from "@/src/lib/db";
import { ENABLED_NETWORKS } from "./networks";
import type { NetworkAuditDb } from "./network-audit";

/** Lectura para la auditoría de redes no atendidas: cuentas ajenas (con tope) y qué cuentas ya tienen su entrada, por organización. */
export const prismaNetworkAuditDb: NetworkAuditDb = {
  async unsupportedAccounts(afterId, take) {
    const rows = await prisma.socialAccount.findMany({
      where: { network: { notIn: [...ENABLED_NETWORKS] }, ...(afterId ? { id: { gt: afterId } } : {}) },
      select: { id: true, organizationId: true, network: true, name: true },
      orderBy: { id: "asc" },
      take,
    });
    return rows.map((r) => ({ id: r.id, orgId: r.organizationId, network: r.network, name: r.name }));
  },
  async auditedAccountIds(orgId, ids) {
    if (ids.length === 0) return [];
    const rows = await prisma.socialAuditLog.findMany({ where: { organizationId: orgId, event: "NETWORK_UNAVAILABLE", targetId: { in: ids } }, select: { targetId: true }, take: ids.length });
    return rows.map((r) => r.targetId).filter((x): x is string => x !== null);
  },
};

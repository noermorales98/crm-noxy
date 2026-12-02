import { prisma } from "@/src/lib/db";
import type { ConnectDb } from "./connect";

export const prismaConnectDb: ConnectDb = {
  async findClient(orgId, clientId) {
    return prisma.contentClient.findFirst({ where: { id: clientId, organizationId: orgId }, select: { id: true } });
  },
  async upsertAccount(a) {
    // Reconectar renueva credenciales y estado; no mueve la cuenta de cliente.
    await prisma.socialAccount.upsert({
      where: { organizationId_network_externalId: { organizationId: a.orgId, network: a.network, externalId: a.externalId } },
      create: { organizationId: a.orgId, contentClientId: a.clientId, network: a.network, externalId: a.externalId, name: a.name, metaUserId: a.metaUserId, accessTokenEnc: a.accessTokenEnc, scopes: a.scopes, status: "CONNECTED" },
      update: { name: a.name, metaUserId: a.metaUserId, accessTokenEnc: a.accessTokenEnc, scopes: a.scopes, status: "CONNECTED" },
    });
  },
  async listAccounts(orgId, clientId) {
    const rows = await prisma.socialAccount.findMany({
      where: { organizationId: orgId, contentClientId: clientId },
      select: { id: true, network: true, name: true, status: true, contentClientId: true },
      orderBy: { createdAt: "asc" },
      take: 100,
    });
    return rows;
  },
};

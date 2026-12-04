import { prisma } from "@/src/lib/db";
import type { ConnectDb } from "./connect";

export const prismaConnectDb: ConnectDb = {
  async findClient(orgId, clientId) {
    return prisma.contentClient.findFirst({ where: { id: clientId, organizationId: orgId }, select: { id: true } });
  },
  async upsertAccount(a): Promise<"created" | "updated" | "other_client"> {
    // Reconectar renueva credenciales y estado; no mueve la cuenta de cliente.
    const key = { organizationId_network_externalId: { organizationId: a.orgId, network: a.network, externalId: a.externalId } };
    const before = await prisma.socialAccount.findUnique({ where: key, select: { contentClientId: true } });
    await prisma.socialAccount.upsert({
      where: key,
      create: { organizationId: a.orgId, contentClientId: a.clientId, network: a.network, externalId: a.externalId, name: a.name, metaUserId: a.metaUserId, accessTokenEnc: a.accessTokenEnc, scopes: a.scopes, status: "CONNECTED" },
      // Al reconectar se reinician la revisión y los avisos: el acceso es nuevo.
      update: { name: a.name, metaUserId: a.metaUserId, accessTokenEnc: a.accessTokenEnc, scopes: a.scopes, status: "CONNECTED", tokenCheckedAt: null, tokenExpiresAt: null, reconnectNotifiedAt: null },
    });
    return !before ? "created" : before.contentClientId === a.clientId ? "updated" : "other_client";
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
  async findExisting(orgId, keys) {
    if (keys.length === 0) return [];
    const rows = await prisma.socialAccount.findMany({
      where: { organizationId: orgId, OR: keys.map((k) => ({ network: k.network, externalId: k.externalId })) },
      select: { network: true, externalId: true, contentClientId: true, contentClient: { select: { name: true } } },
      take: 200,
    });
    return rows.map((r) => ({ network: r.network, externalId: r.externalId, clientId: r.contentClientId, clientName: r.contentClient.name }));
  },
};

import { prisma } from "@/src/lib/db";
import type { MetaCallbacksDb } from "./meta-callbacks";

async function accountsOf(metaUserId: string): Promise<{ id: string; orgId: string }[]> {
  const out: { id: string; orgId: string }[] = [];
  let cursor: string | undefined;
  for (;;) {
    const batch = await prisma.socialAccount.findMany({ where: { metaUserId }, select: { id: true, organizationId: true }, orderBy: { id: "asc" }, take: 500, ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}) });
    out.push(...batch.map((b) => ({ id: b.id, orgId: b.organizationId })));
    if (batch.length < 500) break;
    cursor = batch[batch.length - 1].id;
  }
  return out;
}

export const prismaMetaCallbacksDb: MetaCallbacksDb = {
  accountsOfMetaUser: accountsOf,
  async createRequest(r) {
    await prisma.dataDeletionRequest.create({ data: { code: r.code, metaUserId: r.metaUserId, createdAt: r.at } });
  },
  async completeRequest(code, at) {
    await prisma.dataDeletionRequest.updateMany({ where: { code }, data: { status: "COMPLETED", completedAt: at } });
  },
  async findRequest(code) {
    return prisma.dataDeletionRequest.findUnique({ where: { code }, select: { status: true, createdAt: true, completedAt: true } });
  },
  async disconnectAccounts(metaUserId) {
    const hit = await accountsOf(metaUserId);
    if (hit.length) await prisma.socialAccount.updateMany({ where: { metaUserId }, data: { status: "DISCONNECTED", accessTokenEnc: null } });
    return hit;
  },
};

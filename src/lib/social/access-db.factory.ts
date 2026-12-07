import type { PrismaClient } from "@prisma/client";
// @ts-expect-error Node runner requires an explicit extension.
import { ENABLED_NETWORKS } from "./networks.ts";
import type { AccessDb } from "./access-check";

/** Fábrica con el cliente inyectado (sin alias `@/`) para poder probar la consulta real. Datos de la revisión diaria del acceso. Todo se acota por organización y por estado: solo se toca lo que sigue conectado. */
export const createPrismaAccessDb = (prisma: PrismaClient): AccessDb => ({
  async accountsToCheck(cutoff, limit) {
    const rows = await prisma.socialAccount.findMany({
      where: { status: "CONNECTED", network: { in: [...ENABLED_NETWORKS] }, OR: [{ tokenCheckedAt: null }, { tokenCheckedAt: { lt: cutoff } }] },
      select: { id: true, organizationId: true, name: true, network: true, accessTokenEnc: true },
      orderBy: { tokenCheckedAt: "asc" },
      take: limit,
    });
    return rows.map((r) => ({ id: r.id, orgId: r.organizationId, name: r.name, network: r.network, tokenEnc: r.accessTokenEnc }));
  },
  async markChecked(orgId, accountId, i) {
    await prisma.socialAccount.updateMany({ where: { id: accountId, organizationId: orgId, status: "CONNECTED" }, data: { tokenCheckedAt: i.checkedAt, tokenExpiresAt: i.expiresAt } });
  },
  async flagReconnect(orgId, accountId, at) {
    // Atómico: solo la pasada que de verdad cambia el estado devuelve `true`, y solo ella avisa.
    const r = await prisma.socialAccount.updateMany({ where: { id: accountId, organizationId: orgId, status: "CONNECTED" }, data: { status: "RECONNECT_NEEDED", reconnectNotifiedAt: at, tokenCheckedAt: at } });
    return r.count === 1;
  },
  async markWarned(orgId, accountId, at) {
    const r = await prisma.socialAccount.updateMany({ where: { id: accountId, organizationId: orgId, status: "CONNECTED", reconnectNotifiedAt: null }, data: { reconnectNotifiedAt: at } });
    return r.count === 1;
  },
  async notify(orgId, n) {
    // Un aviso por cuenta y por título mientras no se haya leído (el previo y el de acceso perdido no se tapan entre sí).
    const exists = await prisma.notification.findFirst({ where: { organizationId: orgId, type: "SOCIAL_ACCOUNT_RECONNECT", isRead: false, entityId: n.accountId, title: n.title }, select: { id: true } });
    if (exists) return;
    await prisma.notification.create({ data: { organizationId: orgId, type: "SOCIAL_ACCOUNT_RECONNECT", title: n.title, body: n.body.slice(0, 500), link: "/contenido/social", entityId: n.accountId } });
  },
});

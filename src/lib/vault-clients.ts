import { prisma } from "@/src/lib/db";
import type { VaultClient } from "@/src/lib/vault-ui";

/** Clientes de la Bóveda, por nombre. No lee ninguna credencial: solo cuántas hay y cuándo cambió la última. */
export async function listVaultClients(organizationId: string, withPayments: boolean): Promise<VaultClient[]> {
  const clients = await prisma.client.findMany({
    where: { organizationId },
    select: {
      id: true,
      name: true,
      companyId: true,
      contactId: true,
      listedInClients: true,
      company: { select: { name: true } },
      vaultEntries: { select: { updatedAt: true }, orderBy: { updatedAt: "desc" }, take: 1 },
      _count: { select: { vaultEntries: true, payments: true } },
    },
  });
  // El orden de la base depende de su configuración; así «Ángel» va siempre con la A.
  clients.sort((a, b) => a.name.localeCompare(b.name, "es", { sensitivity: "base" }));
  return clients.map((client) => ({
    id: client.id,
    name: client.name,
    company: client.company?.name ?? null,
    companyId: client.companyId,
    contactId: client.contactId,
    listed: client.listedInClients,
    entries: client._count.vaultEntries,
    payments: withPayments ? client._count.payments : null,
    updatedAt: client.vaultEntries[0]?.updatedAt.toISOString() ?? null,
  }));
}

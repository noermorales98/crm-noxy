import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { isDbUnavailableError } from "@/src/lib/db";
import { hasPermission } from "@/src/lib/permissions";
import { listVaultClients } from "@/src/lib/vault-clients";
import type { VaultClient } from "@/src/lib/vault-ui";
import DbUnavailableNotice from "@/src/components/DbUnavailableNotice";
import VaultHome from "@/src/components/vault/VaultHome";

export default async function BovedaPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const orgId = session.currentOrganizationId;
  if (!orgId) redirect("/");
  const canManage = hasPermission(session.role, session.permissions, "crm");

  let clients: VaultClient[];
  try {
    clients = await listVaultClients(orgId, canManage);
  } catch (error) {
    if (!isDbUnavailableError(error)) throw error;
    return (
      <div className="crm-mobile-bottom-clearance flex flex-1 flex-col">
        <DbUnavailableNotice />
        <div className="flex flex-1 items-center justify-center p-8">
          <p className="max-w-sm text-center text-sm text-text-secondary">No se pudo cargar la bóveda ahora. Reintenta en unos minutos.</p>
        </div>
      </div>
    );
  }

  const rows = clients.map((client) => ({
    ...client,
    updatedLabel: client.updatedAt ? new Date(client.updatedAt).toLocaleDateString("es-MX", { day: "2-digit", month: "short", year: "numeric" }) : null,
  }));
  return <VaultHome clients={rows} canManage={canManage} />;
}

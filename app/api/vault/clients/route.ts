import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { hasPermission } from "@/src/lib/permissions";
import { listVaultClients } from "@/src/lib/vault-clients";

/**
 * Clientes para la Bóveda. Va aparte de `/api/clients` porque aquel exige el permiso de CRM: quien solo tiene Bóveda
 * no podía abrir ningún cliente. El middleware exige el permiso «vault» para esta ruta.
 */
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    if (!hasPermission(session.role, session.permissions, "vault")) return NextResponse.json({ error: "Sin permiso" }, { status: 403 });
    const organizationId = session.currentOrganizationId;
    if (!organizationId) return NextResponse.json({ error: "Sin organización" }, { status: 400 });
    return NextResponse.json(await listVaultClients(organizationId, hasPermission(session.role, session.permissions, "crm")));
  } catch (error) {
    console.error("GET /api/vault/clients error:", error);
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}

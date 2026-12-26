import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { hasPermission } from "@/src/lib/permissions";

/** Organización de quien llama, con permiso de Docs. El guardián de rutas ya lo mira; esto cubre las que no cuelgan de `/api/kb`. */
export async function kbScope(): Promise<{ organizationId: string } | { error: NextResponse }> {
  const session = await auth();
  if (!session?.user || !session.currentOrganizationId) return { error: NextResponse.json({ error: "Tu sesión terminó. Vuelve a entrar." }, { status: 401 }) };
  if (!hasPermission(session.role, session.permissions, "kb")) return { error: NextResponse.json({ error: "No tienes acceso a Docs." }, { status: 403 }) };
  return { organizationId: session.currentOrganizationId };
}

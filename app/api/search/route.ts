import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { jsonFromUnknownError } from "@/src/lib/api-db";
import { prisma } from "@/src/lib/db";
import { wantsArchived } from "@/src/lib/deal-filters";
import { searchCrm } from "@/src/lib/search-service";

/** Búsqueda global. Cada tipo exige el mismo permiso que su pantalla: ver `HIT_PERMISSION`. */
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const organizationId = session.currentOrganizationId;
  if (!organizationId) return NextResponse.json({ error: "Sin organización" }, { status: 400 });

  const { searchParams } = new URL(req.url);
  try {
    const result = await searchCrm(
      prisma,
      { organizationId, userId: session.user.id, role: session.role, permissions: session.permissions, includeArchived: wantsArchived(searchParams.get("includeArchived")) },
      searchParams.get("q") ?? "",
    );
    return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return jsonFromUnknownError(error, "No se pudo buscar.");
  }
}

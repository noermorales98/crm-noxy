import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/src/lib/db";
import { orgTimeZone } from "@/src/lib/assistant-context";
import { loadDataset } from "@/src/lib/assistant-dataset-loader";
import { isDatasetId } from "@/src/lib/assistant-datasets";
import { hasPermission } from "@/src/lib/permissions";

/** Los números de un gráfico del chat: siempre de la organización y los permisos de la sesión, nunca del mensaje. */
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const orgId = session.currentOrganizationId;
  if (!orgId) return NextResponse.json({ error: "No organization context" }, { status: 400 });
  const viewer = { role: session.role, permissions: session.permissions };
  if (!hasPermission(viewer.role, viewer.permissions, "assistant")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const id = new URL(req.url).searchParams.get("dataset");
  if (!isDatasetId(id)) return NextResponse.json({ error: "Serie desconocida" }, { status: 400 });
  try {
    const data = await loadDataset(prisma, { orgId, userId: session.user.id, timeZone: await orgTimeZone(orgId), now: new Date() }, viewer, id);
    if (!data) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("GET /api/assistant/charts:", error instanceof Error ? error.name : "error");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/src/lib/db";
import { hasPermission } from "@/src/lib/permissions";

/** Chats propios cuyo texto contiene lo buscado. El título y el agente se filtran en el navegador; esto mira los mensajes. */
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const orgId = session.currentOrganizationId;
  if (!orgId) return NextResponse.json({ error: "No organization context" }, { status: 400 });
  if (!hasPermission(session.role, session.permissions, "assistant")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 80);
  if (q.length < 3) return NextResponse.json([]);
  const rows = await prisma.aiConversation.findMany({
    where: { userId: session.user.id, organizationId: orgId, messages: { some: { content: { contains: q } } } },
    orderBy: { updatedAt: "desc" },
    take: 30,
    select: { id: true },
  });
  return NextResponse.json(rows.map((r) => r.id), { headers: { "Cache-Control": "no-store" } });
}

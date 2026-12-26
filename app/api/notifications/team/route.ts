import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { jsonFromUnknownError } from "@/src/lib/api-db";
import { prisma } from "@/src/lib/db";
import { parseTeamNotice, sendTeamNotice, teamNoticeAudience } from "@/src/lib/team-notice";

async function current() {
  const session = await auth();
  if (!session?.user?.id) return { error: NextResponse.json({ error: "No autorizado" }, { status: 401 }) };
  if (!session.currentOrganizationId) return { error: NextResponse.json({ error: "Sin organización" }, { status: 400 }) };
  return { userId: session.user.id, organizationId: session.currentOrganizationId };
}

/** A quién le llegaría un aviso: se enseña antes de confirmar. */
export async function GET() {
  try {
    const who = await current();
    if (who.error) return who.error;
    const audience = await teamNoticeAudience(prisma, who.organizationId, who.userId);
    if (!audience) return NextResponse.json({ error: "Ya no formas parte de este equipo." }, { status: 403 });
    return NextResponse.json(audience, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return jsonFromUnknownError(error, "No se pudo cargar el equipo.");
  }
}

/** Envía el aviso ya revisado a la campana del equipo. */
export async function POST(req: Request) {
  try {
    const who = await current();
    if (who.error) return who.error;
    const parsed = parseTeamNotice(await req.json().catch(() => null));
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const result = await sendTeamNotice(prisma, who, parsed.data);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json({ sent: result.sent }, { status: 201 });
  } catch (error) {
    return jsonFromUnknownError(error, "No se pudo enviar el aviso.");
  }
}

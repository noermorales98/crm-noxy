import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { saveBlocked } from "@/src/lib/special-dates";

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user || !session.currentOrganizationId) return NextResponse.json({ error: "Tu sesión terminó. Vuelve a entrar." }, { status: 401 });
  try {
    return await saveBlocked(session.currentOrganizationId, (await req.json().catch(() => null)) ?? {});
  } catch (error) {
    console.error("POST /api/availability/blocked error:", error);
    return NextResponse.json({ error: "No se pudo guardar. Vuelve a intentarlo." }, { status: 500 });
  }
}

import { NextResponse } from "next/server";
import { checkCronAuth } from "@/src/lib/social/cron-auth";
import { scheduler } from "@/src/lib/social/server";

export const maxDuration = 60;

// GET /api/cron/social-publish — Publica las publicaciones del Social Hub cuya hora programada ya llegó.
// Frecuencia: cada 5 minutos en cron-job.org, con `Authorization: Bearer <CRON_SECRET>`.
// Sin CRON_SECRET configurado NO funciona (a diferencia de otros crons): nunca queda abierto.
export async function GET(req: Request) {
  const auth = checkCronAuth(req.headers.get("authorization"), process.env.CRON_SECRET);
  if (auth === "misconfigured") return NextResponse.json({ error: "Cron no configurado" }, { status: 503 });
  if (auth === "unauthorized") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return NextResponse.json(await scheduler().runDue());
  } catch {
    return NextResponse.json({ error: "No se pudo procesar" }, { status: 500 });
  }
}

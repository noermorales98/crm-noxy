import { NextResponse } from "next/server";
import { handleCron } from "@/src/lib/social/cron-handler";
import { scheduler } from "@/src/lib/social/server";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

// GET /api/cron/social-publish — Publica las publicaciones del Social Hub cuya hora programada ya llegó.
// Frecuencia: cada 5 minutos en cron-job.org, con `Authorization: Bearer <CRON_SECRET>`.
// Sin CRON_SECRET configurado NO funciona (a diferencia de otros crons): nunca queda abierto.
export async function GET(req: Request) {
  const r = await handleCron({ authorization: req.headers.get("authorization"), secret: process.env.CRON_SECRET, run: async () => ({ ...(await scheduler().runDue()) }) });
  return NextResponse.json(r.body, { status: r.status, headers: { "Cache-Control": "no-store" } });
}

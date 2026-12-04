import { NextResponse } from "next/server";
import { handleCron } from "@/src/lib/social/cron-handler";
import { dailyJobs, scheduler } from "@/src/lib/social/server";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

// GET /api/cron/social-publish — Publica lo programado que ya toca, consulta los videos en proceso y reintenta lo que
// falló por causas pasajeras; una vez al día revisa el acceso de las cuentas y reconcilia el almacenamiento.
// Frecuencia: cada 5 minutos en cron-job.org, con `Authorization: Bearer <CRON_SECRET>`.
// Sin CRON_SECRET configurado NO funciona (a diferencia de otros crons): nunca queda abierto.
export async function GET(req: Request) {
  const r = await handleCron({ authorization: req.headers.get("authorization"), secret: process.env.CRON_SECRET, run: async () => {
      const r = await scheduler().runDue();
      // Las tareas diarias (acceso y reconciliación) solo si el reloj terminó lo urgente a tiempo.
      return { ...r, daily: r.remaining ? "deferred" : await dailyJobs().runIfDue() };
    },
  });
  return NextResponse.json(r.body, { status: r.status, headers: { "Cache-Control": "no-store" } });
}

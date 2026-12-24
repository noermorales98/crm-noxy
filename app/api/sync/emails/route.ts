import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { syncEmails } from "@/src/lib/email-sync";
import { requestMinInterval } from "@/src/lib/email-sync-rules";

/**
 * Sincronización pedida desde el CRM, solo para la organización de la sesión.
 * Automática: mínimo 15 min por cuenta. Con `force` o `reset` (botón): mínimo 2 min.
 */
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Tu sesión terminó. Vuelve a entrar." }, { status: 401 });
  }
  const organizationId = session.currentOrganizationId;
  if (!organizationId) {
    return NextResponse.json({ error: "Falta la organización." }, { status: 400 });
  }

  const body = (await req.json().catch(() => null)) as { force?: unknown; reset?: unknown; companyId?: unknown } | null;
  const force = body?.force === true;
  const reset = body?.reset === true;

  try {
    const result = await syncEmails({
      organizationId,
      companyId: typeof body?.companyId === "string" ? body.companyId : null,
      reset,
      minIntervalMs: requestMinInterval({ force, reset }),
    });

    if (result.skippedReason) {
      return NextResponse.json({ skipped: true, reason: result.skippedReason, lastSyncedAt: result.lastSyncedAt });
    }
    return NextResponse.json({
      skipped: false,
      newEmailsFetched: result.newEmailsFetched,
      errorDetails: result.errors.length ? result.errors : undefined,
      lastSyncedAt: result.lastSyncedAt,
    });
  } catch (error) {
    console.error("POST /api/sync/emails error:", error);
    return NextResponse.json({ error: "Algo falló en el servidor. Vuelve a intentarlo." }, { status: 500 });
  }
}

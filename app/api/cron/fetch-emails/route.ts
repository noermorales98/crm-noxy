import { NextResponse } from "next/server";
import { syncEmails } from "@/src/lib/email-sync";

/**
 * Sincronización de correo para cron-job.org. Todas las cuentas, sin mínimo entre corridas
 * (el bloqueo por cuenta sí se respeta). El CRM usa `POST /api/sync/emails`.
 */
export async function GET(req: Request) {
  const authHeader = req.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;
  const hasCronSecret = !!cronSecret && authHeader === `Bearer ${cronSecret}`;

  if (process.env.NODE_ENV === "production" && !hasCronSecret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);

  try {
    const result = await syncEmails({
      // ?reset=true resets lastUid to 0 so ALL historical emails are re-checked
      reset: searchParams.get("reset") === "true",
      // ?companyId=xxx to sync only one company
      companyId: searchParams.get("companyId"),
    });

    if (result.accounts === 0) {
      return NextResponse.json({ message: "No hay empresas con IMAP configurado" }, { status: 200 });
    }

    return NextResponse.json(
      {
        message: "Sincronización IMAP completada",
        companiesProcessed: result.companiesProcessed,
        newEmailsFetched: result.newEmailsFetched,
        errors: result.errors.length,
        errorDetails: result.errors.length ? result.errors : undefined,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Cron / fetch-emails error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

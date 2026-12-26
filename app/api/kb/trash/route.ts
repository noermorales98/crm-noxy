import { NextResponse } from "next/server";
import { jsonFromUnknownError } from "@/src/lib/api-db";
import { prisma } from "@/src/lib/db";
import { trashExposure } from "@/src/lib/kb-exposure";
import { kbScope } from "@/src/lib/kb-session";
import { listKbTrash } from "@/src/lib/kb-trash";

/** Lo borrado en los últimos 30 días. `exposure`: quién de fuera lo vería si se recupera; `null` si nadie. */
export async function GET() {
  const scope = await kbScope();
  if ("error" in scope) return scope.error;
  const { organizationId } = scope;
  try {
    const { rows, more } = await listKbTrash(prisma, organizationId);
    const exposure = await trashExposure(prisma, organizationId, rows.map((row) => row.id));
    return NextResponse.json({ more, rows: rows.map((row) => ({ ...row, exposure: exposure.get(row.id) ?? null })) });
  } catch (error) {
    return jsonFromUnknownError(error, "No se pudo leer la papelera");
  }
}

import { NextResponse } from "next/server";
import { jsonFromUnknownError } from "@/src/lib/api-db";
import { prisma } from "@/src/lib/db";
import { kbScope } from "@/src/lib/kb-session";
import { purgeKbPage, restoreKbPage } from "@/src/lib/kb-trash";

type Params = { params: Promise<{ id: string }> };
const gone = () => NextResponse.json({ error: "Ya no está en la papelera." }, { status: 404 });

/** Recupera lo que se borró junto. Los enlaces compartidos siguen apagados. */
export async function POST(_req: Request, { params }: Params) {
  const scope = await kbScope();
  if ("error" in scope) return scope.error;
  try {
    const restored = await restoreKbPage(prisma, scope.organizationId, (await params).id);
    return restored ? NextResponse.json(restored) : gone();
  } catch (error) {
    return jsonFromUnknownError(error, "No se recuperó");
  }
}

/** Lo elimina del todo. No se puede recuperar. */
export async function DELETE(_req: Request, { params }: Params) {
  const scope = await kbScope();
  if ("error" in scope) return scope.error;
  try {
    const count = await purgeKbPage(prisma, scope.organizationId, (await params).id);
    return count > 0 ? NextResponse.json({ count }) : gone();
  } catch (error) {
    return jsonFromUnknownError(error, "No se eliminó");
  }
}

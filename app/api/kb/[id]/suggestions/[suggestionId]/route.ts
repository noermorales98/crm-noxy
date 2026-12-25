import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/src/lib/db";
import { applySuggestionToContent, shiftAnchor } from "@/src/lib/kb-suggestions";

type Params = { params: Promise<{ id: string; suggestionId: string }> };

/** Otra persona guardó la página o resolvió la sugerencia entre la lectura y la escritura. */
class ChangedMeanwhile extends Error {}

export async function PATCH(req: Request, { params }: Params) {
  const session = await auth();
  const orgId = (session as { currentOrganizationId?: string })?.currentOrganizationId;
  const userId = session?.user?.id;
  if (!session?.user || !orgId || !userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id, suggestionId } = await params;
  const body = await req.json().catch(() => ({}));
  const action = body.action as "accept" | "reject";

  if (action !== "accept" && action !== "reject") {
    return NextResponse.json({ error: "Acción inválida" }, { status: 400 });
  }

  // La página se lee antes que la sugerencia: si algo cambia entre medias, la condición de abajo lo detecta.
  const page = await prisma.kbPage.findFirst({
    where: { id, organizationId: orgId },
    select: { content: true, updatedAt: true },
  });
  const suggestion = await prisma.kbSuggestion.findFirst({
    where: { id: suggestionId, pageId: id, organizationId: orgId },
  });
  if (!page || !suggestion) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (suggestion.status !== "PENDING") {
    return NextResponse.json({ error: "La sugerencia ya fue resuelta" }, { status: 400 });
  }

  const resolved = { status: action === "accept" ? ("ACCEPTED" as const) : ("REJECTED" as const), resolvedBy: userId, resolvedAt: new Date() };
  const result = action === "accept" ? applySuggestionToContent(page.content ?? "", suggestion) : { ok: true as const, content: "", edits: [] };
  if (!result.ok) {
    return NextResponse.json({ error: result.reason }, { status: 409 });
  }
  const { edits } = result;

  try {
    await prisma.$transaction(async (tx) => {
      if (edits.length > 0) {
        const saved = await tx.kbPage.updateMany({
          where: { id, organizationId: orgId, updatedAt: page.updatedAt },
          data: { content: result.content },
        });
        if (saved.count === 0) throw new ChangedMeanwhile("La página cambió mientras tanto. Vuelve a intentarlo");
      }
      // Dos personas a la vez no la resuelven dos veces ni una pisa lo que decidió la otra.
      const taken = await tx.kbSuggestion.updateMany({ where: { id: suggestionId, status: "PENDING" }, data: resolved });
      if (taken.count === 0) throw new ChangedMeanwhile("Otra persona acaba de resolver esta sugerencia");
      if (edits.length === 0) return;
      // El texto se ha movido: las que siguen pendientes se mueven con él; las que decían lo mismo quedan sin sitio.
      const pending = await tx.kbSuggestion.findMany({
        where: { pageId: id, status: "PENDING", startOffset: { gte: 0 } },
        select: { id: true, startOffset: true, endOffset: true },
      });
      for (const item of pending) {
        const moved = shiftAnchor(item, edits);
        if (moved.startOffset !== item.startOffset || moved.endOffset !== item.endOffset) await tx.kbSuggestion.update({ where: { id: item.id }, data: moved });
      }
    });
  } catch (err) {
    if (err instanceof ChangedMeanwhile) return NextResponse.json({ error: err.message }, { status: 409 });
    throw err;
  }

  const updated = await prisma.kbSuggestion.findUnique({ where: { id: suggestionId } });
  return NextResponse.json({ suggestion: updated, ...(edits.length > 0 && { content: result.content }) });
}

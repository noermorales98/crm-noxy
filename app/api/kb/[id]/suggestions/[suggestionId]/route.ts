import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/src/lib/db";
import { applySuggestionToContent } from "@/src/lib/kb-suggestions";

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

  const suggestion = await prisma.kbSuggestion.findFirst({
    where: { id: suggestionId, pageId: id, organizationId: orgId },
  });
  if (!suggestion) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (suggestion.status !== "PENDING") {
    return NextResponse.json({ error: "La sugerencia ya fue resuelta" }, { status: 400 });
  }

  if (action === "reject") {
    const updated = await prisma.kbSuggestion.update({
      where: { id: suggestionId },
      data: { status: "REJECTED", resolvedBy: userId, resolvedAt: new Date() },
    });
    return NextResponse.json(updated);
  }

  const resolved = { status: "ACCEPTED" as const, resolvedBy: userId, resolvedAt: new Date() };

  // Una nota no toca el texto: solo se da por resuelta.
  if (suggestion.type === "COMMENT") {
    const updated = await prisma.kbSuggestion.update({ where: { id: suggestionId }, data: resolved });
    return NextResponse.json({ suggestion: updated });
  }

  const page = await prisma.kbPage.findFirst({
    where: { id, organizationId: orgId },
    select: { content: true, updatedAt: true },
  });
  if (!page) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const result = applySuggestionToContent(page.content ?? "", suggestion);
  if (!result.ok) {
    return NextResponse.json({ error: result.reason }, { status: 409 });
  }

  const applied = await prisma.$transaction(async (tx) => {
    // Primero la sugerencia: dos personas a la vez no la aplican dos veces.
    const taken = await tx.kbSuggestion.updateMany({ where: { id: suggestionId, status: "PENDING" }, data: resolved });
    if (taken.count === 0) throw new ChangedMeanwhile();
    if (!result.edit) return;
    const saved = await tx.kbPage.updateMany({
      where: { id, organizationId: orgId, updatedAt: page.updatedAt },
      data: { content: result.content },
    });
    if (saved.count === 0) throw new ChangedMeanwhile();
    // El texto que va detrás se ha movido: las sugerencias que siguen pendientes se mueven con él.
    const { end, delta } = result.edit;
    if (delta !== 0) {
      await tx.kbSuggestion.updateMany({
        where: { pageId: id, status: "PENDING", startOffset: { gte: end } },
        data: { startOffset: { increment: delta }, endOffset: { increment: delta } },
      });
    }
  }).then(() => true, (err: unknown) => {
    if (err instanceof ChangedMeanwhile) return false;
    throw err;
  });
  if (!applied) {
    return NextResponse.json({ error: "La página cambió mientras tanto. Vuelve a intentarlo" }, { status: 409 });
  }

  const updated = await prisma.kbSuggestion.findUnique({ where: { id: suggestionId } });
  return NextResponse.json({ suggestion: updated, content: result.content });
}

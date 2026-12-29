import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { jsonFromUnknownError } from "@/src/lib/api-db";
import { prisma } from "@/src/lib/db";
import { lockKbPageContent } from "@/src/lib/kb-content-save";
import { KB_LIVE } from "@/src/lib/kb-live";
import { kbScope } from "@/src/lib/kb-session";
import { anchorSuggestion, isTooLong } from "@/src/lib/kb-suggestions";
import { kbTextVersion } from "@/src/lib/kb-version";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  const session = await auth();
  const orgId = (session as { currentOrganizationId?: string })?.currentOrganizationId;
  if (!session?.user || !orgId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const page = await prisma.kbPage.findFirst({
    where: { ...KB_LIVE, id, organizationId: orgId },
    select: { id: true },
  });
  if (!page) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const suggestions = await prisma.kbSuggestion.findMany({
    where: { pageId: id, organizationId: orgId },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json(suggestions);
}

const fits = (value: string | null) => !isTooLong(value);
const noteSchema = z.object({
  /** La frase a la que se refiere; `null` = todo el documento. */
  text: z.string().trim().min(1).refine(fits).nullable(),
  startOffset: z.number().int().min(0).nullable(),
  /** Huella del texto que tenía delante quien la escribe. */
  version: z.string().max(100),
  comment: z.string().trim().min(1).refine(fits),
});

/** Sitio de la nota. Con el texto que tenía delante quien la escribe, basta su párrafo: así vale también para un libro entero. */
function anchorNote(content: string, selectedText: string, startOffset: number | null) {
  const input = { type: "COMMENT" as const, selectedText, suggestedText: null };
  if (startOffset !== null && startOffset < content.length) {
    const from = content.lastIndexOf("\n\n", startOffset - 1) + 1;
    const end = content.indexOf("\n\n", startOffset + 1);
    const near = anchorSuggestion(content.slice(from, end === -1 ? undefined : end), { ...input, startOffset: startOffset - from });
    if (near.ok && near.startOffset !== null && near.endOffset !== null) return { ok: true as const, startOffset: near.startOffset + from, endOffset: near.endOffset + from };
  }
  return anchorSuggestion(content, { ...input, startOffset });
}

/** Una nota del equipo, escrita desde el lector. Queda pendiente junto a las sugerencias que llegan por enlace. */
export async function POST(req: Request, { params }: Params) {
  const scope = await kbScope();
  if ("error" in scope) return scope.error;
  const { organizationId } = scope;
  const { id } = await params;

  const parsed = noteSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "La nota está vacía o es demasiado larga" }, { status: 400 });
  const { text, startOffset, version, comment } = parsed.data;

  try {
    const authorName = (await auth())?.user?.name?.trim().slice(0, 100) || "Equipo";
    const page = await prisma.kbPage.findFirst({ where: { ...KB_LIVE, id, organizationId, isFolder: false }, select: { id: true } });
    const note = page && (await prisma.$transaction(
      async (tx) => {
        // Con la página apartada, nadie mueve la frase entre buscarla y guardar la nota.
        const current = await lockKbPageContent(tx, id);
        if (!current) return null;
        const same = version === kbTextVersion({ title: "", content: current.content });
        const anchor = text ? anchorNote(current.content, text, same ? startOffset : null) : null;
        return tx.kbSuggestion.create({
          data: { organizationId, pageId: id, authorName, type: "COMMENT", selectedText: text, comment, startOffset: anchor?.ok ? anchor.startOffset : null, endOffset: anchor?.ok ? anchor.endOffset : null },
        });
      },
      { timeout: 15_000, maxWait: 10_000 },
    ));
    if (!note) return NextResponse.json({ error: "Este documento ya no existe." }, { status: 404 });
    return NextResponse.json({ id: note.id }, { status: 201 });
  } catch (error) {
    return jsonFromUnknownError(error, "No se guardó la nota");
  }
}

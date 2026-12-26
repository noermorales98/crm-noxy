import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonFromUnknownError } from "@/src/lib/api-db";
import { prisma } from "@/src/lib/db";
import { suggestFolder, type SuggestInput } from "@/src/lib/kb-folder-suggest";
import { KB_LIVE } from "@/src/lib/kb-live";
import { kbScope } from "@/src/lib/kb-session";
import { loadSuggestLibrary } from "@/src/lib/kb-suggest-library";
import { UPLOAD_MAX_FILES } from "@/src/lib/kb-upload";

const bodySchema = z.union([
  z.object({ pageId: z.string().min(1).max(191) }),
  z.object({ items: z.array(z.object({ title: z.string().max(400), content: z.string().max(8000) })).min(1).max(UPLOAD_MAX_FILES) }),
]);

/** Carpeta que le va a cada documento, con su motivo; `null` si no hay ninguna clara. No mueve nada. */
export async function POST(req: Request) {
  const scope = await kbScope();
  if ("error" in scope) return scope.error;
  const { organizationId } = scope;
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  try {
    let items: SuggestInput[];
    let self: string | null = null;
    if ("pageId" in parsed.data) {
      self = parsed.data.pageId;
      const page = await prisma.kbPage.findFirst({ where: { ...KB_LIVE, id: self, organizationId, isFolder: false }, select: { title: true, content: true } });
      if (!page) return NextResponse.json({ error: "Este documento ya no existe." }, { status: 404 });
      items = [{ title: page.title, content: page.content ?? "" }];
    } else {
      items = parsed.data.items;
    }
    const library = await loadSuggestLibrary(prisma, organizationId);
    // Un documento no cuenta como parecido a sí mismo.
    const others = { ...library, docs: library.docs.filter((doc) => doc.id !== self) };
    const titles = new Map(library.folders.map((folder) => [folder.id, folder.title]));
    return NextResponse.json(
      items.map((item) => {
        const found = suggestFolder(item, others);
        return found && { ...found, title: titles.get(found.folderId) ?? "" };
      }),
    );
  } catch (error) {
    return jsonFromUnknownError(error, "No se pudo sugerir una carpeta");
  }
}

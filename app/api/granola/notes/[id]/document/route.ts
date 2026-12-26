import { NextResponse, after } from "next/server";
import { jsonFromUnknownError } from "@/src/lib/api-db";
import { prisma } from "@/src/lib/db";
import { granolaScope } from "@/src/lib/granola-auth";
import { kbExposureReader, trashExposure } from "@/src/lib/kb-exposure";
import { previewNoteDoc, saveNoteDoc } from "@/src/lib/kb-meetings";
import { kbScope } from "@/src/lib/kb-session";
import { autoSync } from "@/src/lib/notion-sync";
import { resolveNotionSettings } from "@/src/lib/mcp/notion-credentials";

type Params = { params: Promise<{ id: string }> };

/** Hacen falta los dos permisos: el de Citas lo exige el guardián de `/api/granola`; el de Docs, `kbScope`. */
async function scopeOf() {
  const crm = await granolaScope();
  return "error" in crm ? crm : kbScope();
}

/** Qué pasaría al guardar la nota en Docs: dónde queda, quién la verá y si ya está guardada. */
export async function GET(_req: Request, { params }: Params) {
  const scope = await scopeOf();
  if ("error" in scope) return scope.error;
  const { organizationId } = scope;
  try {
    const preview = await previewNoteDoc(prisma, organizationId, (await params).id);
    if (!preview) return NextResponse.json({ error: "Esta nota ya no está en la cita." }, { status: 404 });
    const { doc, folder } = preview;
    const [exposure, notion] = await Promise.all([
      // En la papelera cuenta el sitio al que vuelve, no la carpeta Reuniones.
      doc.state === "trashed"
        ? trashExposure(prisma, organizationId, [doc.rootId]).then((found) => found.get(doc.rootId) ?? null)
        : kbExposureReader(prisma, organizationId).then((exposureOf) => exposureOf(folder?.id ?? null)),
      resolveNotionSettings(organizationId),
    ]);
    return NextResponse.json({ ...preview, exposure, sendsToNotion: Boolean(notion?.autoSyncDocs && notion.env.docsDatabaseId) });
  } catch (error) {
    return jsonFromUnknownError(error, "No se pudo comprobar la nota");
  }
}

const PROBLEM = {
  missing: { error: "Esta nota ya no está en la cita.", status: 404 },
  empty: { error: "La nota está vacía: no hay nada que guardar.", status: 400 },
  trashed: { error: "El documento de esta nota está en la papelera de Docs.", status: 409 },
} as const;

export async function POST(_req: Request, { params }: Params) {
  const scope = await scopeOf();
  if ("error" in scope) return scope.error;
  const { organizationId } = scope;
  try {
    const saved = await saveNoteDoc(prisma, organizationId, (await params).id);
    if (!saved.ok) return NextResponse.json({ error: PROBLEM[saved.reason].error }, { status: PROBLEM[saved.reason].status });
    if (saved.created) after(() => autoSync(organizationId, "doc", saved.pageId));
    return NextResponse.json({ pageId: saved.pageId, created: saved.created }, { status: saved.created ? 201 : 200 });
  } catch (error) {
    return jsonFromUnknownError(error, "No se guardó en Docs");
  }
}

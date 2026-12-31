import type { Prisma } from "@prisma/client";
import { prisma } from "@/src/lib/db";
import { saveKbPage } from "@/src/lib/kb-content-save";
import { KB_LIVE } from "@/src/lib/kb-live";
import { createKbPageRevisionIfChanged } from "@/src/lib/kb-revisions";
import { kbTextVersion } from "@/src/lib/kb-version";

export type KbEditResult = { ok: true; version: string } | { ok: false; reason: "missing" | "changed" };

/**
 * Edita una página desde fuera del editor (MCP) y guarda en el historial cómo estaba y cómo queda.
 * Con `version`, no escribe si el texto ya no es el que se leyó. Si no se puede guardar cómo estaba, tampoco escribe.
 */
export async function editKbPage(organizationId: string, id: string, data: Prisma.KbPageUncheckedUpdateManyInput, version?: string): Promise<KbEditResult> {
  const read = () =>
    prisma.kbPage.findFirst({
      where: { ...KB_LIVE, id, organizationId },
      select: { isFolder: true, title: true, emoji: true, iconColor: true, iconBg: true, content: true, markdownTheme: true, isPublished: true },
    });
  const before = await read();
  if (!before) return { ok: false, reason: "missing" };
  if (version !== undefined && kbTextVersion(before) !== version) return { ok: false, reason: "changed" };
  const editsText = !before.isFolder && (data.title !== undefined || data.content !== undefined);
  if (editsText) await createKbPageRevisionIfChanged(id, organizationId, undefined, before);

  // La condición sobre el texto cierra el hueco entre comprobar y escribir.
  const written = await saveKbPage({ id, organizationId, ...(version !== undefined && { title: before.title, content: before.content }) }, data);
  const after = await read();
  if (!after) return { ok: false, reason: "missing" };
  if (written === 0) return { ok: false, reason: version === undefined ? "missing" : "changed" };
  // Ya está escrito: un fallo aquí no debe decir que la edición no se hizo.
  if (editsText) await createKbPageRevisionIfChanged(id, organizationId, undefined, after).catch((error) => console.error("[kb edit] revision:", error));
  // La versión de lo que se escribió aquí, no de lo releído: si alguien guardó justo después, la próxima edición debe chocar.
  const title = typeof data.title === "string" ? data.title : before.title;
  const content = data.content === undefined ? before.content : typeof data.content === "string" ? data.content : null;
  return { ok: true, version: kbTextVersion({ title, content }) };
}

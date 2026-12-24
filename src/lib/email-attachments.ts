// Adjuntos que llegan de la pantalla en base64: los valida igual al enviar que al guardar un borrador.

export type AttachmentFile = { filename: string; contentType: string; content: Buffer };
export type AttachmentsResult = { ok: true; files: AttachmentFile[] } | { ok: false; error: string };

export const MAX_ATTACHMENTS = 10;
const MAX_SIZE = 10 * 1024 * 1024; // 10 MB por archivo
const MAX_TOTAL = 20 * 1024 * 1024; // 20 MB en total

export function parseAttachments(input: unknown): AttachmentsResult {
  if (input === undefined || input === null) return { ok: true, files: [] };
  if (!Array.isArray(input) || input.length > MAX_ATTACHMENTS) return { ok: false, error: `Puedes adjuntar hasta ${MAX_ATTACHMENTS} archivos.` };
  const files: AttachmentFile[] = [];
  let total = 0;
  for (const a of input as Array<{ filename?: unknown; contentType?: unknown; data?: unknown } | null>) {
    if (!a || typeof a.filename !== "string" || typeof a.data !== "string") return { ok: false, error: "No se pudo leer un adjunto. Quítalo y vuelve a añadirlo." };
    const content = Buffer.from(a.data, "base64");
    if (content.length === 0) return { ok: false, error: `El adjunto «${a.filename}» está vacío.` };
    if (content.length > MAX_SIZE) return { ok: false, error: `El adjunto «${a.filename}» supera 10 MB.` };
    total += content.length;
    if (total > MAX_TOTAL) return { ok: false, error: "Los adjuntos superan 20 MB en total." };
    files.push({ filename: a.filename, contentType: typeof a.contentType === "string" && a.contentType ? a.contentType : "application/octet-stream", content });
  }
  return { ok: true, files };
}

/** Forma que espera Prisma al crear los adjuntos de un correo. */
export const attachmentRows = (files: AttachmentFile[]) =>
  files.map((a) => ({ filename: a.filename, contentType: a.contentType, size: a.content.length, content: Uint8Array.from(a.content) }));

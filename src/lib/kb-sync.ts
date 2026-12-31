import { createHash } from "node:crypto";
import { compareUploadPaths, readMarkdownFile, uploadIgnored, uploadProblem } from "./kb-upload.ts";
import { kbTextVersion } from "./kb-version.ts";

/**
 * Cálculos para tener en Docs una copia al día de una carpeta local de Markdown (un libro, un archivo por capítulo).
 * Manda lo local. La huella SHA-256 del archivo dice qué cambió sin enviar su texto y confirma que el texto llegó igual.
 */
export type SyncLink = { path: string; sha256: string; version: string };
export type SyncText = { title: string; content: string | null };

export const sha256 = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");

const plain = (text: string) => text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");

/**
 * El texto del archivo si su huella coincide. Quien lo envía suele perder el salto final, los de Windows (`\r\n`) y la
 * marca del principio (BOM): se prueban esas formas, que no cambian lo escrito, y se devuelve sin ellas.
 */
function withHash(sent: string, sha: string): string | null {
  const text = plain(sent);
  const bare = text.replace(/\n+$/, "");
  const forms = (t: string) => [t, t.replace(/\n/g, "\r\n")].flatMap((form) => [form, `\uFEFF${form}`]);
  return [text, `${text}\n`, bare, `${bare}\n`].find((t) => forms(t).some((form) => sha256(form) === sha)) ?? null;
}

/** El texto exacto del archivo local, si lo recibido es ese archivo; `null` si llegó cambiado o cortado. */
export const matchSent = (sent: string, sha: string): string | null => withHash(sent, sha);

/** Docs guarda el título aparte: rehace el archivo del que salió la página y lo da solo si su huella coincide. */
export function rebuildFile({ title, content }: SyncText, sha: string): string | null {
  const body = plain(content ?? "").replace(/^\n+/, "");
  for (const text of [content ?? "", `# ${title}\n\n${body}`, `# ${title}\n${body}`]) {
    const file = withHash(text, sha);
    if (file !== null) return file;
  }
  return null;
}

/**
 * - `same`: ya está igual. - `changed`: cambió en local. - `edited-in-crm`: solo cambió en el CRM.
 * - `conflict`: cambió en los dos sitios. - `new`: no se ha enlazado con ningún documento.
 */
export type SyncStatus = "same" | "changed" | "edited-in-crm" | "conflict" | "new";

export function syncStatus(link: SyncLink | null, page: SyncText | null, sha: string): SyncStatus {
  if (!link || !page) return "new";
  const crmChanged = kbTextVersion(page) !== link.version;
  if (link.sha256 === sha) return crmChanged ? "edited-in-crm" : "same";
  if (!crmChanged) return "changed";
  return rebuildFile(page, sha) === null ? "conflict" : "same";
}

/** Ruta limpia dentro de la carpeta, o el motivo por el que no vale. */
export function syncPath(raw: string): { ok: true; path: string } | { ok: false; error: string } {
  const path = raw.normalize("NFC").replace(/^(?:\.\/)+/, "");
  const parts = path.split("/");
  if (parts.some((part) => !part.trim() || part === "..") || parts.some(uploadIgnored)) return { ok: false, error: "La ruta debe ser relativa a la carpeta, p. ej. «01-inicio.md»" };
  if (path.length > 500) return { ok: false, error: "La ruta es demasiado larga" };
  const problem = uploadProblem(path, 1);
  return problem ? { ok: false, error: problem } : { ok: true, path };
}

export const readSynced = (path: string, text: string) => readMarkdownFile(path.split("/").at(-1)!, new TextEncoder().encode(text));

/** Ordena por nombre de archivo los que vienen de local; lo que solo existe en el CRM no se mueve de su sitio. */
export function syncOrder(siblings: readonly string[], pathOf: ReadonlyMap<string, string>): string[] {
  const linked = siblings.filter((id) => pathOf.has(id)).sort((a, b) => compareUploadPaths(pathOf.get(a)!, pathOf.get(b)!));
  let next = 0;
  return siblings.map((id) => (pathOf.has(id) ? linked[next++] : id));
}

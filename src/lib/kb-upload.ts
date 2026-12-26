import { extractLeadingMarkdownTitle } from "./kb-markdown-title.ts";

/** Lectura de los archivos que se suben a Docs. Sin red ni pantalla: devuelve el documento o el motivo del rechazo. */
export const UPLOAD_MAX_FILES = 20;
export const UPLOAD_MAX_BYTES = 1024 * 1024;
const TITLE_MAX = 190;
const EXTENSION = /\.(md|markdown)$/i;

export type UploadRead = { ok: true; title: string; content: string } | { ok: false; reason: string };

/** Motivo para no leer un archivo, con lo que se sabe sin abrirlo. */
export function uploadProblem(name: string, size: number): string | null {
  if (!EXTENSION.test(name)) return "No es un archivo Markdown (.md).";
  if (size === 0) return "Está vacío.";
  if (size > UPLOAD_MAX_BYTES) return "Pesa más de 1 MB.";
  return null;
}

export function readMarkdownFile(name: string, bytes: Uint8Array): UploadRead {
  const problem = uploadProblem(name, bytes.byteLength);
  if (problem) return { ok: false, reason: problem };
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return { ok: false, reason: "No se puede leer como texto. Guárdalo en UTF-8." };
  }
  if (text.includes("\u0000")) return { ok: false, reason: "No se puede leer como texto." };
  if (!text.trim()) return { ok: false, reason: "Está vacío." };
  const heading = extractLeadingMarkdownTitle(text);
  // Un título que no cabe se queda también en el texto: no se pierde nada.
  if (heading && heading.title.length <= TITLE_MAX) return { ok: true, title: heading.title, content: heading.contentWithoutTitle };
  const title = heading?.title ?? (name.replace(EXTENSION, "").trim() || "Sin título");
  return { ok: true, title: title.slice(0, TITLE_MAX), content: text };
}

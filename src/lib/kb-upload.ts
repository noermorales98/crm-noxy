import { cleanMarkdownInline, extractLeadingMarkdownTitle } from "./kb-markdown-title.ts";

/** Lectura de los archivos que se suben a Docs. Sin red ni pantalla: devuelve el documento o el motivo del rechazo. */
export const UPLOAD_MAX_FILES = 20;
/** Una carpeta entera se sube de una vez, sin pedir sugerencia para cada archivo. */
export const UPLOAD_MAX_FOLDER_FILES = 200;
export const UPLOAD_MAX_BYTES = 1024 * 1024;
export const TITLE_MAX = 190;
const EXTENSION = /\.(md|markdown)$/i;

/** `fromName`: dentro no había título y se usa el nombre del archivo. */
export type UploadRead = { ok: true; title: string; content: string; fromName: boolean } | { ok: false; reason: string };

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
  if (heading && heading.title.length <= TITLE_MAX) return { ok: true, title: heading.title, content: heading.contentWithoutTitle, fromName: false };
  // Un título que no encabeza el texto se copia, sin quitarlo de su sitio.
  const inside = heading?.title ?? titleInside(text);
  return { ok: true, title: (inside ?? titleFromName(name)).slice(0, TITLE_MAX), content: text, fromName: !inside };
}

/** `title:` de la cabecera YAML, el primer `#` o, si no hay, el primer encabezado de otro nivel. */
function titleInside(text: string): string | null {
  const lines = text.split(/\r?\n/);
  let start = lines.findIndex((line) => line.trim() !== "");
  if (lines[start]?.trim() === "---") {
    const end = lines.findIndex((line, index) => index > start && line.trim() === "---");
    if (end > 0) {
      for (const line of lines.slice(start + 1, end)) {
        const title = line.match(/^(?:title|t[ií]tulo):\s*(.+?)\s*$/i)?.[1].replace(/^(["'])(.*)\1$/, "$2").trim();
        // `>` y `|` anuncian un texto en las líneas siguientes: no son el título.
        if (title && !/^[>|][+-]?$/.test(title)) return title;
      }
      start = end + 1;
    }
  }
  let fence: string | null = null;
  let other: string | null = null;
  let comment = false;
  /** Línea sola tras un hueco: si la siguiente la subraya con `===` o `---`, es un título. */
  let alone: string | null = null;
  let blank = true;
  for (const line of lines.slice(Math.max(start, 0))) {
    if (!fence && (comment || /^\s*<!--/.test(line))) {
      comment = !line.includes("-->");
      continue;
    }
    const underline = !fence && alone ? line.match(/^ {0,3}(=+|-{2,})\s*$/) : null;
    const underlined = underline && cleanMarkdownInline(alone ?? "");
    if (underline && underlined) {
      if (underline[1][0] === "=") return underlined;
      other ??= underlined;
    }
    alone = !fence && blank && /^ {0,3}[^\s\-*+>#|=`~]/.test(line) && !/^ {0,3}\d+[.)]\s/.test(line) ? line.trim() : null;
    blank = !line.trim();
    const mark = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (mark) {
      if (!fence) fence = mark[1];
      else if (mark[1][0] === fence[0] && mark[1].length >= fence.length && !mark[2].trim()) fence = null;
      continue;
    }
    const found = fence ? null : line.match(/^ {0,3}(#{1,6})\s+(.+?)(?:\s+#+)?\s*$/);
    const title = found && cleanMarkdownInline(found[2]);
    if (!title) continue;
    if (found[1] === "#") return title;
    other ??= title;
  }
  return other;
}

/** «guion-video_07.md» → «Guion video 07». Los guiones de una fecha o de un nombre ya escrito con espacios se quedan. */
export function titleFromName(name: string): string {
  const base = name.normalize("NFC").replace(EXTENSION, "").trim();
  const spaced = /\s/.test(base) ? base : base.replace(/_+/g, " ").replace(/(?<!\d)-+|-+(?!\d)/g, " ");
  const clean = spaced.replace(/\s+/g, " ").trim();
  return clean ? (clean[0].toLocaleUpperCase("es") + clean.slice(1)).slice(0, TITLE_MAX) : "Sin título";
}

/** Carpetas del sistema o de programas (`.git`, `.obsidian`, `node_modules`): no son documentos de nadie. La carpeta que elige la persona sí vale, se llame como se llame. */
export const uploadIgnored = (segment: string) => segment.startsWith(".") || segment === "node_modules" || segment === "__MACOSX";

/** Carpetas que contienen a `path`, de fuera adentro: «a/b/c.md» → «a», «a/b». */
export function uploadFolders(path: string): string[] {
  const parts = path.split("/").slice(0, -1);
  return parts.map((_, index) => parts.slice(0, index + 1).join("/"));
}

const collator = new Intl.Collator("es", { numeric: true, sensitivity: "base" });

/** Orden alfabético, carpeta a carpeta y con los números como números: 2 va antes que 10. */
export function compareUploadPaths(a: string, b: string): number {
  const [left, right] = [a, b].map((path) => path.replace(EXTENSION, "").split("/"));
  for (let i = 0; i < Math.min(left.length, right.length); i++) {
    const order = collator.compare(left[i], right[i]) || (left[i] < right[i] ? -1 : left[i] > right[i] ? 1 : 0);
    if (order) return order;
  }
  return left.length - right.length;
}

export type UploadSource = { file: File; path: string };

/**
 * Qué se revisa y en qué orden. De una carpeta solo pasan los `.md`, y se cuenta lo que queda fuera;
 * los archivos sueltos pasan todos, para que cada rechazo diga su motivo.
 */
export function planUpload<T extends { path: string }>(sources: readonly T[]): { tree: boolean; items: T[]; skipped: number; overflow: number } {
  const tree = sources.some(({ path }) => path.includes("/"));
  const sorted = [...sources].sort((a, b) => compareUploadPaths(a.path, b.path));
  if (!tree) return { tree, items: sorted, skipped: 0, overflow: 0 };
  const visible = sorted.filter(({ path }) => !path.split("/").slice(1).some(uploadIgnored));
  const docs = visible.filter(({ path }) => EXTENSION.test(path));
  return { tree, items: docs.slice(0, UPLOAD_MAX_FOLDER_FILES), skipped: visible.length - docs.length, overflow: Math.max(0, docs.length - UPLOAD_MAX_FOLDER_FILES) };
}

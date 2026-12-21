/** Parte una nota de reunión en markdown en sus secciones, para mostrarla resumida con un índice. */

export type NoteSection = { id: string; title: string; body: string; points: number };
export type NoteOutline = { intro: string; sections: NoteSection[] };

const HEADING = /^(#{1,6})\s+(.+?)\s*#*\s*$/;
const POINT = /^\s*(?:[-*+]|\d+[.)])\s+/;

/** Cuenta solo las viñetas de primer nivel (las de menor sangría): las anidadas son detalle de una idea, no ideas nuevas. */
const topLevelPoints = (lines: string[]) => {
  const indents = lines.filter((l) => POINT.test(l)).map((l) => l.replace(/\t/g, "    ").search(/\S/));
  if (indents.length === 0) return 0;
  const top = Math.min(...indents);
  return indents.filter((n) => n === top).length;
};

const slug = (text: string, used: Set<string>) => {
  const base =
    text
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "seccion";
  let id = base;
  for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
  used.add(id);
  return id;
};

/**
 * Las secciones son los títulos del nivel que organiza la nota. Si el nivel más alto aparece una sola vez y hay otros
 * (el título del documento, «# Notas de la reunión»), se toma el siguiente. Lo que va antes de la primera sección es la
 * introducción. Los bloques de código no se leen como títulos.
 */
export function outlineNote(markdown: string): NoteOutline {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  const headings: { line: number; level: number; title: string }[] = [];
  let fenced = false;
  lines.forEach((line, i) => {
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
    if (fenced) return;
    const m = HEADING.exec(line);
    if (m) headings.push({ line: i, level: m[1].length, title: m[2].replace(/[*_`]/g, "").trim() });
  });
  if (headings.length === 0) return { intro: markdown.trim(), sections: [] };

  const levels = [...new Set(headings.map((h) => h.level))].sort((a, b) => a - b);
  let level = levels[0];
  if (levels.length > 1 && headings.filter((h) => h.level === level).length === 1) level = levels[1];
  const marks = headings.filter((h) => h.level === level);

  const used = new Set<string>();
  const sections = marks.map((h, i) => {
    const end = i + 1 < marks.length ? marks[i + 1].line : lines.length;
    const bodyLines = lines.slice(h.line + 1, end);
    return { id: slug(h.title, used), title: h.title, body: bodyLines.join("\n").trim(), points: topLevelPoints(bodyLines) };
  });
  // La introducción no repite el título del documento que se saltó.
  const introLines = lines.slice(0, marks[0].line).filter((l) => {
    const m = HEADING.exec(l);
    return !(m && m[1].length < level);
  });
  return { intro: introLines.join("\n").trim(), sections };
}

const SMALL_WORDS = new Set(["a", "al", "de", "del", "el", "en", "la", "las", "lo", "los", "o", "por", "para", "un", "una", "y", "e", "con", "sin"]);
const capitalized = (w: string) => /^\p{Lu}\p{Ll}/u.test(w);

/**
 * «Pendientes y Próximos Pasos» → «Pendientes y próximos pasos». Solo cambia un título escrito En Mayúsculas De Título
 * (todas sus palabras con contenido empiezan en mayúscula); conserva siglas (KDP), el nombre que sigue a un tratamiento
 * («Dr. San Martín») y el que sigue a «con», «de», «a»… («Reunión con Ana Pérez», «Plan de Kindle Direct Publishing»).
 */
export function sentenceCase(title: string): string {
  const words = title.trim().split(/\s+/);
  const content = words.slice(1).filter((w) => !SMALL_WORDS.has(w.toLowerCase()) && /\p{L}/u.test(w));
  // Un título de dos palabras («Contexto General») se deja: puede ser un nombre propio.
  const titleCase = (content.length >= 2 || (words.length >= 4 && content.length === 1)) && content.every((w) => capitalized(w) || /^\p{Lu}+$/u.test(w));
  if (!titleCase) return title.trim();
  const BEFORE_NAME = new Set(["con", "de", "del", "a", "al", "para", "por"]);
  let name = false;
  return words
    .map((w, i) => {
      if (i === 0) return w;
      if (!name && capitalized(w) && BEFORE_NAME.has(words[i - 1].toLowerCase())) {
        name = true; // tras «con», «de»…, lo que va en mayúscula es casi siempre un nombre
        return w;
      }
      if (/^\p{Lu}\p{Ll}*\.$/u.test(w)) {
        name = true; // «Dr.», «Sra.»: lo que sigue en mayúscula es un nombre
        return w;
      }
      if (name && capitalized(w)) return w;
      name = false;
      return capitalized(w) ? w.toLowerCase() : w;
    })
    .join(" ");
}

/**
 * Etiqueta corta para el chip de una sección: «Correcciones Capítulos 6 al 10» → «Cap. 6–10»; un título largo se corta
 * antes de « y » o «:» («Pendientes y Próximos Pasos» → «Pendientes»). El nombre completo va en el `title`.
 */
export function chipLabel(title: string): string {
  const label = chipLabelFull(title);
  // Los capítulos ya son cortos («Cap. 15–16 y cierre»): no se cortan.
  if (label.length <= 14 || label.startsWith("Cap. ")) return label;
  // Solo « y » y «:»: cortar antes de « de » daría chips iguales («Tareas de Ana», «Tareas de Luis» → «Tareas»).
  const cut = /^(.{6,}?)(?:\s+(?:y|e)\s+|\s*:\s*)/u.exec(label);
  return cut ? cut[1] : label;
}

function chipLabelFull(title: string): string {
  const range = /cap[ií]tulos?\s+(\d+)\s*(?:al|a|-|–|y)\s*(\d+)(.*)$/iu.exec(title);
  if (range) return `Cap. ${range[1]}–${range[2]}${range[3] ? sentenceCase(`x${range[3]}`).slice(1).toLowerCase() : ""}`;
  const one = /cap[ií]tulo\s+(\d+)(.*)$/iu.exec(title);
  if (one) return `Cap. ${one[1]}${one[2] ? one[2].toLowerCase() : ""}`;
  return sentenceCase(title);
}

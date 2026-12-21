/** Parte una nota de reunión en markdown en sus secciones, para mostrarla resumida con un índice. */

export type NoteSection = { id: string; title: string; body: string; points: number };
export type NoteOutline = { intro: string; sections: NoteSection[] };

const HEADING = /^(#{1,6})\s+(.+?)\s*#*\s*$/;
const POINT = /^\s*(?:[-*+]|\d+[.)])\s+/;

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
    return { id: slug(h.title, used), title: h.title, body: bodyLines.join("\n").trim(), points: bodyLines.filter((l) => POINT.test(l)).length };
  });
  // La introducción no repite el título del documento que se saltó.
  const introLines = lines.slice(0, marks[0].line).filter((l) => {
    const m = HEADING.exec(l);
    return !(m && m[1].length < level);
  });
  return { intro: introLines.join("\n").trim(), sections };
}

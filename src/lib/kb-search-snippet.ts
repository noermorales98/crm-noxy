export function stripMarkdown(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`]+`/g, " ")
    .replace(/!\[[^\]]*\]\([^)]+\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^([ \t>]*)\[!(?:NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]*$/gim, "$1")
    .replace(/[*_~>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function markdownContentSnippet(
  content: string | null | undefined,
  query: string,
  maxLen = 96
): string | undefined {
  if (!content?.trim() || !query.trim()) return undefined;

  const plain = stripMarkdown(content);
  const needle = query.trim().toLowerCase();
  const idx = plain.toLowerCase().indexOf(needle);
  if (idx === -1) return undefined;

  const half = Math.floor((maxLen - needle.length) / 2);
  const start = Math.max(0, idx - half);
  const end = Math.min(plain.length, idx + needle.length + half);
  let snippet = plain.slice(start, end).trim();
  if (start > 0) snippet = `…${snippet}`;
  if (end < plain.length) snippet = `${snippet}…`;
  return snippet;
}

/** Palabras que se leen en la página: ni el texto de los gráficos y diagramas ni los signos de Markdown. */
export function kbWordCount(markdown: string) {
  let words = 0;
  let fence: { mark: string; drawing: boolean } | null = null;
  for (const line of markdown.split("\n")) {
    const [, mark, lang = ""] = /^(?:[\s>]|[-*+]\s|\d+[.)]\s)*(`{3,}|~{3,})\s*([\p{L}]*)/u.exec(line) ?? [];
    if (mark && !fence) fence = { mark, drawing: /^(?:grafico|mermaid)$/i.test(lang) };
    else if (mark && fence && !lang && mark.startsWith(fence.mark)) fence = null;
    else if (!fence?.drawing && !/^[\s>]*\[![a-z]+\]\s*$/i.test(line)) words += line.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
  }
  return words;
}

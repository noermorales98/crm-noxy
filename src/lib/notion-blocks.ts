// Markdown de un documento del /kb → bloques de Notion. Solo los bloques básicos; lo demás queda como párrafo.

import { isKbCalloutKind, type KbCalloutKind } from "./kb-callout.ts";
import { readKbVisual, type KbChart } from "./kb-visual.ts";

export type NotionBlock = { object: "block"; type: string; [key: string]: unknown };

const MAX_TEXT = 2000;
const LANGUAGES: Record<string, string> = {
  js: "javascript", javascript: "javascript", ts: "typescript", typescript: "typescript", tsx: "typescript", jsx: "javascript",
  json: "json", html: "html", css: "css", bash: "bash", sh: "shell", shell: "shell", sql: "sql", python: "python", py: "python",
  md: "markdown", markdown: "markdown", yaml: "yaml", yml: "yaml", mermaid: "mermaid", php: "php", java: "java", go: "go", ruby: "ruby", xml: "xml",
};

/** Trozos de ≤2000 caracteres: es el máximo de Notion por elemento de texto. */
export function richText(content: string): { type: "text"; text: { content: string } }[] {
  const text = content.length ? content : " ";
  const items: { type: "text"; text: { content: string } }[] = [];
  for (let i = 0; i < text.length; i += MAX_TEXT) items.push({ type: "text", text: { content: text.slice(i, i + MAX_TEXT) } });
  return items;
}

const ESCAPED = /\\([!-/:-@[-`{-~])/g;
const IMAGE = /!\[([^\]]*)\]\(<?([^\s)>]+)>?(?:\s+"[^"]*")?\)/g;
const ONLY_IMAGE = new RegExp(`^\\s*${IMAGE.source}\\s*$`);

/** Quita los signos de Markdown. Un signo escapado (`\\*`) es texto: se aparta antes y se devuelve al final. */
const stripInline = (line: string) => {
  const kept: string[] = [];
  const bare = line.replace(/\\$/, "").replace(ESCAPED, (_, sign: string) => `\u0000${kept.push(sign) - 1}\u0000`);
  return stripMarks(bare.replace(IMAGE, (_, alt: string) => (alt ? `[Imagen: ${alt}]` : "[Imagen]"))).replace(/\u0000(\d+)\u0000/g, (_, i: string) => kept[Number(i)]);
};
const stripMarks = (line: string) => line.replace(/\*\*(.+?)\*\*/g, "$1").replace(/(?<!\*)\*(?!\*)(.+?)\*/g, "$1").replace(/`([^`]+)`/g, "$1");

const block = (type: string, content: string): NotionBlock => ({ object: "block", type, [type]: { rich_text: richText(stripInline(content)) } });

const CALLOUT_ICON: Record<KbCalloutKind, string> = { NOTE: "📌", TIP: "💡", IMPORTANT: "❗", WARNING: "⚠️", CAUTION: "🛑" };

/** Notion no dibuja nuestros gráficos: van sus datos, en una tabla. */
function chartBlocks({ title, head, rows }: KbChart): NotionBlock[] {
  const row = (cells: string[]): NotionBlock => ({ object: "block", type: "table_row", table_row: { cells: cells.map(richText) } });
  return [
    ...(title ? [{ object: "block" as const, type: "paragraph", paragraph: { rich_text: richText(title) } }] : []),
    { object: "block", type: "table", table: { table_width: 2, has_column_header: true, has_row_header: false, children: [row(head), ...rows.map(({ label, value }) => row([label, value]))] } },
  ];
}

export function markdownToNotionBlocks(markdown: string | null | undefined): NotionBlock[] {
  if (!markdown?.trim()) return [];
  const blocks: NotionBlock[] = [];
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fence = line.match(/^```\s*(\w*)/);
    if (fence) {
      const body: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith("```")) body.push(lines[i++]);
      const visual = readKbVisual(fence[1], body.join("\n"));
      if (visual?.kind === "chart") {
        blocks.push(...chartBlocks(visual));
        continue;
      }
      blocks.push({
        object: "block",
        type: "code",
        code: { rich_text: richText(body.join("\n")), language: LANGUAGES[fence[1].toLowerCase()] ?? "plain text" },
      });
      continue;
    }
    if (!line.trim()) continue;
    // Notion solo puede enseñar una imagen que está en internet; una subida al CRM pide sesión y va como texto.
    const [, alt, url] = ONLY_IMAGE.exec(line) ?? [];
    if (url && /^https?:\/\//i.test(url) && URL.canParse(url) && url.length <= MAX_TEXT) {
      blocks.push({ object: "block", type: "image", image: { type: "external", external: { url }, ...(alt ? { caption: richText(alt) } : {}) } });
      continue;
    }
    const kind = /^>\s?\[!([a-z]+)\]\s*$/i.exec(line)?.[1].toUpperCase();
    if (kind && isKbCalloutKind(kind)) {
      const inside: string[] = [];
      // Los bloques de código, gráficos y diagramas de dentro no caben en el texto del recuadro: van detrás.
      const after: string[] = [];
      let fenced = false;
      while (lines[i + 1]?.startsWith(">")) {
        const inner = lines[++i].replace(/^>\s?/, "");
        const mark = inner.startsWith("```");
        if (mark || fenced) after.push(inner);
        else inside.push(stripInline(inner));
        if (mark) fenced = !fenced;
      }
      blocks.push({ object: "block", type: "callout", callout: { rich_text: richText(inside.join("\n").trim()), icon: { type: "emoji", emoji: CALLOUT_ICON[kind] } } }, ...markdownToNotionBlocks(after.join("\n")));
      continue;
    }
    if (/^(-{3,}|\*{3,})\s*$/.test(line)) blocks.push({ object: "block", type: "divider", divider: {} });
    else if (/^###\s+/.test(line)) blocks.push(block("heading_3", line.replace(/^###\s+/, "")));
    else if (/^##\s+/.test(line)) blocks.push(block("heading_2", line.replace(/^##\s+/, "")));
    else if (/^#\s+/.test(line)) blocks.push(block("heading_1", line.replace(/^#\s+/, "")));
    else if (/^\s*[-*+]\s+/.test(line)) blocks.push(block("bulleted_list_item", line.replace(/^\s*[-*+]\s+/, "")));
    else if (/^\s*\d+[.)]\s+/.test(line)) blocks.push(block("numbered_list_item", line.replace(/^\s*\d+[.)]\s+/, "")));
    else if (/^>\s?/.test(line)) blocks.push(block("quote", line.replace(/^>\s?/, "")));
    else blocks.push(block("paragraph", line));
  }
  return blocks;
}

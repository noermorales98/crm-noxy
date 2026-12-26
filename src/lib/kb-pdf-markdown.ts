import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import type { Root } from "mdast";

const processor = unified().use(remarkParse).use(remarkGfm);

export function parseKbMarkdown(content: string): Root {
  return processor.parse(content) as Root;
}

/** Direcciones de las imágenes de un documento. */
export function kbImageUrls(content: string): string[] {
  const urls: string[] = [];
  const walk = (node: { type: string; url?: string; children?: unknown[] }) => {
    if (node.type === "image" && node.url) urls.push(node.url);
    (node.children as typeof node[] | undefined)?.forEach(walk);
  };
  walk(parseKbMarkdown(content));
  return urls;
}

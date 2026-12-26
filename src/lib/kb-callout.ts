import type { Blockquote, BlockContent, DefinitionContent, Root, RootContent } from "mdast";

/** Recuadros: una cita que empieza por `[!NOTE]`, como en GitHub. */
export type KbCalloutKind = "NOTE" | "TIP" | "IMPORTANT" | "WARNING" | "CAUTION";
/** `label` es el nombre en el menú. El destacado normal no lo enseña: no hay nada que avisar. */
export const KB_CALLOUTS: Record<KbCalloutKind, { label: string; color: string }> = {
  NOTE: { label: "Destacado", color: "#3545D6" },
  TIP: { label: "Consejo", color: "#008A17" },
  IMPORTANT: { label: "Importante", color: "#6A4CE2" },
  WARNING: { label: "Atención", color: "#B26A00" },
  CAUTION: { label: "Peligro", color: "#C92A2B" },
};
export const isKbCalloutKind = (kind: string): kind is KbCalloutKind => Object.hasOwn(KB_CALLOUTS, kind);
export const kbCalloutAttrs = (kind: KbCalloutKind) => ({ class: "kb-callout", role: "note", "data-callout": kind, "aria-label": KB_CALLOUTS[kind].label, ...(kind === "NOTE" ? {} : { "data-label": KB_CALLOUTS[kind].label }) });

type Inside = BlockContent | DefinitionContent;

/** La clase y lo de dentro, si esa cita es un recuadro. Se mira el texto original: un `\[!NOTE]` escapado es texto. */
export function readKbCallout(quote: Blockquote, source: string): { kind: KbCalloutKind; children: Inside[] } | null {
  const [first, ...rest] = quote.children;
  if (first?.type !== "paragraph" || first.children[0]?.type !== "text") return null;
  const written = source.slice(first.position?.start.offset ?? 0, first.position?.end.offset ?? 0);
  const kind = /^\[!([a-z]+)\][ \t]*(?=\r?\n|$)/i.exec(written)?.[1].toUpperCase();
  if (!kind || !isKbCalloutKind(kind)) return null;
  const [mark, ...after] = first.children;
  const value = mark.value.replace(/^\[![a-z]+\][ \t]*\r?\n?/i, "");
  // El texto empieza detrás de la marca: quien busca una frase en el Markdown necesita su sitio exacto.
  const start = mark.position && { ...mark.position.start, offset: (mark.position.start.offset ?? 0) + kind.length + 3 };
  const inline = [...(value ? [{ ...mark, value, ...(start && { position: { ...mark.position!, start } }) }] : []), ...(after[0]?.type === "break" && !value ? after.slice(1) : after)];
  return { kind, children: inline.length ? [{ ...first, children: inline }, ...rest] : rest };
}

/** Para `react-markdown`: convierte esas citas en `<aside data-callout>`. */
export function remarkKbCallouts() {
  return (tree: Root, file: { value: unknown }) => {
    const source = String(file.value);
    const walk = (node: Root | RootContent) => {
      if (node.type === "blockquote") {
        const callout = readKbCallout(node, source);
        if (callout) {
          const { class: className, ...attrs } = kbCalloutAttrs(callout.kind);
          node.children = callout.children;
          node.data = { ...node.data, hName: "aside", hProperties: { className, ...attrs } } as Blockquote["data"];
        }
      }
      if ("children" in node) (node.children as RootContent[]).forEach(walk);
    };
    walk(tree);
  };
}

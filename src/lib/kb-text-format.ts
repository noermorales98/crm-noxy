/** Formatos del editor de Docs. Cálculo puro: recibe el texto y la selección, y devuelve el resultado. */
export type KbFormat =
  | { kind: "wrap"; before: string; after?: string; placeholder?: string }
  | { kind: "line"; prefix: string }
  | { kind: "block"; text: string; select?: [number, number] }
  | { kind: "insert"; text: string };

export type KbFormatResult = { value: string; start: number; end: number };

export function applyKbFormat(value: string, start: number, end: number, format: KbFormat): KbFormatResult {
  if (format.kind === "wrap") {
    const { before, after = before, placeholder = "" } = format;
    const inner = value.slice(start, end) || placeholder;
    return {
      value: value.slice(0, start) + before + inner + after + value.slice(end),
      start: start + before.length,
      end: start + before.length + inner.length,
    };
  }
  if (format.kind === "line") {
    // Todas las líneas que toca la selección, no solo la primera.
    const from = value.lastIndexOf("\n", start - 1) + 1;
    const nextBreak = value.indexOf("\n", Math.max(from, end > start ? end - 1 : end));
    const to = nextBreak === -1 ? value.length : nextBreak;
    const lines = value.slice(from, to).split("\n");
    const next = lines.map((line, i) => (format.prefix === "1. " ? `${i + 1}. ` : format.prefix) + line.replace(format.prefix.startsWith("#") ? /^#{1,6}\s+/ : /^$/, "")).join("\n");
    const cursor = from + next.length;
    return { value: value.slice(0, from) + next + value.slice(to), start: lines.length > 1 ? from : cursor, end: cursor };
  }
  if (format.kind === "insert") {
    const cursor = start + format.text.length;
    return { value: value.slice(0, start) + format.text + value.slice(end), start: cursor, end: cursor };
  }
  const head = value.slice(0, start);
  const tail = value.slice(end);
  const gapBefore = !head || head.endsWith("\n\n") ? "" : head.endsWith("\n") ? "\n" : "\n\n";
  const gapAfter = !tail || tail.startsWith("\n") ? "\n" : "\n\n";
  const at = start + gapBefore.length;
  const [a, b] = format.select ?? [format.text.length, format.text.length];
  return { value: head + gapBefore + format.text + gapAfter + tail, start: at + a, end: at + b };
}

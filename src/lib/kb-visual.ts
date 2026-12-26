/**
 * Gráficos y diagramas de Docs. Se guardan como un bloque de código que se entiende fuera de Noxy: el gráfico lleva una tabla;
 * el diagrama, Mermaid (GitHub y Notion lo dibujan). Lo que no se entiende entero no es un visual: se queda como código.
 */
export type KbChartType = "barras" | "lineas" | "dona";
export type KbChart = { kind: "chart"; type: KbChartType; title: string; head: [string, string]; rows: { label: string; value: string }[] };
export type KbStepShape = "paso" | "decision" | "extremo";
export type KbStep = { id: string; text: string; shape: KbStepShape };
export type KbArrow = { from: string; to: string; label: string };
export type KbDiagram = { kind: "diagram"; direction: string; steps: KbStep[]; arrows: KbArrow[] };
export type KbVisual = KbChart | KbDiagram;

export const KB_CHART_TYPES: Record<KbChartType, string> = { barras: "Barras", lineas: "Líneas", dona: "Dona" };
export const KB_VISUAL_LANG = { chart: "grafico", diagram: "mermaid" } as const;
export const KB_MAX_STEPS = 40;
export const KB_MAX_ARROWS = 80;
/** Más barras o partes no se leen; una línea aguanta más puntos. */
export const kbMaxRows = (type: KbChartType) => (type === "lineas" ? 60 : 24);

const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

// ─── Números ──────────────────────────────────────────────────────────────────

/** Un número como lo escribe una persona: `1,200`, `$1,200.50`, `45 %`, `-3`, `1,5` o `1.200,50`. `null` si no lo es. */
export function kbNumber(text: string): number | null {
  const bare = text.replace(/[\s\u00A0]/g, "").replace(/^(?:[A-Z]{3})?(?=[-−+$\d.])|(?<=[\d%])(?:[A-Z]{3})$/g, "");
  const [, before, after, body] = /^([-−+]?)\$?([-−+]?)([\d.,]+)%?$/.exec(bare) ?? [];
  if (!body || (before && after)) return null;
  let plain: string;
  // «0,500» es medio, no quinientos: un millar no empieza por cero.
  if (/^[1-9]\d{0,2}(,\d{3})+(\.\d+)?$/.test(body)) plain = body.replace(/,/g, "");
  else if (/^(\d+(\.\d+)?|\.\d+)$/.test(body)) plain = body;
  else if (/^\d+,\d+$/.test(body)) plain = body.replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+,\d+$/.test(body) || /^\d{1,3}(\.\d{3}){2,}$/.test(body)) plain = body.replace(/\./g, "").replace(",", ".");
  else return null;
  const value = Number(plain);
  // Más allá no se puede dibujar un eje.
  return value <= 1e15 && (value === 0 || value >= 1e-9) ? (/[-−]/.test(before + after) && value !== 0 ? -value : value) : null;
}

/** Lo que falla en un gráfico: por celda, y del gráfico entero. Vacío = se puede dibujar. */
export function chartProblems(chart: KbChart): { cells: { row: number; field: "label" | "value"; message: string }[]; whole: string | null } {
  const cells: { row: number; field: "label" | "value"; message: string }[] = [];
  let sum = 0;
  chart.rows.forEach(({ label, value }, row) => {
    if (!oneLine(label)) cells.push({ row, field: "label", message: "Falta el nombre" });
    const number = kbNumber(value);
    if (!value.trim()) cells.push({ row, field: "value", message: "Falta el número" });
    else if (number === null) cells.push({ row, field: "value", message: "No es un número" });
    else if (chart.type === "dona" && number < 0) cells.push({ row, field: "value", message: "Una dona no admite números negativos" });
    else sum += number;
  });
  const max = kbMaxRows(chart.type);
  let whole: string | null = null;
  if (chart.rows.length === 0) whole = "Escribe al menos un dato";
  else if (chart.rows.length > max) whole = `Este tipo de gráfico admite hasta ${max} datos`;
  else if (chart.type === "dona" && cells.length === 0 && sum <= 0) whole = "Una dona necesita al menos un número mayor que cero";
  return { cells, whole };
}

// ─── Gráfico ⇄ texto ──────────────────────────────────────────────────────────

const plainWord = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();

/** Las celdas de una fila `| a | b |`; `\|` es una barra escrita. */
function cellsOf(line: string): string[] | null {
  const row = line.trim();
  if (row.length < 2 || !row.startsWith("|")) return null;
  const cells: string[] = [];
  let cell = "";
  for (let i = 1; i < row.length; i++) {
    if (row[i] === "\\" && (row[i + 1] === "|" || row[i + 1] === "\\")) cell += row[++i];
    else if (row[i] === "|") {
      cells.push(cell.trim());
      cell = "";
    } else cell += row[i];
  }
  // Sin la barra final, la fila no está cerrada.
  return cell ? null : cells;
}

function readChart(source: string): KbChart | null {
  const lines = source.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const options = new Map<string, string>();
  while (lines.length && !lines[0].startsWith("|")) {
    const [, name, value] = /^([\p{L}]+):(.*)$/u.exec(lines.shift()!) ?? [];
    const key = name && plainWord(name);
    if ((key !== "tipo" && key !== "titulo") || options.has(key)) return null;
    options.set(key, value.trim());
  }
  const type = plainWord(options.get("tipo") ?? "");
  if (!Object.hasOwn(KB_CHART_TYPES, type) || lines.length < 3) return null;
  const [head, rule, ...rows] = lines.map(cellsOf);
  if (head?.length !== 2 || rule?.length !== 2 || !rule.every((cell) => /^:?-+:?$/.test(cell)) || rows.some((row) => row?.length !== 2)) return null;
  const chart: KbChart = {
    kind: "chart",
    type: type as KbChartType,
    title: options.get("titulo") ?? "",
    head: [head[0], head[1]],
    rows: rows.map((row) => ({ label: row![0], value: row![1] })),
  };
  const { cells, whole } = chartProblems(chart);
  return cells.length || whole ? null : chart;
}

const cellText = (text: string) => oneLine(text).replace(/[\\|]/g, "\\$&");
function writeChart({ type, title, head, rows }: KbChart): string {
  const row = (a: string, b: string) => `| ${cellText(a)} | ${cellText(b)} |`;
  return [`tipo: ${type}`, ...(oneLine(title) ? [`titulo: ${oneLine(title)}`] : []), "", row(...head), "| --- | ---: |", ...rows.map(({ label, value }) => row(label, value))].join("\n");
}

// ─── Diagrama ⇄ texto ─────────────────────────────────────────────────────────

const decode = (text: string) =>
  oneLine(text.replace(/<br\s*\/?>/gi, " ").replace(/#(quot|\d{1,6});/g, (_, code: string) => (code === "quot" ? '"' : String.fromCodePoint(Number(code)))));
const encode = (text: string) => oneLine(text).replace(/"/g, "\u0000").replace(/[#<>|`]/g, (sign) => `#${sign.codePointAt(0)};`).replace(/\u0000/g, "#quot;");

const TEXT = '("[^"`]*"|[^"`\\[\\](){}|<>]+)';
const STEP = new RegExp(`^([A-Za-z0-9_]+)(?:\\(\\[\\s*${TEXT}\\s*\\]\\)|\\[\\s*${TEXT}\\s*\\]|\\{\\s*${TEXT}\\s*\\}|\\(\\s*${TEXT}\\s*\\))?`);
const ARROW = new RegExp(`^\\s*(?:-->\\s*(?:\\|\\s*${TEXT}\\s*\\|)?|--\\s+${TEXT}\\s+-->)\\s*`);
const quoted = (text: string) => decode(/^".*"$/.test(text.trim()) ? text.trim().slice(1, -1) : text);

/** Solo pasos y flechas. Con cualquier otra cosa de Mermaid (grupos, colores, otras flechas) no se entiende, y no se toca. */
function readDiagram(source: string): KbDiagram | null {
  // Los espacios se juntan antes: con miles seguidos, STEP y ARROW tardarían minutos.
  const [first, ...lines] = source.split(/\r?\n/).map((line) => oneLine(line).replace(/ ?;$/, "")).filter(Boolean);
  const [, direction] = /^(?:flowchart|graph)\s+(TD|TB|LR)$/.exec(first ?? "") ?? [];
  if (!direction) return null;
  const steps = new Map<string, KbStep & { named: boolean }>();
  const arrows: KbArrow[] = [];
  for (const line of lines) {
    let rest = line;
    let from: string | null = null;
    let label = "";
    for (;;) {
      const step = STEP.exec(rest);
      if (!step) return null;
      const [whole, id, pill, box, choice, round] = step;
      const text = pill ?? box ?? choice ?? round;
      const known = steps.get(id);
      const next = { id, text: text === undefined ? id : quoted(text), shape: (choice !== undefined ? "decision" : pill !== undefined || round !== undefined ? "extremo" : "paso") as KbStepShape, named: text !== undefined };
      // El mismo paso escrito de dos maneras: no se sabe cuál vale.
      if (known?.named && next.named && (known.text !== next.text || known.shape !== next.shape)) return null;
      if (steps.size > KB_MAX_STEPS || arrows.length > KB_MAX_ARROWS) return null;
      if (!known) steps.set(id, next);
      else if (next.named) Object.assign(known, next);
      if (from !== null) arrows.push({ from, to: id, label });
      if (from === id) return null;
      rest = rest.slice(whole.length);
      if (!rest.trim()) break;
      const arrow = ARROW.exec(rest);
      if (!arrow) return null;
      from = id;
      label = quoted(arrow[1] ?? arrow[2] ?? "");
      rest = rest.slice(arrow[0].length);
    }
  }
  const list = [...steps.values()].map(({ id, text, shape }) => ({ id, text, shape }));
  if (list.length === 0 || list.length > KB_MAX_STEPS || arrows.length > KB_MAX_ARROWS || list.some((step) => !step.text)) return null;
  return { kind: "diagram", direction, steps: list, arrows };
}

const SHAPES: Record<KbStepShape, [string, string]> = { paso: ["[", "]"], decision: ["{", "}"], extremo: ["([", "])"] };
const writeDiagram = ({ direction, steps, arrows }: KbDiagram) =>
  [
    `flowchart ${direction}`,
    ...steps.map(({ id, text, shape }) => `  ${id}${SHAPES[shape][0]}"${encode(text)}"${SHAPES[shape][1]}`),
    ...arrows.map(({ from, to, label }) => `  ${from} -->${oneLine(label) ? `|"${encode(label)}"|` : ""} ${to}`),
  ].join("\n");

// ─── Los dos ──────────────────────────────────────────────────────────────────

export function readKbVisual(lang: string | null | undefined, source: string): KbVisual | null {
  if (lang === KB_VISUAL_LANG.chart) return readChart(source);
  return lang === KB_VISUAL_LANG.diagram ? readDiagram(source) : null;
}
export const writeKbVisual = (visual: KbVisual): string => (visual.kind === "chart" ? writeChart(visual) : writeDiagram(visual));

/** Lo mismo que se ve, en palabras: para quien no puede ver el dibujo. */
export function describeKbVisual(visual: KbVisual): string {
  if (visual.kind === "chart") return `Gráfico de ${KB_CHART_TYPES[visual.type].toLowerCase()}${visual.title ? `: ${visual.title}` : ""}. ${visual.rows.map(({ label, value }) => `${label}: ${value}`).join("; ")}.`;
  const name = new Map(visual.steps.map(({ id, text }) => [id, text]));
  const linked = new Set(visual.arrows.flatMap(({ from, to }) => [from, to]));
  return `Diagrama. ${[...visual.arrows.map(({ from, to, label }) => `De «${name.get(from)}» a «${name.get(to)}»${label ? ` (${label})` : ""}`), ...visual.steps.filter(({ id }) => !linked.has(id)).map(({ text }) => `«${text}»`)].join("; ")}.`;
}

/** Lo pegado desde una hoja de cálculo en la tabla del gráfico, desde esa celda. `null` si es un texto suelto: se pega normal. */
export function pasteChartRows(rows: KbChart["rows"], text: string, at: number, field: "label" | "value"): KbChart["rows"] | null {
  const lines = text.replace(/\r\n?/g, "\n").replace(/\n+$/, "").split("\n").map((line) => line.split("\t"));
  if (lines.length === 1 && lines[0].length === 1) return null;
  const pasted = lines.map(([a = "", b]) => (b === undefined ? { [field]: a.trim() } : { label: a.trim(), value: b.trim() }));
  // La cabecera de la hoja no es un dato.
  if (at === 0 && pasted.length > 1 && lines[0].length > 1 && lines[0][1].trim() && kbNumber(lines[0][1]) === null && kbNumber(lines[1][1] ?? "") !== null) pasted.shift();
  const next = [...rows];
  pasted.forEach((row, i) => (next[at + i] = { ...(next[at + i] ?? { label: "", value: "" }), ...row }));
  return next;
}

export const newKbDiagram = (): KbDiagram => ({
  kind: "diagram",
  direction: "TD",
  steps: [{ id: "n1", text: "", shape: "paso" }, { id: "n2", text: "", shape: "paso" }],
  arrows: [{ from: "n1", to: "n2", label: "" }],
});

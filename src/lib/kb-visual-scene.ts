import { wholeShares } from "./assistant-chart-math.ts";
import { kbNumber, type KbArrow, type KbChart, type KbDiagram, type KbStep, type KbVisual } from "./kb-visual.ts";
import type { KbMarkdownThemeTokens } from "./kb-markdown-themes.ts";

/**
 * El dibujo de un gráfico o un diagrama, como una lista de formas en puntos de pantalla. La pintan igual la página (SVG) y el
 * PDF (trazos): lo que se ve es lo que se baja.
 */
export type KbInk = "text" | "main" | "soft" | "edge" | "grid" | "page" | number;
export type KbShape =
  | { kind: "text"; x: number; y: number; text: string; size: number; bold?: boolean; anchor: "start" | "middle" | "end" }
  | { kind: "rect"; x: number; y: number; w: number; h: number; r: number; fill: KbInk; stroke?: KbInk }
  | { kind: "circle"; x: number; y: number; r: number; fill: KbInk; stroke?: KbInk }
  | { kind: "path"; points: [number, number][]; closed?: boolean; fill?: KbInk; stroke?: KbInk; width?: number };
export type KbScene = {
  width: number;
  height: number;
  shapes: KbShape[];
  /** Alturas por donde el PDF puede cortar sin partir nada. */
  breaks: number[];
  /** Puntos de una línea, para enseñar su valor al pasar por encima. */
  spots?: { x: number; y: number }[];
};

// ─── Colores ──────────────────────────────────────────────────────────────────

/** Partes de una dona, en este orden. Comprobados para daltonismo sobre los fondos claros y sobre Medianoche. */
const SERIES = {
  light: ["#257DE0", "#F47230", "#00B894", "#F2A600", "#EE7FAC", "#008A17", "#6A4CE2", "#EC4647"],
  dark: ["#338CED", "#E76624", "#00A888", "#D28E05", "#E24D8B", "#0AAC23", "#9887EF", "#EB6263"],
};
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a: string, b: string, part: number) => `#${rgb(a).map((v, i) => Math.round(v * part + rgb(b)[i] * (1 - part)).toString(16).padStart(2, "0")).join("")}`;

/** Los colores de un tema, ya calculados. `main` cambia el color de barras y líneas (el PDF usa el de Noxy). */
export function kbInk(theme: Pick<KbMarkdownThemeTokens, "bg" | "text" | "link">, main = theme.link): (ink: KbInk) => string {
  const dark = rgb(theme.bg).reduce((a, b) => a + b, 0) < 384;
  const inks = { text: theme.text, main, soft: mix(main, theme.bg, 0.08), edge: mix(theme.text, theme.bg, 0.65), grid: mix(theme.text, theme.bg, 0.15), page: theme.bg };
  return (ink) => (typeof ink === "number" ? SERIES[dark ? "dark" : "light"][ink % 8] : inks[ink]);
}

// ─── Texto ────────────────────────────────────────────────────────────────────

/** Ancho aproximado, por exceso: cada tema trae su letra y aquí no hay página donde medir. */
export function textWidth(text: string, size: number, bold = false): number {
  let ems = 0;
  for (const char of text) ems += charEms(char);
  return ems * size * (bold ? 1.05 : 1);
}
const charEms = (char: string) => /[iljtfrI.,:;'|!()[\] ]/.test(char) ? 0.38 : /[mwMW@%]/.test(char) ? 0.95 : /[A-ZÁÉÍÓÚÑ]/.test(char) ? 0.72 : /[\u2E80-\u{1FAFF}]/u.test(char) ? 1.2 : 0.6;
/** Cuántas letras del principio caben; al menos una. */
function fitting(chars: readonly string[], width: number, size: number, bold = false): number {
  let fits = 0;
  for (let used = 0; fits < chars.length && (used += textWidth(chars[fits], size, bold)) <= width; ) fits++;
  return Math.max(1, fits);
}

export function wrapText(text: string, width: number, size: number, bold = false): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    let rest = word;
    if (line && textWidth(`${line} ${rest}`, size, bold) <= width) {
      line += ` ${rest}`;
      continue;
    }
    if (line) lines.push(line);
    // Una palabra más larga que el hueco se parte.
    if (textWidth(rest, size, bold) > width) {
      const chars = [...rest];
      let from = 0;
      for (let fits; (fits = fitting(chars.slice(from, from + 1000), width, size, bold)) < chars.length - from; from += fits) lines.push(chars.slice(from, from + fits).join(""));
      rest = chars.slice(from).join("");
    }
    line = rest;
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}
const shorten = (text: string, width: number, size: number) => {
  const [first, ...more] = wrapText(text, width, size);
  if (!more.length) return first;
  const chars = [...text];
  return `${chars.slice(0, fitting(chars, width - textWidth("…", size), size)).join("").trimEnd()}…`;
};

const LABEL = 14;
const SMALL = 12;
const LINE = 19;
const paragraph = (lines: string[], x: number, top: number, anchor: "start" | "middle" | "end", size = LABEL, bold = false, line = LINE): KbShape[] =>
  lines.map((text, i) => ({ kind: "text", x, y: top + line * i + line / 2 + size * 0.35, text, size, bold, anchor }));

// ─── Gráficos ─────────────────────────────────────────────────────────────────

/** Marcas redondas del eje, siempre con el cero: así una diferencia pequeña no parece enorme. */
export function chartTicks(values: readonly number[]): number[] {
  const low = Math.min(0, ...values);
  const high = Math.max(0, ...values);
  if (low === high) return [0, 1];
  const raw = (high - low) / 3;
  const base = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * base).find((s) => s >= raw - base * 1e-9)!;
  const from = Math.floor(low / step + 1e-9);
  const to = Math.ceil(high / step - 1e-9);
  return Array.from({ length: to - from + 1 }, (_, i) => Number(((from + i) * step).toPrecision(12)) + 0);
}

const compact = new Intl.NumberFormat("es-MX", { notation: "compact", maximumFractionDigits: 1 });
const full = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 10 });
function axisLabel(chart: KbChart, ticks: readonly number[]): (tick: number) => string {
  const all = (sign: string) => chart.rows.every(({ value }) => value.includes(sign));
  const [before, after] = [all("$") ? "$" : "", all("%") ? " %" : ""];
  const format = Math.max(...ticks.map(Math.abs)) >= 10_000 ? compact : full;
  return (tick) => `${tick < 0 ? "-" : ""}${before}${format.format(Math.abs(tick))}${after}`;
}

const BAR = 12;
/** Barra recta en el cero y redonda en la punta. */
function barPoints(zero: number, tip: number, y: number): [number, number][] {
  const side = tip < zero ? -1 : 1;
  const r = Math.min(4, Math.abs(tip - zero));
  const corner = (cy: number, from: number): [number, number][] => [0, 1, 2, 3].map((i) => {
    const angle = from + (i * Math.PI) / 6;
    return [tip - side * r + side * r * Math.cos(angle), cy + r * Math.sin(angle)];
  });
  return [[zero, y], ...corner(y + r, -Math.PI / 2), ...corner(y + BAR - r, 0), [zero, y + BAR]];
}

function barScene(chart: KbChart, width: number): KbScene {
  const numbers = chart.rows.map(({ value }) => kbNumber(value) ?? 0);
  const low = Math.min(0, ...numbers);
  const span = Math.max(0, ...numbers) - low || 1;
  const x = (value: number) => ((value - low) / span) * width;
  const shapes: KbShape[] = [];
  const breaks: number[] = [];
  let y = 0;
  chart.rows.forEach(({ label, value }, i) => {
    if (i) {
      breaks.push(y + 6);
      y += 12;
    }
    const number = wrapText(value, width / 2, LABEL, true);
    const name = wrapText(label, width - Math.max(...number.map((line) => textWidth(line, LABEL, true))) - 16, LABEL);
    shapes.push(...paragraph(name, 0, y, "start"), ...paragraph(number, width, y, "end", LABEL, true));
    y += Math.max(name.length, number.length) * LINE + 3;
    // Un valor que no es cero siempre deja marca.
    const zero = x(0);
    const tip = numbers[i] === 0 ? zero : numbers[i] > 0 ? Math.max(x(numbers[i]), zero + 3) : Math.min(x(numbers[i]), zero - 3);
    // El cero se marca junto a cada barra: una línea entera cruzaría los nombres.
    if (low < 0) shapes.push({ kind: "path", points: [[zero, y - 2], [zero, y + BAR + 2]], stroke: "edge", width: 1 });
    if (tip !== zero) shapes.push({ kind: "path", points: barPoints(zero, tip, y), closed: true, fill: "main" });
    y += BAR;
  });
  return { width, height: y + 2, shapes, breaks };
}

function lineScene(chart: KbChart, width: number): KbScene {
  const { rows } = chart;
  const numbers = rows.map(({ value }) => kbNumber(value) ?? 0);
  const ticks = chartTicks(numbers);
  const say = axisLabel(chart, ticks);
  const left = Math.min(width / 3, Math.max(...ticks.map((tick) => textWidth(say(tick), SMALL))) + 10);
  const [top, bottom, right] = [24, 210, width - 10];
  const [low, high] = [ticks[0], ticks.at(-1)!];
  const x = (i: number) => (rows.length > 1 ? left + 6 + (i / (rows.length - 1)) * (right - left - 6) : (left + right) / 2);
  const y = (value: number) => bottom - ((value - low) / (high - low)) * (bottom - top);
  const spots = numbers.map((value, i) => ({ x: x(i), y: y(value) }));
  const shapes: KbShape[] = ticks.flatMap((tick): KbShape[] => [
    { kind: "path", points: [[left, y(tick)], [right, y(tick)]], stroke: tick === 0 && low < 0 ? "edge" : "grid", width: 1 },
    { kind: "text", x: left - 8, y: y(tick) + 4, text: say(tick), size: SMALL, anchor: "end" },
  ]);
  if (spots.length > 1) shapes.push({ kind: "path", points: spots.map((spot) => [spot.x, spot.y]), stroke: "main", width: 2 });
  if (spots.length <= 31) shapes.push(...spots.map((spot): KbShape => ({ kind: "circle", ...spot, r: 4, fill: "main", stroke: "page" })));

  // Con número escrito, solo el último y el más alto: uno en cada punto no se lee.
  const taken: [number, number][] = [];
  const last = rows.length - 1;
  for (const i of new Set([last, numbers.indexOf(Math.max(...numbers))])) {
    const text = shorten(rows[i].value, width / 2, SMALL);
    const half = textWidth(text, SMALL, true) / 2;
    const at = Math.max(left + half, Math.min(width - half, spots[i].x));
    if (taken.some(([from, to]) => at - half < to + 6 && at + half > from - 6)) continue;
    taken.push([at - half, at + half]);
    shapes.push({ kind: "text", x: at, y: spots[i].y - 10, text, size: SMALL, bold: true, anchor: "middle" });
  }

  // Los nombres de abajo que quepan; el último siempre.
  const widest = Math.min(110, Math.max(...rows.map(({ label }) => textWidth(label, SMALL))));
  const every = rows.length > 1 ? Math.ceil((widest + 10) / ((right - left - 6) / last)) : 1;
  let free = Infinity;
  for (let i = last; i >= 0; i -= every) {
    const text = shorten(rows[i].label, Math.min(widest, width), SMALL);
    const half = textWidth(text, SMALL) / 2;
    const at = Math.max(half, Math.min(width - half, spots[i].x));
    if (at + half + 6 > free) continue;
    free = at - half;
    shapes.push({ kind: "text", x: at, y: bottom + 20, text, size: SMALL, anchor: "middle" });
  }
  return { width, height: bottom + 28, shapes, breaks: [], spots };
}

const PARTS = 8;
function donutParts(chart: KbChart): { label: string; value: string; number: number }[] {
  const parts = chart.rows.map(({ label, value }) => ({ label, value, number: kbNumber(value) ?? 0 }));
  if (parts.length <= PARTS) return parts;
  // Más de ocho colores no se distinguen: las menores se juntan, sin cambiar el orden de las demás.
  const small = new Set([...parts].sort((a, b) => b.number - a.number).slice(PARTS - 1));
  const rest = [...small].reduce((sum, { number }) => sum + number, 0);
  const all = (sign: string) => parts.every(({ value }) => value.includes(sign));
  return [...parts.filter((part) => !small.has(part)), { label: `Otros (${small.size})`, value: `${all("$") ? "$" : ""}${new Intl.NumberFormat("es-MX", { maximumFractionDigits: 2 }).format(rest)}${all("%") ? " %" : ""}`, number: rest }];
}

function donutScene(chart: KbChart, width: number): KbScene {
  const parts = donutParts(chart);
  const shares = wholeShares(parts.map(({ number }) => number));
  const wide = width >= 480;
  const R = Math.min(96, width / 2);
  const [legendX, legendWidth] = wide ? [R * 2 + 36, width - R * 2 - 36] : [0, width];
  const legend: KbShape[] = [];
  let y = 0;
  parts.forEach(({ label, value }, i) => {
    const amount = `${/%\s*$/.test(value) ? value : `${value} · ${shares[i]} %`}`;
    const right = wrapText(amount, legendWidth / 2, LABEL, true);
    const name = wrapText(label, legendWidth - 20 - 12 - Math.max(...right.map((line) => textWidth(line, LABEL, true))), LABEL);
    legend.push({ kind: "rect", x: legendX, y: y + LINE / 2 - 5, w: 10, h: 10, r: 3, fill: i });
    legend.push(...paragraph(name, legendX + 20, y, "start"), ...paragraph(right, legendX + legendWidth, y, "end", LABEL, true));
    y += Math.max(name.length, right.length) * LINE + 7;
  });
  const legendHeight = y - 7;
  const height = wide ? Math.max(R * 2, legendHeight) : R * 2 + 20 + legendHeight;
  const [cx, cy] = [wide ? R : width / 2, wide ? height / 2 : R];
  const legendTop = wide ? (height - legendHeight) / 2 : R * 2 + 20;

  const total = parts.reduce((sum, { number }) => sum + number, 0);
  const drawn = parts.filter(({ number }) => number > 0).length;
  const shapes: KbShape[] = [];
  let angle = -Math.PI / 2;
  parts.forEach(({ number }, i) => {
    if (number <= 0) return;
    const turn = (number / total) * Math.PI * 2;
    const steps = Math.max(2, Math.ceil(turn / 0.06));
    const arc = (r: number): [number, number][] => Array.from({ length: steps + 1 }, (_, s) => [cx + r * Math.cos(angle + (turn * s) / steps), cy + r * Math.sin(angle + (turn * s) / steps)]);
    shapes.push({ kind: "path", points: [...arc(R), ...arc(R * 0.6).reverse()], closed: true, fill: i, ...(drawn > 1 ? { stroke: "page" as const, width: 2 } : {}) });
    angle += turn;
  });
  shapes.push(...legend.map((shape): KbShape => (shape.kind === "path" ? shape : { ...shape, y: shape.y + legendTop })));
  return { width, height, shapes, breaks: [] };
}

// ─── Diagramas ────────────────────────────────────────────────────────────────

const NODE = { max: 260, min: 104, gap: 20, pad: 14 };

/** En qué fila va cada paso. Una flecha que vuelve atrás no empuja a nadie hacia abajo. */
function layersOf({ steps, arrows }: KbDiagram): KbStep[][] {
  const next = new Map(steps.map(({ id }) => [id, arrows.filter(({ from }) => from === id).map(({ to }) => to)]));
  const state = new Map<string, "open" | "done">();
  const order: string[] = [];
  const back = new Set<string>();
  const visit = (id: string) => {
    state.set(id, "open");
    for (const to of next.get(id)!) {
      if (state.get(to) === "open") back.add(`${id} ${to}`);
      else if (!state.has(to)) visit(to);
    }
    state.set(id, "done");
    order.unshift(id);
  };
  steps.forEach(({ id }) => state.has(id) || visit(id));
  const level = new Map(steps.map(({ id }) => [id, 0]));
  for (const id of order) for (const to of next.get(id)!) if (!back.has(`${id} ${to}`)) level.set(to, Math.max(level.get(to)!, level.get(id)! + 1));
  const layers: KbStep[][] = [];
  for (const step of steps) (layers[level.get(step.id)!] ??= []).push(step);
  // Cada fila, en el orden de los pasos de los que viene: así se cruzan menos flechas.
  const place = new Map<string, number>();
  layers.forEach((layer) => {
    const wanted = new Map(layer.map(({ id }) => {
      const above = arrows.filter(({ from, to }) => to === id && place.has(from)).map(({ from }) => place.get(from)!);
      return [id, above.length ? above.reduce((a, b) => a + b, 0) / above.length : 0.5];
    }));
    layer.sort((a, b) => wanted.get(a.id)! - wanted.get(b.id)!);
    layer.forEach(({ id }, i) => place.set(id, (i + 0.5) / layer.length));
  });
  return layers;
}

type Box = { step: KbStep; x: number; w: number; h: number; y: number; layer: number; lines: string[] };
type Link = KbArrow & { a: Box; b: Box; lines: string[] };

function boxShapes({ step, x, y, w, h, lines }: Box): KbShape[] {
  const [l, r] = [x - w / 2, x + w / 2];
  const frame: KbShape = step.shape === "decision"
    ? { kind: "path", points: [[l, y + h / 2], [l + 14, y], [r - 14, y], [r, y + h / 2], [r - 14, y + h], [l + 14, y + h]], closed: true, fill: "soft", stroke: "edge", width: 1.25 }
    : { kind: "rect", x: l, y, w, h, r: step.shape === "extremo" ? h / 2 : 8, fill: "soft", stroke: "edge" };
  return [frame, ...paragraph(lines, x, y + (h - lines.length * LINE) / 2, "middle")];
}

/** De izquierda a derecha, si cabe y todas las flechas van a la columna siguiente. Si no (el teléfono), `null`: va de arriba abajo. */
function sidewaysScene({ steps, arrows, ...rest }: KbDiagram, width: number): KbScene | null {
  const columns = layersOf({ steps, arrows, ...rest });
  const at = new Map(columns.flatMap((column, i) => column.map(({ id }) => [id, i] as const)));
  if (!arrows.length || new Set(arrows.map(({ from, to }) => `${from} ${to}`)).size < arrows.length || arrows.some(({ from, to }) => at.get(to)! !== at.get(from)! + 1)) return null;
  const labels = arrows.map(({ label }) => (label ? wrapText(label, 110, SMALL) : []));
  const labelWidth = (lines: string[]) => (lines.length ? Math.max(...lines.map((line) => textWidth(line, SMALL))) + 8 : 0);
  const gaps = columns.slice(1).map((_, i) => 44 + Math.max(0, ...arrows.map(({ from }, k) => (at.get(from) === i ? labelWidth(labels[k]) : 0))));
  const free = width - gaps.reduce((a, b) => a + b, 0);
  const sideOf = (step: KbStep) => (step.shape === "decision" ? NODE.pad + 12 : NODE.pad);
  const fit = (limit: number) =>
    columns.map((column, layer) => {
      const made = column.map((step): Box => {
        const lines = wrapText(step.text, limit - sideOf(step) * 2, LABEL);
        return { step, lines, layer, x: 0, y: 0, w: Math.min(limit, Math.max(NODE.min, Math.max(...lines.map((line) => textWidth(line, LABEL))) + sideOf(step) * 2)), h: lines.length * LINE + 22 };
      });
      return { made, w: Math.max(...made.map(({ w }) => w)), h: made.reduce((sum, { h }) => sum + h + NODE.gap, -NODE.gap) };
    });
  // Las cajas más anchas que quepan, sin partir ninguna palabra.
  const least = Math.max(NODE.min, ...steps.map((step) => Math.max(...step.text.split(/\s+/).map((word) => textWidth(word, LABEL))) + sideOf(step) * 2 + 1));
  const sizes = [NODE.max, 220, 180, 150, 125, least].filter((limit) => limit >= least && limit <= NODE.max).map(fit).find((made) => made.reduce((sum, { w }) => sum + w, 0) <= free);
  if (!sizes) return null;
  const boxes = new Map(sizes.flatMap(({ made }) => made.map((box) => [box.step.id, box] as const)));
  const height = Math.max(...sizes.map(({ h }) => h));
  // Más alto que media hoja ya no se lee mejor así.
  if (height > 480) return null;
  const starts: number[] = [];
  let x = 0;
  sizes.forEach(({ made, w, h }, i) => {
    starts.push(x);
    let y = (height - h) / 2;
    for (const box of made) {
      Object.assign(box, { x: x + w / 2, y });
      y += box.h + NODE.gap;
    }
    x += w + (gaps[i] ?? 0);
  });

  const lines: KbShape[] = [];
  const texts: KbShape[] = [];
  const taken: { x: number; y: number; w: number; h: number }[] = [];
  for (const [k, { from, to }] of arrows.entries()) {
    const [a, b] = [boxes.get(from)!, boxes.get(to)!];
    const [y1, y2] = [a.y + a.h / 2, b.y + b.h / 2];
    // Recta hasta salir de su columna: así no pasa por encima de un paso más ancho.
    const [x1, x2] = [starts[a.layer] + sizes[a.layer].w, starts[b.layer] - 12];
    const curve = Array.from({ length: 17 }, (_, s): [number, number] => [x1 + ((x2 - x1) * s) / 16, y1 + (y2 - y1) * (s / 16) ** 2 * (3 - s / 8)]);
    const tip = b.x - b.w / 2 - 1;
    lines.push({ kind: "path", points: [[a.x + a.w / 2, y1], ...(y1 === y2 ? [] : curve), [tip - 5, y2]], stroke: "edge", width: 1.5 }, { kind: "path", points: [[tip, y2], [tip - 8, y2 - 5], [tip - 8, y2 + 5]], closed: true, fill: "edge" });
    if (!labels[k].length) continue;
    const [w, h] = [labelWidth(labels[k]), labels[k].length * 16];
    const [middle, top] = [(x1 + x2) / 2, (y1 + y2) / 2 - h / 2];
    // Dos textos en el mismo sitio, o uno que se sale por arriba, no se leen.
    if (top < 0 || top + h > height || taken.some((other) => Math.abs(other.x - middle) < (other.w + w) / 2 && top < other.y + other.h && other.y < top + h)) return null;
    taken.push({ x: middle, y: top, w, h });
    texts.push({ kind: "rect", x: middle - w / 2, y: top, w, h, r: 3, fill: "page" }, ...paragraph(labels[k], middle, top, "middle", SMALL, false, 16));
  }
  return { width: Math.max(width, x), height: height + 1, shapes: [...lines, ...texts, ...[...boxes.values()].flatMap(boxShapes)], breaks: [] };
}

function diagramScene(diagram: KbDiagram, wanted: number): KbScene {
  const layers = layersOf(diagram);
  const levelOf = new Map(layers.flatMap((layer, i) => layer.map(({ id }) => [id, i] as const)));
  // Dos flechas iguales con textos distintos son una con los dos textos.
  const merged = new Map<string, KbArrow>();
  for (const arrow of diagram.arrows) {
    const key = `${arrow.from} ${arrow.to}`;
    const same = merged.get(key);
    merged.set(key, same ? { ...same, label: [same.label, arrow.label].filter(Boolean).join(" / ") } : arrow);
  }
  const arrows = [...merged.values()];
  const near = (arrow: KbArrow) => levelOf.get(arrow.to)! === levelOf.get(arrow.from)! + 1;
  // Las que saltan filas o vuelven atrás van por un carril a la derecha: nunca cruzan por encima de un paso.
  const lanes = arrows.filter((arrow) => !near(arrow));
  const laneRoom = lanes.length ? 14 + lanes.length * 12 : 0;
  const most = Math.max(...layers.map((layer) => layer.length));
  const width = Math.max(wanted, most * (NODE.min + NODE.gap) + laneRoom);
  const room = width - laneRoom;

  const boxes = new Map<string, Box>();
  layers.forEach((layer, i) => {
    const slot = room / layer.length;
    layer.forEach((step, k) => {
      const side = step.shape === "decision" ? NODE.pad + 12 : NODE.pad;
      const limit = Math.min(NODE.max, slot - NODE.gap);
      const lines = wrapText(step.text, limit - side * 2, LABEL);
      const w = Math.min(limit, Math.max(NODE.min, Math.max(...lines.map((line) => textWidth(line, LABEL))) + side * 2));
      boxes.set(step.id, { step, lines, w, x: slot * (k + 0.5), h: lines.length * LINE + 22, y: 0, layer: i });
    });
  });
  const labelled = (key: "from" | "to", id: string) => arrows.filter((arrow) => near(arrow) && arrow.label && arrow[key] === id).length;
  const links = arrows.map((arrow): Link & { at: "target" | "source" | "middle" | "lane" } => {
    const [a, b] = [boxes.get(arrow.from)!, boxes.get(arrow.to)!];
    const at = !near(arrow) ? "lane" : labelled("to", arrow.to) === 1 ? "target" : labelled("from", arrow.from) === 1 ? "source" : "middle";
    const slot = at === "target" ? room / layers[b.layer].length : at === "source" ? room / layers[a.layer].length : at === "middle" ? NODE.min : Math.max(70, width - a.x - a.w * 0.3 - 30);
    return { ...arrow, a, b, at, lines: arrow.label ? wrapText(arrow.label, Math.min(slot - 12, 200), SMALL) : [] };
  });
  const TEXT = 16;
  const tall = (list: typeof links) => Math.max(0, ...list.map(({ lines }) => (lines.length ? lines.length * TEXT + 6 : 0)));

  const lines: KbShape[] = [];
  const nodes: KbShape[] = [];
  const labels: KbShape[] = [];
  const breaks: number[] = [];
  const label = (text: string[], x: number, middle: number) => {
    if (!text.length) return;
    const w = Math.max(...text.map((line) => textWidth(line, SMALL))) + 8;
    const h = text.length * TEXT;
    const at = Math.max(w / 2, Math.min(width - w / 2, x));
    labels.push({ kind: "rect", x: at - w / 2, y: middle - h / 2, w, h, r: 3, fill: "page" }, ...paragraph(text, at, middle - h / 2, "middle", SMALL, false, TEXT));
  };
  const head = (x: number, y: number) => lines.push({ kind: "path", points: [[x, y], [x - 5, y - 8], [x + 5, y - 8]], closed: true, fill: "edge" });

  // De arriba abajo: el hueco de encima de cada fila, y la fila.
  const exits = new Map<object, number>();
  const entries = new Map<object, number>();
  let y = 0;
  for (let i = 0; i <= layers.length; i++) {
    const across = links.filter((link) => link.at !== "lane" && link.b.layer === i);
    const out = links.filter((link) => link.at === "lane" && link.a.layer === i - 1);
    const into = links.filter((link) => link.at === "lane" && link.b.layer === i);
    const top = y;
    y += tall(across.filter(({ at }) => at === "source"));
    for (const link of out) {
      const h = Math.max(12, tall([link]));
      exits.set(link, y + h / 2 + 2);
      y += h + 2;
    }
    const curveFrom = y;
    if (across.length) y += Math.max(26, tall(across.filter(({ at }) => at === "middle")) + 20);
    const curveTo = y;
    for (const link of into) {
      y += 10;
      entries.set(link, y);
    }
    y += tall(across.filter(({ at }) => at === "target"));
    if (across.length || into.length) y += 14;
    else if (i > 0 && i < layers.length) y += 24;
    for (const { a, b, at, lines: text } of across) {
      const curve = Array.from({ length: 17 }, (_, s): [number, number] => {
        const t = s / 16;
        return [a.x + (b.x - a.x) * t * t * (3 - 2 * t), curveFrom + (curveTo - curveFrom) * t];
      });
      lines.push({ kind: "path", points: [[a.x, a.y + a.h], ...(a.x === b.x ? [] : curve), [b.x, y - 6]], stroke: "edge", width: 1.5 });
      head(b.x, y - 1);
      if (at === "source") label(text, a.x, top + tall([{ ...links[0], lines: text }]) / 2 + 2);
      else if (at === "target") label(text, b.x, y - 14 - (text.length * TEXT) / 2);
      else label(text, (a.x + b.x) / 2, (curveFrom + curveTo) / 2);
    }
    // Por mitad de las flechas, o justo encima de sus textos si los llevan ahí.
    if (i > 0 && i < layers.length) breaks.push(across.some(({ at, lines: text }) => at === "middle" && text.length) ? curveFrom + 5 : (curveFrom + curveTo) / 2);
    if (i === layers.length) break;
    const h = Math.max(...layers[i].map(({ id }) => boxes.get(id)!.h));
    for (const { id } of layers[i]) {
      const box = boxes.get(id)!;
      // Todas las cajas de una fila, igual de altas: las flechas salen de la misma línea.
      Object.assign(box, { y, h });
      nodes.push(...boxShapes(box));
    }
    y += h;
  }
  links.filter(({ at }) => at === "lane").forEach((link, i) => {
    const { a, b, lines: text } = link;
    const [from, to] = [a.x + a.w * 0.3, b.x + b.w * 0.3];
    const lane = room + 8 + i * 12;
    const [exit, entry] = [exits.get(link)!, entries.get(link)!];
    lines.push({ kind: "path", points: [[from, a.y + a.h], [from, exit], [lane, exit], [lane, entry], [to, entry], [to, b.y - 6]], stroke: "edge", width: 1.5 });
    head(to, b.y - 1);
    label(text, (from + lane) / 2, exit);
  });
  return { width, height: y + 1, shapes: [...lines, ...labels, ...nodes], breaks };
}

/** Nadie lee miles de letras dentro de una caja, y dibujarlas agota la memoria. */
const clip = (text: string) => (text.length > 1000 ? `${text.slice(0, 1000)}…` : text);

export function kbScene(visual: KbVisual, width: number): KbScene {
  const room = Math.max(200, Math.floor(width));
  if (visual.kind === "diagram") {
    const drawn = { ...visual, steps: visual.steps.map((step) => ({ ...step, text: clip(step.text) })), arrows: visual.arrows.map((arrow) => ({ ...arrow, label: clip(arrow.label) })) };
    return (visual.direction === "LR" && sidewaysScene(drawn, room)) || diagramScene(drawn, room);
  }
  return { barras: barScene, lineas: lineScene, dona: donutScene }[visual.type]({ ...visual, rows: visual.rows.map((row) => ({ ...row, label: clip(row.label) })) }, room);
}

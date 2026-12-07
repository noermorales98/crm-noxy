// Portada del reporte como una lista de formas en milímetros (A4: 210 × 297). Pura.
// La misma lista se dibuja en el PDF (jsPDF) y en la vista previa (SVG): lo que se ve al elegir es lo que se descarga.

export const PAGE = { w: 210, h: 297 } as const;

export type CoverTemplate = "clasica" | "color" | "dividida" | "minimal";
export const COVER_TEMPLATES: { id: CoverTemplate; name: string; hint: string }[] = [
  { id: "clasica", name: "Clásica", hint: "Blanca con franja de color y cifras abajo" },
  { id: "color", name: "Color completo", hint: "Toda la portada en tu color principal" },
  { id: "dividida", name: "Dividida", hint: "Columna de color con las cifras a un lado" },
  { id: "minimal", name: "Minimal", hint: "Blanca, centrada y con mucho aire" },
];

export type BgPattern = "ninguno" | "circulos" | "ondas" | "puntos" | "diagonales" | "cuadricula" | "formas";
export const BG_PATTERNS: { id: BgPattern; name: string }[] = [
  { id: "ninguno", name: "Sin gráficos" },
  { id: "circulos", name: "Círculos" },
  { id: "ondas", name: "Ondas" },
  { id: "puntos", name: "Puntos" },
  { id: "diagonales", name: "Diagonales" },
  { id: "cuadricula", name: "Cuadrícula" },
  { id: "formas", name: "Formas" },
];

export type Op =
  | { k: "rect"; x: number; y: number; w: number; h: number; fill: string; r?: number; opacity?: number }
  | { k: "circle"; cx: number; cy: number; r: number; fill?: string; stroke?: string; width?: number; opacity?: number }
  | { k: "poly"; pts: [number, number][]; fill: string; opacity?: number }
  | { k: "line"; x1: number; y1: number; x2: number; y2: number; stroke: string; width: number; opacity?: number }
  | { k: "text"; x: number; y: number; text: string; size: number; color: string; bold?: boolean; align?: "left" | "center" | "right"; caps?: boolean }
  /** Hueco para un logo: el de la agencia o la marca del cliente (imagen, icono o iniciales), encajado en la caja. */
  | { k: "logo"; slot: "agency" | "client"; x: number; y: number; w: number; h: number; align?: "left" | "center" };

export type CoverInput = {
  template: CoverTemplate;
  pattern: BgPattern;
  patternColor: string;
  /** 0 a 1. */
  patternOpacity: number;
  primary: string;
  accent: string;
  ink: string;
  onPrimary: string;
  agencyName: string;
  showAgencyLogo: boolean;
  clientName: string;
  periodLabel: string;
  dateLabel: string;
  kpis: { label: string; value: string }[];
};

const MUTED = "#6B7184";
const cap = (s: string) => s.replace(/^./, (c) => c.toUpperCase());

/** Corta el nombre en, como mucho, 2 líneas según el ancho disponible (aproximación de Helvetica: 0,5 em por letra). */
export function wrapName(name: string, sizePt: number, widthMm: number): string[] {
  const perLine = Math.max(6, Math.floor(widthMm / (sizePt * 0.3528 * 0.52)));
  const words = name.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (next.length <= perLine || !line) line = next;
    else { lines.push(line); line = w; }
  }
  if (line) lines.push(line);
  if (lines.length > 2) return [lines[0], `${lines.slice(1).join(" ").slice(0, perLine - 1)}…`];
  return lines.map((l) => (l.length > perLine ? `${l.slice(0, perLine - 1)}…` : l));
}

/** Gráficos decorativos de fondo. Deterministas: misma elección, mismo dibujo. */
export function patternOps(pattern: BgPattern, color: string, opacity: number): Op[] {
  const o = Math.max(0, Math.min(1, opacity));
  if (pattern === "ninguno" || o === 0) return [];
  const ops: Op[] = [];
  switch (pattern) {
    case "circulos":
      ops.push({ k: "circle", cx: 192, cy: 18, r: 62, fill: color, opacity: o });
      ops.push({ k: "circle", cx: 14, cy: 286, r: 46, fill: color, opacity: o });
      ops.push({ k: "circle", cx: 168, cy: 214, r: 18, fill: color, opacity: o * 0.8 });
      ops.push({ k: "circle", cx: 34, cy: 40, r: 8, stroke: color, width: 1.2, opacity: o });
      break;
    case "ondas":
      for (let band = 0; band < 3; band++) {
        const base = 58 + band * 9;
        const pts: [number, number][] = [[0, 0]];
        for (let x = 0; x <= 210; x += 5) pts.push([x, base + Math.sin(x / 26 + band * 1.3) * (7 - band)]);
        pts.push([210, 0]);
        ops.push({ k: "poly", pts, fill: color, opacity: o * (1 - band * 0.25) });
      }
      break;
    case "puntos":
      for (let row = 0; row < 9; row++) for (let col = 0; col < 8; col++) {
        ops.push({ k: "circle", cx: 134 + col * 8.5, cy: 16 + row * 8.5, r: 1.15, fill: color, opacity: o });
      }
      for (let row = 0; row < 5; row++) for (let col = 0; col < 5; col++) {
        ops.push({ k: "circle", cx: 14 + col * 8.5, cy: 196 + row * 8.5, r: 1.15, fill: color, opacity: o * 0.7 });
      }
      break;
    case "diagonales":
      for (let i = 0; i < 16; i++) ops.push({ k: "line", x1: 96 + i * 9, y1: -10, x2: 96 + i * 9 + 120, y2: 110, stroke: color, width: 1.6, opacity: o });
      break;
    case "cuadricula":
      for (let x = 0; x <= 210; x += 12) ops.push({ k: "line", x1: x, y1: 0, x2: x, y2: 297, stroke: color, width: 0.25, opacity: o });
      for (let y = 0; y <= 297; y += 12) ops.push({ k: "line", x1: 0, y1: y, x2: 210, y2: y, stroke: color, width: 0.25, opacity: o });
      break;
    case "formas":
      ops.push({ k: "poly", pts: [[150, -10], [225, 40], [175, 105], [120, 50]], fill: color, opacity: o });
      ops.push({ k: "poly", pts: [[0, 205], [55, 297], [0, 297]], fill: color, opacity: o * 0.9 });
      ops.push({ k: "circle", cx: 176, cy: 150, r: 14, stroke: color, width: 2, opacity: o });
      ops.push({ k: "rect", x: 22, y: 30, w: 10, h: 10, fill: color, r: 1.5, opacity: o * 0.8 });
      break;
  }
  return ops;
}

/** Todas las formas de la portada: fondo de la plantilla, gráficos de fondo y contenido. */
export function coverOps(c: CoverInput): Op[] {
  const ops: Op[] = [];
  const M = 18;
  const kpis = c.kpis.slice(0, 4);
  const pattern = patternOps(c.pattern, c.patternColor, c.patternOpacity);

  if (c.template === "color") {
    ops.push({ k: "rect", x: 0, y: 0, w: PAGE.w, h: PAGE.h, fill: c.primary }, ...pattern);
    if (c.showAgencyLogo) ops.push({ k: "logo", slot: "agency", x: M, y: M, w: 40, h: 13 });
    else ops.push({ k: "text", x: M, y: M + 8, text: c.agencyName, size: 11, bold: true, color: c.onPrimary });
    ops.push({ k: "text", x: PAGE.w - M, y: M + 8, text: c.dateLabel, size: 9, color: c.onPrimary, align: "right" });
    ops.push({ k: "logo", slot: "client", x: M, y: 74, w: 36, h: 36 });
    ops.push({ k: "text", x: M, y: 130, text: "Reporte de contenido", size: 12, color: c.onPrimary });
    const lines = wrapName(c.clientName, 38, PAGE.w - M * 2);
    lines.forEach((l, i) => ops.push({ k: "text", x: M, y: 147 + i * 14, text: l, size: 38, bold: true, color: c.onPrimary }));
    const after = 147 + lines.length * 14;
    ops.push({ k: "rect", x: M, y: after - 5, w: 24, h: 2.4, fill: c.accent });
    ops.push({ k: "text", x: M, y: after + 8, text: cap(c.periodLabel), size: 13, color: c.onPrimary });
    const cw = (PAGE.w - M * 2 - 3 * 4) / 4;
    kpis.forEach((k, i) => {
      const x = M + i * (cw + 4);
      ops.push({ k: "rect", x, y: 236, w: cw, h: 30, r: 3, fill: c.onPrimary, opacity: 0.12 });
      ops.push({ k: "text", x: x + 4, y: 245, text: k.label, size: 7.5, color: c.onPrimary, caps: true });
      ops.push({ k: "text", x: x + 4, y: 258, text: k.value, size: 17, bold: true, color: c.onPrimary });
    });
    ops.push({ k: "text", x: M, y: 284, text: `Preparado por ${c.agencyName}`, size: 8.5, color: c.onPrimary });
    return ops;
  }

  if (c.template === "dividida") {
    const col = 74;
    ops.push({ k: "rect", x: 0, y: 0, w: PAGE.w, h: PAGE.h, fill: "#FFFFFF" }, ...pattern);
    ops.push({ k: "rect", x: 0, y: 0, w: col, h: PAGE.h, fill: c.primary });
    ops.push({ k: "rect", x: col, y: 0, w: 2.4, h: PAGE.h, fill: c.accent });
    ops.push({ k: "logo", slot: "client", x: 14, y: 26, w: 30, h: 30 });
    kpis.forEach((k, i) => {
      ops.push({ k: "text", x: 14, y: 112 + i * 30, text: k.label, size: 7.5, color: c.onPrimary, caps: true });
      ops.push({ k: "text", x: 14, y: 123 + i * 30, text: k.value, size: 19, bold: true, color: c.onPrimary });
    });
    if (c.showAgencyLogo) ops.push({ k: "logo", slot: "agency", x: 14, y: 262, w: 40, h: 12 });
    ops.push({ k: "text", x: 14, y: 284, text: `Preparado por ${c.agencyName}`, size: 8, color: c.onPrimary });
    const X = col + 16, width = PAGE.w - X - M;
    ops.push({ k: "text", x: PAGE.w - M, y: 284, text: c.dateLabel, size: 9, color: MUTED, align: "right" });
    ops.push({ k: "text", x: X, y: 120, text: "Reporte de contenido", size: 12, color: MUTED });
    const lines = wrapName(c.clientName, 30, width);
    lines.forEach((l, i) => ops.push({ k: "text", x: X, y: 135 + i * 11.5, text: l, size: 30, bold: true, color: c.ink }));
    const after = 135 + lines.length * 11.5;
    ops.push({ k: "rect", x: X, y: after - 4, w: 22, h: 2.2, fill: c.accent });
    ops.push({ k: "text", x: X, y: after + 8, text: cap(c.periodLabel), size: 12, color: c.ink });
    return ops;
  }

  if (c.template === "minimal") {
    const cx = PAGE.w / 2;
    ops.push({ k: "rect", x: 0, y: 0, w: PAGE.w, h: PAGE.h, fill: "#FFFFFF" }, ...pattern);
    if (c.showAgencyLogo) ops.push({ k: "logo", slot: "agency", x: cx - 20, y: 22, w: 40, h: 12, align: "center" });
    else ops.push({ k: "text", x: cx, y: 30, text: c.agencyName, size: 11, bold: true, color: c.ink, align: "center" });
    ops.push({ k: "logo", slot: "client", x: cx - 18, y: 78, w: 36, h: 36, align: "center" });
    ops.push({ k: "text", x: cx, y: 132, text: "REPORTE DE CONTENIDO", size: 9, color: MUTED, align: "center" });
    const lines = wrapName(c.clientName, 32, PAGE.w - 50);
    lines.forEach((l, i) => ops.push({ k: "text", x: cx, y: 148 + i * 12, text: l, size: 32, bold: true, color: c.ink, align: "center" }));
    const after = 148 + lines.length * 12;
    ops.push({ k: "rect", x: cx - 10, y: after - 4, w: 20, h: 1.6, fill: c.accent });
    ops.push({ k: "text", x: cx, y: after + 8, text: cap(c.periodLabel), size: 12, color: c.ink, align: "center" });
    const cw = (PAGE.w - M * 2) / Math.max(1, kpis.length);
    ops.push({ k: "line", x1: M, y1: 222, x2: PAGE.w - M, y2: 222, stroke: "#E2E5EE", width: 0.3 });
    kpis.forEach((k, i) => {
      const x = M + cw * i + cw / 2;
      ops.push({ k: "text", x, y: 236, text: k.value, size: 18, bold: true, color: c.primary, align: "center" });
      ops.push({ k: "text", x, y: 243, text: k.label, size: 7.5, color: MUTED, align: "center" });
    });
    ops.push({ k: "line", x1: M, y1: 252, x2: PAGE.w - M, y2: 252, stroke: "#E2E5EE", width: 0.3 });
    ops.push({ k: "text", x: cx, y: 284, text: `${c.dateLabel} · Preparado por ${c.agencyName}`, size: 8.5, color: MUTED, align: "center" });
    return ops;
  }

  // Clásica
  ops.push({ k: "rect", x: 0, y: 0, w: PAGE.w, h: PAGE.h, fill: "#FFFFFF" }, ...pattern);
  if (c.showAgencyLogo) ops.push({ k: "logo", slot: "agency", x: M, y: M, w: 40, h: 13 });
  else ops.push({ k: "text", x: M, y: M + 8, text: c.agencyName, size: 11, bold: true, color: c.ink });
  ops.push({ k: "text", x: PAGE.w - M, y: M + 8, text: c.dateLabel, size: 9, color: MUTED, align: "right" });
  ops.push({ k: "logo", slot: "client", x: M, y: 78, w: 34, h: 34 });
  ops.push({ k: "text", x: M, y: 130, text: "Reporte de contenido", size: 12, color: MUTED });
  const lines = wrapName(c.clientName, 34, PAGE.w - M * 2);
  lines.forEach((l, i) => ops.push({ k: "text", x: M, y: 145 + i * 13, text: l, size: 34, bold: true, color: c.ink }));
  const after = 145 + lines.length * 13;
  ops.push({ k: "rect", x: M, y: after - 4, w: 22, h: 2.2, fill: c.accent });
  ops.push({ k: "text", x: M, y: after + 8, text: cap(c.periodLabel), size: 13, color: c.ink });
  ops.push({ k: "rect", x: 0, y: 232, w: PAGE.w, h: PAGE.h - 232, fill: c.primary });
  ops.push({ k: "rect", x: 0, y: 232, w: PAGE.w, h: 2.4, fill: c.accent });
  kpis.forEach((k, i) => {
    const x = M + ((PAGE.w - M * 2) / kpis.length) * i;
    ops.push({ k: "text", x, y: 252, text: k.label, size: 8, color: c.onPrimary, caps: true });
    ops.push({ k: "text", x, y: 263, text: k.value, size: 20, bold: true, color: c.onPrimary });
  });
  ops.push({ k: "text", x: M, y: 284, text: `Preparado por ${c.agencyName}`, size: 8.5, color: c.onPrimary });
  return ops;
}

/** ¿Sobre qué fondo queda el logo de la agencia en esta plantilla? (para elegir un isotipo claro u oscuro). */
export const agencyLogoOnColor = (template: CoverTemplate) => template === "color" || template === "dividida";

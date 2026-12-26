import type { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import type {
  BlockContent,
  List,
  ListItem,
  PhrasingContent,
  Root,
  RootContent,
  Table,
  TableCell,
} from "mdast";
import { parseKbMarkdown } from "@/src/lib/kb-pdf-markdown";
import { KB_CALLOUTS, readKbCallout } from "@/src/lib/kb-callout";
import { kbImageId } from "@/src/lib/kb-image";
import { getPdfMetrics, type PdfThemeMetrics } from "@/src/lib/kb-pdf-theme-metrics";
import type { KbMarkdownThemeTokens } from "@/src/lib/kb-markdown-themes";
import { readKbVisual, type KbVisual } from "@/src/lib/kb-visual";
import { kbInk, kbScene, type KbInk, type KbShape } from "@/src/lib/kb-visual-scene";

export const PDF_MARGIN_MM = 20;
/** Tamaño carta. */
export const PDF_PAGE_WIDTH_MM = 215.9;
export const PDF_PAGE_HEIGHT_MM = 279.4;
export const PDF_CONTENT_WIDTH_MM = PDF_PAGE_WIDTH_MM - PDF_MARGIN_MM * 2;

/** Imágenes ya cargadas, por la dirección que tienen en el texto. La que falta sale como texto. */
export type KbPdfImages = Map<string, { data: string; format: "PNG" | "JPEG"; width: number; height: number }>;

export type KbPdfVectorPage = {
  title: string;
  content: string;
};

type FontStyle = "normal" | "bold" | "italic" | "bolditalic";

type LayoutState = {
  y: number;
  marginTop: number;
  marginLeft: number;
  contentWidth: number;
  pageBottom: number;
  theme: KbMarkdownThemeTokens;
  metrics: PdfThemeMetrics;
  images: KbPdfImages;
  /** El Markdown de la página que se está dibujando. */
  source: string;
  /** Cambios de hoja: cuál se dejó y a qué altura. Los recuadros cierran ahí su marco. */
  breaks: { page: number; y: number }[];
};

type TextOpts = {
  textX?: number;
  textWidth?: number;
  marginAfterMm?: number;
  lineHeightMm?: number;
  fontSize?: number;
  style?: FontStyle;
  color?: string;
};

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const h = hex.replace("#", "");
  const full =
    h.length === 3
      ? h
          .split("")
          .map((c) => c + c)
          .join("")
      : h;
  const n = parseInt(full, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function createLayoutState(theme: KbMarkdownThemeTokens, images: KbPdfImages): LayoutState {
  return {
    y: PDF_MARGIN_MM,
    marginTop: PDF_MARGIN_MM,
    marginLeft: PDF_MARGIN_MM,
    contentWidth: PDF_CONTENT_WIDTH_MM,
    pageBottom: PDF_PAGE_HEIGHT_MM - PDF_MARGIN_MM,
    theme,
    metrics: getPdfMetrics(theme),
    images,
    source: "",
    breaks: [],
  };
}

function setTextColor(doc: jsPDF, hex: string) {
  const { r, g, b } = hexToRgb(hex);
  doc.setTextColor(r, g, b);
}

function setDrawColor(doc: jsPDF, hex: string) {
  const { r, g, b } = hexToRgb(hex);
  doc.setDrawColor(r, g, b);
}

function addPage(doc: jsPDF, state: LayoutState) {
  state.breaks.push({ page: doc.getCurrentPageInfo().pageNumber, y: state.y });
  doc.addPage();
  state.y = state.marginTop;
}

function ensureSpace(doc: jsPDF, state: LayoutState, neededMm: number) {
  if (state.y + neededMm > state.pageBottom) {
    addPage(doc, state);
  }
}

function phrasingToPlain(nodes: PhrasingContent[]): string {
  return nodes
    .map((node) => {
      if (node.type === "text") return node.value;
      if (node.type === "inlineCode") {
        const v = node.value;
        if (v.startsWith("icon:")) return `[${v.slice(5)}]`;
        return v;
      }
      if (node.type === "link") {
        const label = phrasingToPlain(node.children);
        return label ? `${label} (${node.url})` : node.url;
      }
      if (node.type === "image") {
        const alt = node.alt || "imagen";
        // La dirección de una imagen subida solo abre dentro del CRM: en el PDF no dice nada.
        return kbImageId(node.url) ? `[${alt}]` : `${alt} (${node.url})`;
      }
      if ("children" in node && Array.isArray(node.children)) {
        return phrasingToPlain(node.children as PhrasingContent[]);
      }
      return "";
    })
    .join("");
}

function drawLines(
  doc: jsPDF,
  state: LayoutState,
  text: string,
  opts: TextOpts = {}
) {
  const textX = opts.textX ?? state.marginLeft;
  const textWidth = opts.textWidth ?? state.contentWidth;
  const fontSize = opts.fontSize ?? state.metrics.bodyFontPt;
  const lh = opts.lineHeightMm ?? state.metrics.bodyLineHeightMm;
  const style = opts.style ?? "normal";
  const color = opts.color ?? state.theme.text;
  const family = style === "normal" || style === "bold" || style === "italic" || style === "bolditalic"
    ? "helvetica"
    : "helvetica";

  doc.setFontSize(fontSize);
  doc.setFont(family, style);
  setTextColor(doc, color);

  const paragraphs = text.split("\n");
  for (const para of paragraphs) {
    const lines = doc.splitTextToSize(para || " ", textWidth) as string[];
    for (const line of lines) {
      ensureSpace(doc, state, lh);
      doc.text(line, textX, state.y);
      state.y += lh;
    }
  }

  if (opts.marginAfterMm) state.y += opts.marginAfterMm;
}

/** La imagen cargada de ese trozo: suelta, o como único contenido de un enlace. */
function imageIn(state: LayoutState, node: PhrasingContent) {
  const image = node.type === "link" && node.children.length === 1 ? node.children[0] : node;
  return image.type === "image" ? state.images.get(image.url) : undefined;
}

function drawImage(doc: jsPDF, state: LayoutState, image: NonNullable<ReturnType<typeof imageIn>>, opts: TextOpts) {
  const room = opts.textWidth ?? state.contentWidth;
  // 96 puntos por pulgada: su tamaño natural, sin pasar del ancho del texto ni del alto de una hoja.
  const natural = (image.width * 25.4) / 96;
  const scale = Math.min(1, room / natural, (state.pageBottom - state.marginTop) / ((image.height * 25.4) / 96));
  const width = natural * scale;
  const height = ((image.height * 25.4) / 96) * scale;
  ensureSpace(doc, state, height);
  // El texto se apoya en `y`; la imagen cuelga de su borde de arriba.
  const top = state.y === state.marginTop ? state.y : Math.max(state.marginTop, state.y - state.metrics.bodyLineHeightMm * 0.7);
  doc.addImage(image.data, image.format, opts.textX ?? state.marginLeft, top, width, height);
  state.y = top + height + state.metrics.bodyLineHeightMm + (opts.marginAfterMm ?? state.metrics.paragraphMbMm) * 0.5;
}

function drawParagraph(
  doc: jsPDF,
  state: LayoutState,
  nodes: PhrasingContent[],
  opts: TextOpts = {}
) {
  const at = nodes.findIndex((node) => imageIn(state, node));
  if (at >= 0) {
    drawParagraph(doc, state, nodes.slice(0, at), opts);
    drawImage(doc, state, imageIn(state, nodes[at])!, opts);
    return drawParagraph(doc, state, nodes.slice(at + 1), opts);
  }
  const plain = phrasingToPlain(nodes).trim();
  if (!plain) return;
  drawLines(doc, state, plain, {
    ...opts,
    marginAfterMm: opts.marginAfterMm ?? state.metrics.paragraphMbMm,
  });
}

function drawHeading(doc: jsPDF, state: LayoutState, text: string, depth: number) {
  const d = Math.min(4, Math.max(1, depth)) as 1 | 2 | 3 | 4;
  const fontSize = state.metrics.headingPt[depth as 1 | 2 | 3 | 4 | 5 | 6];
  state.y += state.metrics.headingMarginTopMm[d];
  drawLines(doc, state, text, {
    fontSize,
    style: "bold",
    lineHeightMm: fontSize * 0.352778 * 1.25,
    marginAfterMm: state.metrics.headingMarginBottomMm[d],
  });
}

function drawCodeBlock(doc: jsPDF, state: LayoutState, code: string) {
  const { metrics, theme } = state;
  const pad = metrics.codePadMm;
  const innerWidth = state.contentWidth - pad * 2;
  const lh = metrics.codeLineHeightMm;

  doc.setFont("courier", "normal");
  doc.setFontSize(metrics.codeFontPt);

  const wrappedLines: string[] = [];
  for (const raw of code.replace(/\n$/, "").split("\n")) {
    wrappedLines.push(...(doc.splitTextToSize(raw || " ", innerWidth) as string[]));
  }
  if (wrappedLines.length === 0) wrappedLines.push(" ");

  state.y += metrics.paragraphMbMm * 0.5;
  let idx = 0;

  while (idx < wrappedLines.length) {
    const available = state.pageBottom - state.y - pad * 2;
    const maxLines = Math.max(1, Math.floor(available / lh));
    const slice = wrappedLines.slice(idx, idx + maxLines);
    const blockH = slice.length * lh + pad * 2;

    ensureSpace(doc, state, blockH);
    const topY = state.y;

    const { r, g, b } = hexToRgb(theme.preBg);
    doc.setFillColor(r, g, b);
    doc.rect(state.marginLeft, topY, state.contentWidth, blockH, "F");
    setDrawColor(doc, theme.preBorder);
    doc.setLineWidth(0.3);
    doc.rect(state.marginLeft, topY, state.contentWidth, blockH);

    setTextColor(doc, theme.text);
    let cy = topY + pad + lh * 0.8;
    for (const line of slice) {
      doc.text(line, state.marginLeft + pad, cy);
      cy += lh;
    }

    state.y = topY + blockH;
    idx += slice.length;
  }

  state.y += metrics.paragraphMbMm * 0.5;
}

function drawBlockquote(doc: jsPDF, state: LayoutState, children: RootContent[]) {
  const { metrics, theme } = state;
  const textX = state.marginLeft + metrics.quoteIndentMm;
  const textWidth = state.contentWidth - metrics.quoteIndentMm;
  const barX = state.marginLeft + 2;
  const startY = state.y + metrics.paragraphMbMm * 0.25;

  state.y = startY;
  for (const child of children) {
    if (child.type === "definition") continue;
    renderBlock(doc, state, child as BlockContent, {
      textX,
      textWidth,
      style: "italic",
      color: "#333333",
      marginAfterMm: metrics.listItemGapMm,
    });
  }

  setDrawColor(doc, theme.quoteBar);
  doc.setLineWidth(metrics.quoteBarWidthMm);
  doc.line(barX, startY, barX, state.y);

  state.y += metrics.paragraphMbMm * 0.5;
}

/** Recuadro: su contenido con un marco alrededor. Si pasa de hoja, el marco sigue en la siguiente. */
function drawCallout(doc: jsPDF, state: LayoutState, { kind, children }: NonNullable<ReturnType<typeof readKbCallout>>) {
  const { metrics } = state;
  const pad = 5;
  const { label, color } = KB_CALLOUTS[kind];
  // Recuadros dentro de recuadros: cuando ya no queda sitio, lo de dentro sale sin otro marco.
  if (state.contentWidth < 80) return children.forEach((child) => child.type !== "definition" && renderBlock(doc, state, child, {}));
  const { marginLeft, contentWidth, pageBottom } = state;
  // El texto se apoya en `y`; el marco empieza una línea más arriba.
  const rise = metrics.bodyLineHeightMm * 0.72;
  state.y += metrics.paragraphMbMm * 0.25;
  ensureSpace(doc, state, metrics.bodyLineHeightMm * 2 + pad * 2);
  let first = doc.getCurrentPageInfo().pageNumber;
  const nextTop = state.marginTop - rise - 3;
  let top = state.y - rise;
  Object.assign(state, { y: state.y + pad, marginLeft: marginLeft + pad, contentWidth: contentWidth - pad * 2, pageBottom: pageBottom - pad });
  if (kind !== "NOTE") drawLines(doc, state, label, { style: "bold", marginAfterMm: 0.5 });
  children.forEach((child, i) => {
    if (child.type === "definition") return;
    renderBlock(doc, state, child, child.type === "paragraph" ? { marginAfterMm: i === children.length - 1 ? 0 : metrics.paragraphMbMm * 0.6 } : {});
  });
  Object.assign(state, { marginLeft, contentWidth, pageBottom });

  const leftAt = (page: number) => state.breaks.findLast((one) => one.page === page)?.y;
  // Lo primero no cupo y se fue entero a la hoja siguiente: el recuadro empieza allí.
  if ((leftAt(first) ?? Infinity) <= top + rise + pad + metrics.paragraphMbMm) {
    first++;
    top = nextTop;
  }
  const last = doc.getCurrentPageInfo().pageNumber;
  const bottom = state.y - rise + pad;
  for (let page = first; page <= last; page++) {
    doc.setPage(page);
    // Cada hoja lleva su propio color y grosor.
    setDrawColor(doc, color);
    doc.setLineWidth(0.4);
    const from = page === first ? top : nextTop;
    const to = page === last ? bottom : Math.min(pageBottom, (leftAt(page) ?? Infinity) - rise + pad);
    doc.roundedRect(marginLeft, from, contentWidth, to - from, 2, 2, "S");
  }
  doc.setPage(last);
  state.y = bottom + rise + metrics.paragraphMbMm;
}

/** Un trozo del dibujo, entre dos alturas, en el sitio que toca de la hoja. */
function drawShapes(doc: jsPDF, shapes: KbShape[], ink: (ink: KbInk) => string, left: number, top: number, scale: number) {
  const X = (x: number) => left + x * scale;
  const Y = (y: number) => top + y * scale;
  /** Prepara los colores y dice cómo se pinta: relleno, trazo o los dos. */
  const style = (fill?: KbInk, stroke?: KbInk, width = 1.25): "F" | "S" | "FD" => {
    if (fill !== undefined) {
      const { r, g, b } = hexToRgb(ink(fill));
      doc.setFillColor(r, g, b);
    }
    if (stroke !== undefined) {
      setDrawColor(doc, ink(stroke));
      doc.setLineWidth(width * scale);
    }
    return fill === undefined ? "S" : stroke === undefined ? "F" : "FD";
  };
  doc.setLineJoin("round");
  doc.setLineCap("round");
  for (const shape of shapes) {
    if (shape.kind === "text") {
      doc.setFont("helvetica", shape.bold ? "bold" : "normal");
      // De milímetros a puntos.
      doc.setFontSize((shape.size * scale) / 0.352778);
      setTextColor(doc, ink("text"));
      doc.text(shape.text, X(shape.x), Y(shape.y), { align: shape.anchor === "start" ? "left" : shape.anchor === "end" ? "right" : "center" });
    } else if (shape.kind === "rect") {
      const r = Math.min(shape.r, shape.h / 2, shape.w / 2) * scale;
      doc.roundedRect(X(shape.x), Y(shape.y), shape.w * scale, shape.h * scale, r, r, style(shape.fill, shape.stroke));
    } else if (shape.kind === "circle") {
      doc.circle(X(shape.x), Y(shape.y), shape.r * scale, style(shape.fill, shape.stroke, 2));
    } else {
      const [[x, y], ...rest] = shape.points;
      let [px, py] = [x, y];
      const steps = rest.map(([nx, ny]) => {
        const step = [(nx - px) * scale, (ny - py) * scale];
        [px, py] = [nx, ny];
        return step;
      });
      doc.lines(steps, X(x), Y(y), [1, 1], style(shape.fill, shape.stroke, shape.width), Boolean(shape.closed));
    }
  }
  doc.setLineJoin("miter");
  doc.setLineCap("butt");
}

function drawVisual(doc: jsPDF, state: LayoutState, visual: KbVisual, opts: TextOpts) {
  const { metrics } = state;
  const left = opts.textX ?? state.marginLeft;
  const room = opts.textWidth ?? state.contentWidth;
  const MM = 25.4 / 96;
  const scene = kbScene(visual, room / MM);
  const scale = Math.min(MM, room / scene.width);
  const ink = kbInk(state.theme, KB_CALLOUTS.NOTE.color);
  const page = state.pageBottom - state.marginTop;
  const title = visual.kind === "chart" ? visual.title : "";
  const rise = metrics.bodyLineHeightMm * 0.72;

  state.y += metrics.paragraphMbMm * 0.25;
  // Entero en una hoja si cabe; si no, se corta entre barras o entre pasos.
  const titleLines = title ? (doc.setFont("helvetica", "bold").setFontSize(metrics.bodyFontPt).splitTextToSize(title, room) as string[]).length : 0;
  const whole = scene.height * scale + titleLines * metrics.bodyLineHeightMm + 2;
  if (whole <= page) ensureSpace(doc, state, whole);
  else ensureSpace(doc, state, 50);
  if (title) drawLines(doc, state, title, { textX: left, textWidth: room, style: "bold", marginAfterMm: 2 });

  let from = 0;
  let top = state.y - rise;
  while (from < scene.height) {
    const fits = from + (state.pageBottom - top) / scale;
    const cut = fits >= scene.height ? scene.height : scene.breaks.findLast((at) => at > from && at <= fits);
    if (cut === undefined && top > state.marginTop) {
      if (from > 0) state.y = top + rise;
      addPage(doc, state);
      top = state.y;
      continue;
    }
    // Una sola pieza más alta que la hoja: no hay por dónde cortar y se encoge.
    const until = cut ?? scene.breaks.find((at) => at > from) ?? scene.height;
    const shrunk = cut === undefined ? Math.min(scale, (state.pageBottom - top) / (until - from)) : scale;
    const cropped = from > 0 || until < scene.height;
    if (cropped) {
      doc.saveGraphicsState();
      doc.rect(left - 1, top - (from ? 0 : 1), room + 2, (until - from) * shrunk + (from ? 0 : 1), null as unknown as string);
      doc.clip();
      doc.discardPath();
    }
    drawShapes(doc, scene.shapes, ink, left, top - from * shrunk, shrunk);
    if (cropped) doc.restoreGraphicsState();
    top += (until - from) * shrunk;
    from = until;
    if (from < scene.height) {
      state.y = top + rise;
      addPage(doc, state);
      top = state.y;
    }
  }
  state.y = top + rise + metrics.paragraphMbMm;
}

function drawHr(doc: jsPDF, state: LayoutState) {
  state.y += state.metrics.hrMarginMm * 0.5;
  ensureSpace(doc, state, 2);
  setDrawColor(doc, "#DDDDDD");
  doc.setLineWidth(0.4);
  doc.line(state.marginLeft, state.y, state.marginLeft + state.contentWidth, state.y);
  state.y += state.metrics.hrMarginMm * 0.5;
}

/** Una celda es solo texto: una imagen sale con su descripción. */
const cellToText = (cell: TableCell): string => phrasingToPlain(cell.children);

function drawTable(doc: jsPDF, state: LayoutState, table: Table) {
  const rows = table.children.map((row) => row.children.map(cellToText));
  if (rows.length === 0) return;

  state.y += state.metrics.paragraphMbMm * 0.5;
  ensureSpace(doc, state, 14);

  autoTable(doc, {
    startY: state.y,
    margin: { top: state.marginTop, bottom: PDF_PAGE_HEIGHT_MM - state.pageBottom, left: state.marginLeft, right: PDF_PAGE_WIDTH_MM - state.marginLeft - state.contentWidth },
    tableWidth: state.contentWidth,
    head: [rows[0]],
    body: rows.slice(1),
    theme: "plain",
    styles: {
      font: "helvetica",
      fontSize: 10,
      textColor: state.theme.text,
      cellPadding: 2.5,
      overflow: "linebreak",
    },
    headStyles: {
      fillColor: state.theme.tableHead,
      textColor: state.theme.text,
      fontStyle: "bold",
    },
    bodyStyles: {
      fillColor: "#FFFFFF",
      lineColor: "#DDDDDD",
      lineWidth: 0.2,
    },
  });

  const finalY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY;
  state.y = (finalY ?? state.y) + state.metrics.paragraphMbMm;
}

function listPrefix(item: ListItem, ordered: boolean, index: number): string {
  if (item.checked != null) return item.checked ? "[x]" : "[ ]";
  if (ordered) return `${index}.`;
  return "•";
}

function drawListItemText(
  doc: jsPDF,
  state: LayoutState,
  prefix: string,
  text: string,
  depth: number
) {
  const { metrics } = state;
  const baseX = state.marginLeft + depth * metrics.listIndentMm;
  const textX = baseX + metrics.listHangingIndentMm;
  const textWidth = state.contentWidth - (textX - state.marginLeft);
  const lh = metrics.bodyLineHeightMm;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(metrics.bodyFontPt);
  setTextColor(doc, state.theme.text);

  const lines = doc.splitTextToSize(text || " ", textWidth) as string[];
  if (lines.length === 0) lines.push(" ");

  ensureSpace(doc, state, lh * lines.length);
  doc.text(prefix, baseX, state.y);

  for (let i = 0; i < lines.length; i++) {
    if (i > 0) {
      ensureSpace(doc, state, lh);
    }
    doc.text(lines[i], textX, state.y);
    state.y += lh;
  }

  state.y += metrics.listItemGapMm;
}

function renderListItem(
  doc: jsPDF,
  state: LayoutState,
  item: ListItem,
  ordered: boolean,
  index: number,
  depth: number
) {
  const paragraphs = item.children.filter((c) => c.type === "paragraph");
  const other = item.children.filter((c) => c.type !== "paragraph" && c.type !== "list");

  if (paragraphs.length > 0) {
    const [first, ...rest] = paragraphs;
    const inline = first.type === "paragraph" ? first.children : [];
    const pictures = inline.filter((node) => imageIn(state, node));
    drawListItemText(doc, state, listPrefix(item, ordered, index), phrasingToPlain(inline.filter((node) => !pictures.includes(node))), depth);

    for (const p of [...(pictures.length ? [{ type: "paragraph" as const, children: pictures }] : []), ...rest]) {
      if (p.type !== "paragraph") continue;
      drawParagraph(doc, state, p.children, {
        textX: state.marginLeft + depth * state.metrics.listIndentMm + state.metrics.listHangingIndentMm,
        textWidth:
          state.contentWidth -
          (depth * state.metrics.listIndentMm + state.metrics.listHangingIndentMm),
        marginAfterMm: state.metrics.listItemGapMm,
      });
    }
  } else if (other.length === 0) {
    drawListItemText(doc, state, listPrefix(item, ordered, index), "", depth);
  }

  for (const child of item.children) {
    if (child.type === "list") {
      renderList(doc, state, child, depth + 1);
    } else if (child.type !== "paragraph") {
      renderBlock(doc, state, child as BlockContent, {
        textX: state.marginLeft + depth * state.metrics.listIndentMm + state.metrics.listHangingIndentMm,
        textWidth:
          state.contentWidth -
          (depth * state.metrics.listIndentMm + state.metrics.listHangingIndentMm),
      });
    }
  }
}

function renderList(doc: jsPDF, state: LayoutState, list: List, depth: number) {
  let index = list.start ?? 1;
  state.y += state.metrics.listItemGapMm;

  for (const item of list.children) {
    renderListItem(doc, state, item, list.ordered ?? false, index, depth);
    if (list.ordered) index += 1;
  }

  state.y += state.metrics.listItemGapMm;
}

function renderBlock(
  doc: jsPDF,
  state: LayoutState,
  node: RootContent | BlockContent,
  opts: TextOpts = {}
) {
  switch (node.type) {
    case "heading":
      drawHeading(doc, state, phrasingToPlain(node.children), node.depth);
      break;
    case "paragraph":
      drawParagraph(doc, state, node.children, opts);
      break;
    case "code": {
      const visual = readKbVisual(node.lang, node.value);
      if (visual) drawVisual(doc, state, visual, opts);
      else drawCodeBlock(doc, state, node.value);
      break;
    }
    case "blockquote": {
      const callout = readKbCallout(node, state.source);
      if (callout) drawCallout(doc, state, callout);
      else drawBlockquote(doc, state, node.children);
      break;
    }
    case "thematicBreak":
      drawHr(doc, state);
      break;
    case "list":
      renderList(doc, state, node, 0);
      break;
    case "table":
      drawTable(doc, state, node);
      break;
    case "html":
      drawLines(doc, state, node.value, {
        ...opts,
        fontSize: state.metrics.codeFontPt,
        style: "normal",
      });
      break;
    default:
      break;
  }
}

function drawDocumentTitle(doc: jsPDF, state: LayoutState, title: string) {
  const { metrics, theme } = state;
  drawLines(doc, state, title || "Sin título", {
    fontSize: metrics.titlePt,
    style: "bold",
    lineHeightMm: metrics.titlePt * 0.352778 * 1.2,
    marginAfterMm: 2,
  });

  setDrawColor(doc, "#DDDDDD");
  doc.setLineWidth(0.35);
  doc.line(state.marginLeft, state.y, state.marginLeft + state.contentWidth, state.y);
  state.y += metrics.titleMarginBottomMm;
}

function renderMarkdownRoot(doc: jsPDF, state: LayoutState, root: Root) {
  for (const node of root.children) {
    renderBlock(doc, state, node);
  }
}

export function renderVectorPagesToPdf(
  doc: jsPDF,
  pages: KbPdfVectorPage[],
  theme: KbMarkdownThemeTokens,
  images: KbPdfImages = new Map()
) {
  const state = createLayoutState(theme, images);

  for (let i = 0; i < pages.length; i++) {
    const page = pages[i];
    if (i > 0) {
      addPage(doc, state);
      state.y += 4;
    }

    drawDocumentTitle(doc, state, page.title);
    const body = page.content.trim();
    if (body) {
      state.source = body;
      renderMarkdownRoot(doc, state, parseKbMarkdown(body));
    } else {
      drawLines(doc, state, "(Sin contenido)", {
        style: "italic",
        color: "#666666",
        marginAfterMm: state.metrics.paragraphMbMm,
      });
    }
  }
}

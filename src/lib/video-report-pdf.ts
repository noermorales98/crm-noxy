// Reporte de contenido en PDF para el cliente: portada con logos y paleta, resumen, cifras, gráficos, publicaciones
// destacadas con su portada, ideas y un glosario. Se arma en el navegador con jsPDF (A4, milímetros).
// @ts-expect-error Node runner requires an explicit extension.
import { pdfText } from "./social/metrics-report.ts";
// @ts-expect-error Node runner requires an explicit extension.
import { hexToRgb, initials, patternHex, textOn, tint, type Branding } from "./report-branding.ts";
// @ts-expect-error Node runner requires an explicit extension.
import { coverOps, type Op } from "./report-cover.ts";

export type PdfImage = { data: string; w: number; h: number; format: "PNG" | "JPEG" };
export type ReportPdfInput = {
  branding: Branding;
  agencyLogo: PdfImage | null;
  clientLogo: PdfImage | null;
  clientName: string;
  periodLabel: string;
  generatedAt: Date;
  kpis: { label: string; value: string; note?: string }[];
  summary: string;
  ideas: string[];
  timeline: { label: string; views: number }[];
  platforms: { label: string; value: number; color: string }[];
  types: { label: string; network: string; posts: number; avg: number | null }[];
  top: { title: string; platform: string; date: string; views: string; engagement: string; color: string; image: PdfImage | null }[];
  sections: { summary: boolean; ideas: boolean; top: boolean };
};

type RGB = [number, number, number];
const INK: RGB = [11, 11, 24];
const GREY: RGB = [107, 113, 132];
const LINE: RGB = [226, 229, 238];
const PAGE_W = 210, PAGE_H = 297, M = 18, W = PAGE_W - M * 2;
/** 1.234 → «1.2 mil», 2.500.000 → «2.5 M»: abreviado y en español. */
export const compact = (n: number) => n >= 1e6 ? `${(n / 1e6).toLocaleString("es-MX", { maximumFractionDigits: 1 })} M` : n >= 1e3 ? `${(n / 1e3).toLocaleString("es-MX", { maximumFractionDigits: 1 })} mil` : n.toLocaleString("es-MX");

export function reportFileName(clientName: string, generatedAt: Date) {
  const slug = clientName.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "cliente";
  return `reporte-contenido-${slug}-${generatedAt.toISOString().slice(0, 10)}.pdf`;
}

/** Medidas de una imagen encajada en una caja sin deformarla. */
export function fit(img: { w: number; h: number }, boxW: number, boxH: number) {
  const s = Math.min(boxW / img.w, boxH / img.h);
  return { w: img.w * s, h: img.h * s };
}

type Doc = InstanceType<typeof import("jspdf").jsPDF>;

/** Dibuja las formas de la portada. La opacidad usa el estado gráfico de PDF (transparencia real, no mezcla). */
export function drawOps(doc: Doc, ops: Op[], logos: { agency: PdfImage | null; client: PdfImage | null; clientName: string; accent: string }) {
  const withOpacity = (opacity: number | undefined, draw: () => void) => {
    if (opacity == null || opacity >= 1) { draw(); return; }
    doc.saveGraphicsState();
    const GState = (doc as unknown as { GState: new (o: Record<string, number>) => unknown }).GState;
    doc.setGState(new GState({ opacity, "stroke-opacity": opacity }) as Parameters<Doc["setGState"]>[0]);
    draw();
    doc.restoreGraphicsState();
  };
  for (const o of ops) {
    if (o.k === "rect") withOpacity(o.opacity, () => {
      doc.setFillColor(...hexToRgb(o.fill));
      if (o.r) doc.roundedRect(o.x, o.y, o.w, o.h, o.r, o.r, "F"); else doc.rect(o.x, o.y, o.w, o.h, "F");
    });
    else if (o.k === "circle") withOpacity(o.opacity, () => {
      if (o.fill) doc.setFillColor(...hexToRgb(o.fill)).circle(o.cx, o.cy, o.r, "F");
      if (o.stroke) doc.setDrawColor(...hexToRgb(o.stroke)).setLineWidth(o.width ?? 0.5).circle(o.cx, o.cy, o.r, "S");
    });
    else if (o.k === "poly") withOpacity(o.opacity, () => {
      const [x0, y0] = o.pts[0];
      const deltas = o.pts.slice(1).map(([x, y], i) => [x - o.pts[i][0], y - o.pts[i][1]]);
      doc.setFillColor(...hexToRgb(o.fill)).lines(deltas, x0, y0, [1, 1], "F", true);
    });
    else if (o.k === "line") withOpacity(o.opacity, () => {
      doc.setDrawColor(...hexToRgb(o.stroke)).setLineWidth(o.width).line(o.x1, o.y1, o.x2, o.y2);
    });
    else if (o.k === "text") {
      doc.setFont("helvetica", o.bold ? "bold" : "normal").setFontSize(o.size).setTextColor(...hexToRgb(o.color));
      const text = pdfText(o.caps ? o.text.toUpperCase() : o.text);
      doc.text(text, o.x, o.y, { align: o.align ?? "left" });
    }
    else if (o.k === "logo") {
      const img = o.slot === "agency" ? logos.agency : logos.client;
      if (img) {
        const f = fit(img, o.w, o.h);
        const x = o.align === "center" ? o.x + (o.w - f.w) / 2 : o.x;
        doc.addImage(img.data, img.format, x, o.y + (o.h - f.h) / 2, f.w, f.h);
      } else if (o.slot === "client") {
        // Sin imagen preparada (p. ej. fuera del navegador): iniciales en un círculo del color de acento.
        const r = Math.min(o.w, o.h) / 2;
        doc.setFillColor(...hexToRgb(logos.accent)).circle(o.x + o.w / 2, o.y + o.h / 2, r, "F");
        doc.setFont("helvetica", "bold").setFontSize(r * 2.2).setTextColor(...hexToRgb(textOn(logos.accent)))
          .text(initials(logos.clientName), o.x + o.w / 2, o.y + o.h / 2 + r * 0.28, { align: "center" });
      }
    }
  }
}

export async function buildVideoReportPdf(input: ReportPdfInput) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const P = hexToRgb(input.branding.primary);
  const A = hexToRgb(input.branding.accent);
  const onP = hexToRgb(textOn(input.branding.primary));
  const onA = hexToRgb(textOn(input.branding.accent));
  const soft = tint(input.branding.primary, 0.92);
  const t = (s: string) => pdfText(s);
  let y = M;

  const heading = (title: string, sub?: string) => {
    if (y + 30 > PAGE_H - 20) { doc.addPage(); y = M + 6; }
    doc.setFillColor(...A).roundedRect(M, y - 4.2, 1.6, 6, 0.8, 0.8, "F");
    doc.setFont("helvetica", "bold").setFontSize(15).setTextColor(...INK).text(t(title), M + 5, y);
    y += 5;
    if (sub) { doc.setFont("helvetica", "normal").setFontSize(9.5).setTextColor(...GREY).text(t(sub), M + 5, y); y += 5; }
    y += 4;
  };
  const ensure = (h: number) => { if (y + h > PAGE_H - 20) { doc.addPage(); y = M + 6; } };
  const paragraph = (text: string, size = 11, color: RGB = INK, width = W) => {
    doc.setFont("helvetica", "normal").setFontSize(size).setTextColor(...color);
    const lines = doc.splitTextToSize(t(text), width) as string[];
    for (const line of lines) { ensure(6); doc.text(line, M, y); y += size * 0.5; }
    y += 2;
  };

  // ── Portada (misma lista de formas que la vista previa) ─────────────────
  const ops: Op[] = coverOps({
    template: input.branding.template, pattern: input.branding.pattern, patternColor: patternHex(input.branding), patternOpacity: input.branding.patternOpacity,
    primary: input.branding.primary, accent: input.branding.accent, ink: input.branding.ink, onPrimary: textOn(input.branding.primary),
    agencyName: input.branding.agencyName, showAgencyLogo: !!input.agencyLogo, clientName: input.clientName, periodLabel: input.periodLabel,
    dateLabel: input.generatedAt.toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" }),
    kpis: input.kpis.slice(0, 4).map((k) => ({ label: k.label, value: k.value })),
  });
  drawOps(doc, ops, { agency: input.agencyLogo, client: input.clientLogo, clientName: input.clientName, accent: input.branding.accent });

  // ── Resumen ─────────────────────────────────────────────────────────────
  doc.addPage();
  y = M + 6;
  heading("Así fue el periodo", t(input.periodLabel));
  const cardW = (W - 3 * 4) / 4;
  input.kpis.slice(0, 4).forEach((k, i) => {
    const x = M + i * (cardW + 4);
    doc.setFillColor(...soft).roundedRect(x, y, cardW, 24, 2.5, 2.5, "F");
    doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(...GREY).text(t(k.label), x + 4, y + 6.5);
    doc.setFont("helvetica", "bold").setFontSize(16).setTextColor(...INK).text(t(k.value), x + 4, y + 15);
    if (k.note) doc.setFont("helvetica", "normal").setFontSize(7.5).setTextColor(...P).text(t(k.note), x + 4, y + 20.5);
  });
  y += 32;
  if (input.sections.summary && input.summary.trim()) {
    doc.setFont("helvetica", "bold").setFontSize(11).setTextColor(...INK).text("En pocas palabras", M, y + 3);
    y += 9;
    paragraph(input.summary, 11, INK);
    y += 2;
  }

  // Vistas en el tiempo: columnas.
  const series = input.timeline.filter((p) => p.views >= 0);
  if (series.some((p) => p.views > 0)) {
    ensure(70);
    heading("Vistas a lo largo del tiempo", "Veces que se vieron los videos, según el día o la semana de publicación.");
    const h = 46, max = Math.max(...series.map((p) => p.views)) || 1;
    const gap = 1.2, bw = Math.max(0.8, (W - gap * (series.length - 1)) / series.length);
    doc.setDrawColor(...LINE).setLineWidth(0.2).line(M, y + h, M + W, y + h);
    const best = series.findIndex((p) => p.views === max);
    series.forEach((p, i) => {
      const bh = (p.views / max) * h;
      const x = M + i * (bw + gap);
      doc.setFillColor(...(i === best ? P : tint(input.branding.primary, 0.6))).rect(x, y + h - bh, bw, Math.max(bh, 0.3), "F");
    });
    doc.setFont("helvetica", "bold").setFontSize(8).setTextColor(...INK).text(compact(max), M + best * (bw + gap) + bw / 2, y + h - (h) - 1.5, { align: "center" });
    doc.setFont("helvetica", "normal").setFontSize(7.5).setTextColor(...GREY);
    doc.text(t(series[0].label), M, y + h + 5);
    doc.text(t(series[series.length - 1].label), M + W, y + h + 5, { align: "right" });
    y += h + 13;
  }

  // Plataformas: barras horizontales con el color de cada red.
  const plats = input.platforms.filter((p) => p.value > 0);
  if (plats.length) {
    ensure(18 + plats.length * 9);
    heading("¿Dónde se ven más?", "Reparto de las vistas por red social.");
    const total = plats.reduce((s, p) => s + p.value, 0);
    const max = Math.max(...plats.map((p) => p.value));
    for (const p of plats) {
      doc.setFont("helvetica", "normal").setFontSize(10).setTextColor(...INK).text(t(p.label), M, y + 3.5);
      doc.setFillColor(...LINE).roundedRect(M + 32, y, W - 32 - 36, 4.5, 2.2, 2.2, "F");
      doc.setFillColor(...hexToRgb(p.color)).roundedRect(M + 32, y, Math.max(3, ((W - 32 - 36) * p.value) / max), 4.5, 2.2, 2.2, "F");
      doc.setFont("helvetica", "bold").text(`${compact(p.value)}  ·  ${Math.round((100 * p.value) / total)} %`, M + W, y + 3.5, { align: "right" });
      y += 9;
    }
    y += 4;
  }

  // Tipos de publicación (de las redes medidas).
  if (input.types.length) {
    ensure(18 + input.types.length * 8);
    heading("¿Qué tipo de publicación funciona mejor?", "Vistas medias por publicación de cada tipo.");
    const max = Math.max(1, ...input.types.map((r) => r.avg ?? 0));
    for (const r of input.types) {
      doc.setFont("helvetica", "bold").setFontSize(10).setTextColor(...INK).text(t(r.label), M, y + 3.5);
      doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(...GREY).text(t(`${r.network} · ${r.posts} ${r.posts === 1 ? "publicación" : "publicaciones"}`), M, y + 7.5);
      doc.setFillColor(...LINE).roundedRect(M + 58, y + 1, W - 58 - 30, 4, 2, 2, "F");
      doc.setFillColor(...P).roundedRect(M + 58, y + 1, Math.max(3, ((W - 58 - 30) * (r.avg ?? 0)) / max), 4, 2, 2, "F");
      doc.setFont("helvetica", "bold").setFontSize(10).setTextColor(...INK).text(r.avg == null ? "-" : compact(r.avg), M + W, y + 4.5, { align: "right" });
      y += 11;
    }
    y += 2;
  }

  // ── Publicaciones destacadas ───────────────────────────────────────────
  if (input.sections.top && input.top.length) {
    doc.addPage();
    y = M + 6;
    heading("Publicaciones destacadas", "Las que más compartieron o guardaron en el periodo.");
    const cols = 3, gap = 6, cw = (W - gap * (cols - 1)) / cols, imgH = cw * 1.2, ch = imgH + 26;
    input.top.slice(0, 6).forEach((p, i) => {
      const col = i % cols, row = Math.floor(i / cols);
      const x = M + col * (cw + gap), yy = y + row * (ch + 8);
      doc.setFillColor(...tint(p.color, 0.9)).roundedRect(x, yy, cw, imgH, 2.5, 2.5, "F");
      if (p.image) {
        // Recorte tipo «cover»: la imagen llega ya recortada a la proporción de la tarjeta.
        doc.addImage(p.image.data, p.image.format, x, yy, cw, imgH);
      } else {
        doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(...GREY).text("Sin portada", x + cw / 2, yy + imgH / 2, { align: "center" });
      }
      doc.setFillColor(...A).roundedRect(x + 3, yy + 3, 7, 7, 3.5, 3.5, "F");
      doc.setFont("helvetica", "bold").setFontSize(8).setTextColor(...onA).text(String(i + 1), x + 6.5, yy + 7.9, { align: "center" });
      doc.setFillColor(...hexToRgb(p.color)).circle(x + 1.3, yy + imgH + 5.2, 1.3, "F");
      doc.setFont("helvetica", "normal").setFontSize(7.5).setTextColor(...GREY).text(t(`${p.platform} · ${p.date}`), x + 4, yy + imgH + 6);
      doc.setFont("helvetica", "bold").setFontSize(9).setTextColor(...INK);
      (doc.splitTextToSize(t(p.title), cw) as string[]).slice(0, 2).forEach((l, li) => doc.text(l, x, yy + imgH + 11.5 + li * 4));
      doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(...P).text(t(`${p.views} vistas · ${p.engagement} interacción`), x, yy + imgH + 23);
    });
    y += Math.ceil(Math.min(6, input.top.length) / cols) * (ch + 8);
  }

  // ── Ideas ───────────────────────────────────────────────────────────────
  if (input.sections.ideas && input.ideas.length) {
    doc.addPage();
    y = M + 6;
    heading("Ideas para el próximo periodo", "Sugerencias a partir de lo que mejor funcionó.");
    input.ideas.forEach((idea, i) => {
      doc.setFont("helvetica", "normal").setFontSize(11);
      const lines = doc.splitTextToSize(t(idea), W - 22) as string[];
      const h = Math.max(16, lines.length * 5.4 + 9);
      ensure(h + 4);
      doc.setFillColor(...soft).roundedRect(M, y, W, h, 3, 3, "F");
      doc.setFillColor(...P).circle(M + 8, y + h / 2, 4.2, "F");
      doc.setFont("helvetica", "bold").setFontSize(10).setTextColor(...onP).text(String(i + 1), M + 8, y + h / 2 + 1.4, { align: "center" });
      doc.setFont("helvetica", "normal").setFontSize(11).setTextColor(...INK);
      lines.forEach((l, li) => doc.text(l, M + 17, y + (h - lines.length * 5.4) / 2 + 4 + li * 5.4));
      y += h + 4;
    });
  }

  // Glosario: para que el cliente entienda cada cifra.
  ensure(52);
  y += 4;
  doc.setFont("helvetica", "bold").setFontSize(10).setTextColor(...INK).text("Cómo leer este reporte", M, y);
  y += 6;
  const glossary = [
    ["Vistas", "Veces que se vieron las publicaciones. Una misma persona puede sumar varias."],
    ["Personas alcanzadas", "Cuentas distintas que vieron al menos una publicación."],
    ["Tasa de interacción", "De cada 100 personas alcanzadas, cuántas compartieron o guardaron. Más alta = el contenido engancha más."],
    ["Compartidos y guardados", "Las señales más fuertes de interés: alguien lo envió a otra persona o lo guardó para después."],
  ];
  for (const [k, v] of glossary) {
    doc.setFont("helvetica", "bold").setFontSize(8.5).setTextColor(...INK).text(t(k), M, y);
    doc.setFont("helvetica", "normal").setTextColor(...GREY);
    const lines = doc.splitTextToSize(t(v), W - 42) as string[];
    lines.forEach((l, li) => doc.text(l, M + 42, y + li * 4));
    y += Math.max(1, lines.length) * 4 + 2.5;
  }

  // Pie en todas las páginas menos la portada.
  const pages = doc.getNumberOfPages();
  for (let i = 2; i <= pages; i++) {
    doc.setPage(i);
    doc.setDrawColor(...LINE).setLineWidth(0.2).line(M, PAGE_H - 13, PAGE_W - M, PAGE_H - 13);
    doc.setFont("helvetica", "normal").setFontSize(7.5).setTextColor(...GREY);
    doc.text(t(`${input.branding.agencyName} · ${input.clientName}`), M, PAGE_H - 8.5);
    doc.text(`${i - 1} / ${pages - 1}`, PAGE_W - M, PAGE_H - 8.5, { align: "right" });
  }
  return doc;
}

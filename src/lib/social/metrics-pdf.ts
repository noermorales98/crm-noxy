import { pdfFileName, pdfText, type Report } from "./metrics-report";
export { pdfFileName };
import { lineGeometry, type Box } from "./chart-geometry";
import { mediaTypeLabel } from "./ui-rules";

// PDF del reporte de redes. Se arma en el navegador con jsPDF; los gráficos se dibujan con los mismos cálculos que la pantalla.
const LABEL: Record<string, string> = { INSTAGRAM: "Instagram", FACEBOOK: "Facebook", REACH: "Alcance" };
const INK: [number, number, number] = [53, 69, 214]; // --color-action-primary
const GREY: [number, number, number] = [85, 91, 110];
const TEXT: [number, number, number] = [11, 11, 24];
const LINE: [number, number, number] = [220, 223, 230];
const n = (v: number | null) => (v === null ? "—" : v.toLocaleString("es-MX"));
const pct = (v: number | null) => (v === null ? "—" : `${v.toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} %`);
const day = (iso: string) => iso.split("-").reverse().join("/");

export async function buildMetricsPdf(report: Report, brand: string, generatedAt = new Date()) {
  const [{ jsPDF }, autoTableMod] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const autoTable = autoTableMod.default;
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const M = 15;
  const W = 210 - M * 2;
  let y = M;

  doc.setTextColor(...TEXT).setFont("helvetica", "bold").setFontSize(18).text("Reporte de redes", M, y + 5);
  doc.setFont("helvetica", "normal").setFontSize(11).setTextColor(...GREY);
  const brandLines = doc.splitTextToSize(pdfText(brand) || "Marca", W) as string[];
  doc.text(brandLines[0], M, y + 12);
  doc.text(`${day(report.period.from)} al ${day(report.period.to)} (${report.period.days} días)`, M, y + 18);
  doc.setDrawColor(...INK).setLineWidth(0.6).line(M, y + 22, M + W, y + 22);
  y += 28;

  const t = report.totals;
  autoTable(doc, {
    startY: y, margin: { left: M, right: M }, theme: "grid",
    styles: { fontSize: 10, cellPadding: 2.5, textColor: TEXT, lineColor: LINE }, headStyles: { fillColor: INK, textColor: 255 },
    head: [["Publicaciones", "Vistas", "Alcance", "Me gusta", "Comentarios", "Guardados", "Compartidos", "Interacción media"]],
    body: [[String(t.posts), n(t.views), n(t.reach), n(t.likes), n(t.comments), n(t.saves), n(t.shares), pct(t.engagementPct)]],
  });
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;

  const chart = (title: string, series: { key: string; points: { day: string; value: number }[] }[], zeroBased: boolean) => {
    if (y + 70 > 285) { doc.addPage(); y = M; }
    doc.setFont("helvetica", "bold").setFontSize(11).setTextColor(...TEXT).text(title, M, y);
    const box: Box = { w: W, h: 56, left: 14, right: 26, top: 2, bottom: 8 };
    const g = lineGeometry(series, box, { zeroBased });
    const oy = y + 3;
    if (!g) {
      doc.setFont("helvetica", "normal").setFontSize(10).setTextColor(...GREY).text("Sin datos en este periodo.", M, oy + 8);
      y = oy + 16;
      return;
    }
    doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(...GREY).setDrawColor(...LINE).setLineWidth(0.2);
    for (const k of g.yTicks) { doc.line(M + box.left, oy + k.pos, M + W - box.right, oy + k.pos); doc.text(k.label, M + box.left - 1.5, oy + k.pos + 1, { align: "right" }); }
    g.xTicks.forEach((k, i) => doc.text(k.label, M + k.pos, oy + box.h - 1, { align: g.xTicks.length > 1 ? (i === 0 ? "left" : "right") : "center" }));
    for (const l of g.lines) {
      const dashed = l.key === "FACEBOOK";
      doc.setDrawColor(...(dashed ? GREY : INK)).setLineWidth(0.6).setLineDashPattern(dashed ? [2, 1.5] : [], 0);
      for (let i = 1; i < l.points.length; i++) doc.line(M + l.points[i - 1].x, oy + l.points[i - 1].y, M + l.points[i].x, oy + l.points[i].y);
      doc.setLineDashPattern([], 0).setFillColor(...(dashed ? GREY : INK)).circle(M + l.last.x, oy + l.last.y, 0.9, "F");
      doc.setFontSize(8).setTextColor(...TEXT).text(`${LABEL[l.key] ?? l.key} ${l.last.value.toLocaleString("es-MX")}`, M + l.last.x + 2, oy + l.last.y + 1);
    }
    y = oy + box.h + 6;
  };
  chart("Seguidores", report.followers.map((f) => ({ key: f.network, points: f.points })), false);
  chart("Alcance diario", [{ key: "REACH", points: report.reachDaily }], true);

  if (report.byType.length > 0) {
    autoTable(doc, {
      startY: y, margin: { left: M, right: M }, theme: "striped", styles: { fontSize: 9, textColor: TEXT }, headStyles: { fillColor: INK, textColor: 255 },
      head: [["Red", "Tipo", "Publicaciones", "Vistas", "Interacción media"]],
      body: report.byType.map((r) => [LABEL[r.network] ?? r.network, mediaTypeLabel(r.mediaType), String(r.posts), n(r.views), pct(r.engagementPct)]),
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  }
  if (report.top.length > 0) {
    autoTable(doc, {
      startY: y, margin: { left: M, right: M }, theme: "striped", styles: { fontSize: 9, textColor: TEXT, overflow: "linebreak" }, headStyles: { fillColor: INK, textColor: 255 },
      head: [["Fecha", "Red", "Publicación", "Vistas", "Alcance", "Interacción"]],
      columnStyles: { 2: { cellWidth: 70 } },
      body: report.top.map((r) => [day(r.publishedAt.slice(0, 10)), LABEL[r.network] ?? r.network, (pdfText(r.caption ?? "").slice(0, 90) || "Sin texto"), n(r.views), n(r.reach), pct(r.engagementPct)]),
    });
  }
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i).setFont("helvetica", "normal").setFontSize(8).setTextColor(...GREY);
    doc.text("«—» significa que la red no entregó ese dato; no es cero. Interacción = interacciones ÷ alcance.", M, 290);
    doc.text(`Generado ${generatedAt.toLocaleDateString("es-MX")} · ${i}/${pages}`, 210 - M, 290, { align: "right" });
  }
  return doc;
}

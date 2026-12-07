// Resumen para el cliente e ideas con la IA del CRM. Puro: arma el texto de datos y el prompt, y lee la respuesta.
// @ts-expect-error Node runner requires an explicit extension.
import { bestAndWorst, byDuration, findings, groupBy, heatmap, totals, DAY_BANDS, WEEKDAYS, type DashVideo } from "./video-dashboard.ts";

const nf = (n: number) => n.toLocaleString("es-MX");
const pct = (n: number | null) => (n == null ? "sin dato" : `${n.toFixed(2)} %`);

/** Datos del periodo en texto compacto, solo cifras ya calculadas (la IA no inventa números). Tope de ~6.000 caracteres. */
export function statsForAi(current: DashVideo[], previous: DashVideo[]): string {
  const t = totals(current);
  const p = totals(previous);
  const lines = [
    `Publicaciones (videos, fotos, carruseles, historias): ${t.count}${previous.length ? ` (periodo anterior: ${p.count})` : ""}`,
    `Vistas: ${nf(t.views)}${previous.length ? ` (antes: ${nf(p.views)})` : ""}`,
    `Personas alcanzadas: ${nf(t.reach)}${previous.length ? ` (antes: ${nf(p.reach)})` : ""}`,
    `Tasa de interacción (compartidos + guardados ÷ alcance): ${pct(t.engagementPct)}${previous.length ? ` (antes: ${pct(p.engagementPct)})` : ""}`,
    `Reacciones: ${nf(t.likes)} me gusta, ${nf(t.comments)} comentarios, ${nf(t.shares)} compartidos, ${nf(t.saves)} guardados`,
  ];
  const group = (label: string, list: ReturnType<typeof groupBy>) => {
    const ok = list.filter((g) => g.key !== "Sin dato");
    if (ok.length) lines.push(`${label}: ${ok.slice(0, 5).map((g) => `${g.key} (${g.count} publicaciones, ${nf(g.avgViews)} vistas de media, interacción ${pct(g.engagementPct)})`).join("; ")}`);
  };
  group("Por plataforma", groupBy(current, (v) => v.platform));
  group("Por tipo de publicación", groupBy(current, (v) => v.kind));
  group("Por gancho", groupBy(current, (v) => v.hookType));
  group("Por formato", groupBy(current, (v) => v.format));
  const dur = byDuration(current).filter((g) => g.count > 0);
  if (dur.length) lines.push(`Por duración (solo videos): ${dur.map((g) => `${g.key} (${g.count} videos, interacción ${pct(g.engagementPct)})`).join("; ")}`);
  const cells = heatmap(current).filter((c) => c.count > 0).sort((a, b) => b.avgViews - a.avgViews);
  if (cells.length) lines.push(`Mejores momentos para publicar (hora de Cancún): ${cells.slice(0, 3).map((c) => `${WEEKDAYS[c.day]} ${DAY_BANDS[c.band].label.toLowerCase()} (${nf(c.avgViews)} vistas de media)`).join("; ")}`);
  const r = bestAndWorst(current);
  const row = (v: DashVideo) => `«${v.title.slice(0, 80)}» (${v.kind ? `${v.kind} de ` : ""}${v.platform}, ${v.views == null ? "?" : nf(v.views)} vistas, interacción ${pct(v.engagementPct)})`;
  if (r.best.length) lines.push(`Los que mejor funcionaron: ${r.best.slice(0, 4).map(row).join("; ")}`);
  if (r.worst.length) lines.push(`Los que menos funcionaron: ${r.worst.slice(0, 3).map(row).join("; ")}`);
  const f = findings(current);
  if (f.length) lines.push(`Observaciones: ${f.join(" ")}`);
  return lines.join("\n").slice(0, 6000);
}

export const AI_REPORT_SYSTEM = `Eres analista de contenido de una agencia de marketing en México. Escribes para el CLIENTE de la agencia: una persona no técnica.
Reglas:
- Español de México, frases cortas, tono cercano y profesional. Sin tecnicismos; si usas uno, explícalo en la misma frase.
- Hablas de TODAS las publicaciones: videos, reels, fotos, carruseles e historias. Compara los tipos si hay datos.
- Usa SOLO las cifras que te dan. No inventes números, fechas ni nombres de publicaciones.
- Si hay pocos datos (menos de 3 publicaciones), dilo con naturalidad y da ideas generales para la marca.
- Responde SOLO con JSON válido, sin texto antes ni después: {"resumen": "...", "ideas": ["...", "..."]}
- "resumen": 3 a 5 frases que cuenten cómo fue el periodo, qué funcionó y qué no.
- "ideas": 3 a 5 sugerencias concretas y accionables para el próximo periodo (qué tipo de publicación hacer, cómo empezarla, cuándo publicar, duración de los videos). Cada una en una frase.`;

export function buildAiReportPrompt(input: { clientName: string; periodLabel: string; stats: string }): string {
  return `Marca: ${input.clientName.slice(0, 120)}\nPeriodo: ${input.periodLabel.slice(0, 120)}\n\nDatos del periodo:\n${input.stats.slice(0, 6000)}`;
}

export type AiReport = { summary: string; ideas: string[] };

/** Lee el JSON de la IA aunque venga envuelto en ``` o con texto alrededor. Null si no hay nada utilizable. */
export function parseAiReport(raw: string): AiReport | null {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const data = JSON.parse(raw.slice(start, end + 1)) as { resumen?: unknown; ideas?: unknown };
    const summary = typeof data.resumen === "string" ? data.resumen.trim().slice(0, 1500) : "";
    const ideas = Array.isArray(data.ideas) ? data.ideas.filter((i): i is string => typeof i === "string" && i.trim().length > 0).map((i) => i.trim().slice(0, 300)).slice(0, 6) : [];
    return summary || ideas.length ? { summary, ideas } : null;
  } catch {
    return null;
  }
}

/** Sin IA (o si falla): resumen y pistas sacadas de las reglas, para que el reporte nunca salga vacío. */
export function fallbackReport(current: DashVideo[]): AiReport {
  const t = totals(current);
  const summary = t.count === 0
    ? "En este periodo no hubo publicaciones."
    : `En este periodo se hicieron ${t.count} publicaciones, que se vieron ${nf(t.views)} veces y llegaron a ${nf(t.reach)} personas.${t.engagementPct != null ? ` De cada 100 personas que los vieron, ${(Math.round(t.engagementPct * 10) / 10).toLocaleString("es-MX")} los compartieron o guardaron.` : ""}`;
  return { summary, ideas: findings(current).slice(0, 4) };
}

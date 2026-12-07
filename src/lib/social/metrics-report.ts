// Reporte de un periodo (entrega 3 de Contenido conectado, primera parte). Puro: sin red ni base de datos.
// «Sin dato» es `null`, nunca 0: un total solo suma lo que la red entregó.
// @ts-expect-error Node runner requires an explicit extension.
import { engagement, type PostNumbers } from "./metrics-rules.ts";

export type DailyPoint = { network: string; day: Date; followers: number | null; reach: number | null };
export type ReportPost = PostNumbers & { id: string; network: string; mediaType: string; caption: string | null; permalink: string | null; publishedAt: Date };
export type Period = { from: Date; to: Date };

export type Report = {
  period: { from: string; to: string; days: number };
  totals: PostNumbers & { posts: number; engagementPct: number | null };
  followers: { network: string; first: number | null; last: number | null; delta: number | null; points: { day: string; value: number }[] }[];
  reachDaily: { day: string; value: number }[];
  byType: { network: string; mediaType: string; posts: number; views: number | null; engagementPct: number | null }[];
  top: { id: string; network: string; mediaType: string; caption: string | null; permalink: string | null; publishedAt: string; views: number | null; reach: number | null; engagementPct: number | null }[];
};

const DAY_MS = 86_400_000;
export const REPORT_DAYS = [7, 30, 90] as const;
export const isReportDays = (v: unknown): v is (typeof REPORT_DAYS)[number] => typeof v === "number" && (REPORT_DAYS as readonly number[]).includes(v);

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
/** Tope de un rango a medida (unos 10 años): acota la lectura de fotos diarias. */
export const MAX_RANGE_DAYS = 3660;

/** Rango a medida «desde»–«hasta» (días UTC, ambos incluidos). Null si falta, está mal escrito, al revés o es demasiado largo. */
export function periodFromDates(desde: unknown, hasta: unknown): Period | null {
  if (typeof desde !== "string" || typeof hasta !== "string" || !DAY_RE.test(desde) || !DAY_RE.test(hasta)) return null;
  const from = new Date(`${desde}T00:00:00Z`);
  const to = new Date(`${hasta}T00:00:00Z`);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) return null;
  if ((to.getTime() - from.getTime()) / DAY_MS + 1 > MAX_RANGE_DAYS) return null;
  return { from, to };
}

/** ¿Se publicó dentro del periodo? (días UTC, ambos incluidos). */
export const inPeriod = (period: Period, d: Date) => d.getTime() >= period.from.getTime() && d.getTime() < period.to.getTime() + DAY_MS;

/** Periodo de `days` días que termina hoy (UTC, hoy incluido). */
export function periodOf(days: number, now: Date): Period {
  const to = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  return { from: new Date(to.getTime() - (days - 1) * DAY_MS), to };
}
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Suma solo lo que existe; si nada existe, `null`. */
export function sumOrNull(values: (number | null)[]): number | null {
  const present = values.filter((v): v is number => v !== null);
  return present.length === 0 ? null : present.reduce((a, b) => a + b, 0);
}
function avgOrNull(values: (number | null)[]): number | null {
  const present = values.filter((v): v is number => v !== null);
  return present.length === 0 ? null : Math.round((present.reduce((a, b) => a + b, 0) / present.length) * 100) / 100;
}

export function buildReport(input: { period: Period; dailies: DailyPoint[]; posts: ReportPost[]; topN?: number }): Report {
  const { period } = input;
  const inRange = (d: Date) => d.getTime() >= period.from.getTime() && d.getTime() < period.to.getTime() + DAY_MS;
  const posts = input.posts.filter((p) => inRange(p.publishedAt));
  const dailies = input.dailies.filter((d) => inRange(d.day));

  const totals = {
    posts: posts.length,
    views: sumOrNull(posts.map((p) => p.views)),
    reach: sumOrNull(posts.map((p) => p.reach)),
    likes: sumOrNull(posts.map((p) => p.likes)),
    comments: sumOrNull(posts.map((p) => p.comments)),
    saves: sumOrNull(posts.map((p) => p.saves)),
    shares: sumOrNull(posts.map((p) => p.shares)),
    interactions: sumOrNull(posts.map((p) => p.interactions)),
    engagementPct: avgOrNull(posts.map((p) => engagement(p))),
  };

  const nets = [...new Set(dailies.map((d) => d.network))].sort();
  const followers = nets.map((network) => {
    const points = dailies
      .filter((d) => d.network === network && d.followers !== null)
      .sort((a, b) => a.day.getTime() - b.day.getTime())
      .map((d) => ({ day: iso(d.day), value: d.followers as number }));
    const first = points[0]?.value ?? null;
    const last = points[points.length - 1]?.value ?? null;
    // Con un solo punto no hay evolución que medir: no se inventa un cambio de 0.
    return { network, first, last, delta: points.length >= 2 && first !== null && last !== null ? last - first : null, points };
  });

  const reachByDay = new Map<string, number>();
  for (const d of dailies) if (d.reach !== null) reachByDay.set(iso(d.day), (reachByDay.get(iso(d.day)) ?? 0) + d.reach);
  const reachDaily = [...reachByDay.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([day, value]) => ({ day, value }));

  const groups = new Map<string, ReportPost[]>();
  for (const p of posts) groups.set(`${p.network}|${p.mediaType}`, [...(groups.get(`${p.network}|${p.mediaType}`) ?? []), p]);
  const byType = [...groups.entries()]
    .map(([k, list]) => ({ network: k.split("|")[0], mediaType: k.split("|")[1], posts: list.length, views: sumOrNull(list.map((p) => p.views)), engagementPct: avgOrNull(list.map((p) => engagement(p))) }))
    .sort((a, b) => b.posts - a.posts || a.mediaType.localeCompare(b.mediaType));

  const top = [...posts]
    .map((p, i) => ({ p, i }))
    .sort((a, b) => (a.p.views === null ? 1 : 0) - (b.p.views === null ? 1 : 0) || (b.p.views ?? 0) - (a.p.views ?? 0) || a.i - b.i)
    .slice(0, input.topN ?? 5)
    .map(({ p }) => ({ id: p.id, network: p.network, mediaType: p.mediaType, caption: p.caption, permalink: p.permalink, publishedAt: p.publishedAt.toISOString(), views: p.views, reach: p.reach, engagementPct: engagement(p) }));

  return { period: { from: iso(period.from), to: iso(period.to), days: Math.round((period.to.getTime() - period.from.getTime()) / DAY_MS) + 1 }, totals, followers, reachDaily, byType, top };
}

/** Nombre de archivo seguro a partir del nombre de la marca. */
export function pdfFileName(brand: string, report: Report): string {
  const slug = brand.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "marca";
  return `reporte-redes-${slug}-${report.period.from}_${report.period.to}.pdf`;
}


/** Texto apto para las fuentes estándar del PDF (WinAnsi): quita emoji y símbolos fuera de ese juego en vez de imprimir basura. */
export function pdfText(text: string): string {
  return text.replace(/\s+/g, " ").replace(/[^\u0020-\u007E\u00A1-\u00FF\u2013\u2014\u2018-\u201D\u2026\u20AC]/g, "").replace(/\s+/g, " ").trim();
}

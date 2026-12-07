// Estadísticas del panel /contenido/videos. Funciones puras: reciben la lista de publicaciones (videos, fotos, carruseles,
// historias…) y devuelven cifras listas para pintar. El nombre «video» se queda en el código por historia.
// Interacción = (compartidos + guardados) ÷ alcance, la misma definición que `engagement` en video-analytics.

export type DashVideo = {
  id: string;
  title: string;
  platform: string;
  publishedAt: string | null;
  reach: number | null;
  views: number | null;
  shares: number | null;
  saves: number | null;
  comments: number | null;
  /** «Me gusta»: solo llega de las redes medidas por el CRM. */
  likes?: number | null;
  engagementPct: number | null;
  hookType: string | null;
  format: string | null;
  durationSeconds: number | null;
  /** Tipo de publicación en palabras: «Reel», «Foto», «Carrusel», «Historia»… Ver `postKind`. */
  kind?: string | null;
};

/** Tipo de publicación de una fila: el que dio la red al medirla; sin medición, lo registrado a mano es un video. */
export function postKind(label: string | null | undefined): string {
  return label?.trim() || "Video";
}

export type PeriodDays = 7 | 30 | 90 | null; // null = todo el historial
const DAY = 86_400_000;
/** Hora local de la agencia (Cancún, UTC−5 todo el año): días y franjas se cuentan así, igual que la medición de redes. */
const LOCAL_OFFSET = 5 * 3_600_000;
const local = (iso: string) => new Date(Date.parse(iso) - LOCAL_OFFSET);


/** Rango de fechas en milisegundos. `from: null` = todo el historial. */
export type Range = { from: number | null; to: number };

/** Videos del rango y del rango anterior de la misma duración (para comparar). Sin fecha: solo en «todo». */
export function splitRange<T extends Pick<DashVideo, "publishedAt">>(videos: T[], range: Range): { current: T[]; previous: T[] } {
  if (range.from == null) return { current: videos, previous: [] };
  const { from, to } = range;
  const prevStart = from - (to - from);
  const current: T[] = [];
  const previous: T[] = [];
  for (const v of videos) {
    if (!v.publishedAt) continue;
    const t = Date.parse(v.publishedAt);
    if (t >= from && t <= to) current.push(v);
    else if (t >= prevStart && t < from) previous.push(v);
  }
  return { current, previous };
}

/** Atajo de los periodos fijos: los últimos `days` días hasta `now`. */
export function splitPeriod<T extends Pick<DashVideo, "publishedAt">>(videos: T[], days: PeriodDays, now: number): { current: T[]; previous: T[] } {
  return splitRange(videos, presetRange(days, now));
}

export const presetRange = (days: PeriodDays, now: number): Range => ({ from: days == null ? null : now - days * DAY, to: now });

/** Periodo de arranque: 30 días si hay videos en ellos; si no, 90 días; si tampoco, todo el historial. */
export function startPeriod(videos: Pick<DashVideo, "publishedAt">[], now: number): "30" | "90" | "all" {
  if (splitPeriod(videos, 30, now).current.length > 0) return "30";
  if (splitPeriod(videos, 90, now).current.length > 0) return "90";
  return "all";
}

/** Rango personalizado con días de calendario de Cancún, ambos incluidos («2026-11-01» a «2026-11-30»). Null si no es válido. */
export function customRange(from: string, to: string): Range | null {
  const ok = /^\d{4}-\d{2}-\d{2}$/;
  if (!ok.test(from) || !ok.test(to)) return null;
  const a = Date.parse(`${from}T00:00:00Z`) + LOCAL_OFFSET;
  const b = Date.parse(`${to}T00:00:00Z`) + LOCAL_OFFSET + DAY - 1;
  return Number.isFinite(a) && Number.isFinite(b) && a <= b ? { from: a, to: b } : null;
}

const sum = (list: (number | null)[]) => list.reduce<number>((s, n) => s + (n ?? 0), 0);

export type Totals = { count: number; views: number; reach: number; shares: number; saves: number; comments: number; likes: number; engagementPct: number | null; withReach: number };

export function totals(videos: DashVideo[]): Totals {
  const measured = videos.filter(v => v.reach != null && v.reach > 0);
  const reach = sum(measured.map(v => v.reach));
  const acted = sum(measured.map(v => v.shares)) + sum(measured.map(v => v.saves));
  return {
    count: videos.length,
    views: sum(videos.map(v => v.views)),
    reach: sum(videos.map(v => v.reach)),
    shares: sum(videos.map(v => v.shares)),
    saves: sum(videos.map(v => v.saves)),
    comments: sum(videos.map(v => v.comments)),
    likes: sum(videos.map(v => v.likes ?? null)),
    engagementPct: reach > 0 ? (100 * acted) / reach : null,
    withReach: measured.length,
  };
}

/** Cambio porcentual frente al periodo anterior; null si no hay con qué comparar. */
export function change(current: number | null, previous: number | null): number | null {
  if (current == null || previous == null || previous === 0) return null;
  return (100 * (current - previous)) / previous;
}

export type TimePoint = { start: number; label: string; views: number; count: number };

/** ¿La serie de este rango va por día (hasta 31 días) o por semana? */
export const isDaily = (range: Range) => range.from != null && range.to - range.from <= 31 * DAY;

/** Serie temporal: por día hasta 31 días, por semana (lunes) desde ahí. */
export function timeline(videos: DashVideo[], range: Range): TimePoint[] {
  const dated = videos.filter(v => v.publishedAt).map(v => ({ v, t: Date.parse(v.publishedAt!) }));
  if (!dated.length) return [];
  const daily = isDaily(range);
  const floor = (t: number) => {
    const d = new Date(t);
    const midnight = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    if (daily) return midnight;
    const weekday = (d.getUTCDay() + 6) % 7; // lunes = 0
    return midnight - weekday * DAY;
  };
  const step = daily ? DAY : 7 * DAY;
  const first = floor(range.from != null ? range.from : Math.min(...dated.map(d => d.t)));
  const last = floor(range.from != null ? range.to : Math.max(...dated.map(d => d.t)));
  const points = new Map<number, TimePoint>();
  const fmt = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", timeZone: "UTC" });
  for (let t = first; t <= last && points.size < 400; t += step) points.set(t, { start: t, label: fmt.format(new Date(t)), views: 0, count: 0 });
  for (const { v, t } of dated) {
    const p = points.get(floor(t));
    if (!p) continue;
    p.views += v.views ?? 0;
    p.count += 1;
  }
  return [...points.values()];
}

export type Group = { key: string; count: number; views: number; avgViews: number; engagementPct: number | null };

/** Agrupa por un campo de texto. Ordena por interacción y, si no hay, por vistas medias. */
export function groupBy(videos: DashVideo[], pick: (v: DashVideo) => string | null | undefined, fallback = "Sin dato"): Group[] {
  const map = new Map<string, DashVideo[]>();
  for (const v of videos) {
    const key = pick(v)?.trim() || fallback;
    map.set(key, [...(map.get(key) ?? []), v]);
  }
  return [...map.entries()]
    .map(([key, list]) => {
      const t = totals(list);
      return { key, count: list.length, views: t.views, avgViews: Math.round(t.views / list.length), engagementPct: t.engagementPct };
    })
    .sort((a, b) => (b.engagementPct ?? -1) - (a.engagementPct ?? -1) || b.avgViews - a.avgViews);
}

export const WEEKDAYS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"] as const;

/** Vistas medias por día de la semana en que se publicó (hora de Cancún). */
export function byWeekday(videos: DashVideo[]): { day: string; count: number; avgViews: number }[] {
  const acc = WEEKDAYS.map(day => ({ day, count: 0, views: 0 }));
  for (const v of videos) {
    if (!v.publishedAt || v.views == null) continue;
    const i = (local(v.publishedAt).getUTCDay() + 6) % 7;
    acc[i].count += 1;
    acc[i].views += v.views;
  }
  return acc.map(a => ({ day: a.day, count: a.count, avgViews: a.count ? Math.round(a.views / a.count) : 0 }));
}

export const DAY_BANDS = [
  { label: "Madrugada", range: "0 a 6 h", from: 0 },
  { label: "Mañana", range: "6 a 12 h", from: 6 },
  { label: "Tarde", range: "12 a 18 h", from: 12 },
  { label: "Noche", range: "18 a 24 h", from: 18 },
] as const;

export type HeatCell = { day: number; band: number; count: number; avgViews: number };

/** Mapa de calor día × franja horaria (hora de Cancún): vistas medias por video publicado en cada hueco. */
export function heatmap(videos: DashVideo[]): HeatCell[] {
  const cells: HeatCell[] = [];
  for (let band = 0; band < DAY_BANDS.length; band++) for (let day = 0; day < 7; day++) cells.push({ day, band, count: 0, avgViews: 0 });
  const views = new Map<HeatCell, number>();
  for (const v of videos) {
    if (!v.publishedAt || v.views == null) continue;
    const d = local(v.publishedAt);
    const cell = cells[Math.floor(d.getUTCHours() / 6) * 7 + (d.getUTCDay() + 6) % 7];
    cell.count += 1;
    views.set(cell, (views.get(cell) ?? 0) + v.views);
  }
  for (const c of cells) if (c.count) c.avgViews = Math.round(views.get(c)! / c.count);
  return cells;
}

export type PlatformRow = { platform: string; count: number; avgViews: number; avgReach: number; engagementPct: number | null };

/** Comparativa por plataforma con medias por video, para que dos redes con distinto volumen se comparen con justicia. */
export function platformCompare(videos: DashVideo[]): PlatformRow[] {
  return groupBy(videos, v => v.platform).map(g => {
    const list = videos.filter(v => (v.platform?.trim() || "Sin dato") === g.key);
    const t = totals(list);
    return { platform: g.key, count: g.count, avgViews: Math.round(t.views / g.count), avgReach: Math.round(t.reach / g.count), engagementPct: t.engagementPct };
  }).sort((a, b) => b.count - a.count);
}

export const DURATION_BUCKETS = [
  { label: "Menos de 15 s", max: 15 },
  { label: "15 a 30 s", max: 30 },
  { label: "30 a 60 s", max: 60 },
  { label: "Más de 1 min", max: Infinity },
] as const;

export function byDuration(videos: DashVideo[]): Group[] {
  const groups = groupBy(
    videos.filter(v => v.durationSeconds != null && v.durationSeconds > 0),
    v => DURATION_BUCKETS.find(b => v.durationSeconds! < b.max)?.label,
  );
  return DURATION_BUCKETS.map(b => groups.find(g => g.key === b.label) ?? { key: b.label, count: 0, views: 0, avgViews: 0, engagementPct: null });
}

/** Mejor y peor 20 % por interacción (mismo criterio que el reporte semanal). */
export function bestAndWorst(videos: DashVideo[]): { best: DashVideo[]; worst: DashVideo[] } {
  const ranked = videos.filter(v => v.engagementPct != null).sort((a, b) => b.engagementPct! - a.engagementPct!);
  if (ranked.length < 2) return { best: ranked, worst: [] };
  const n = Math.max(1, Math.ceil(ranked.length * 0.2));
  return { best: ranked.slice(0, n), worst: ranked.slice(-n).reverse() };
}

const pct1 = (n: number) => `${n.toLocaleString("es-MX", { maximumFractionDigits: 1 })} %`;

/** Conclusiones en lenguaje llano. Solo afirma algo con al menos 2 publicaciones por grupo y 2 grupos que comparar. */
export function findings(videos: DashVideo[]): string[] {
  const out: string[] = [];
  const t = totals(videos);
  const compare = (groups: Group[], what: string) => {
    const ok = groups.filter(g => g.count >= 2 && g.engagementPct != null && g.key !== "Sin dato");
    if (ok.length < 2 || t.engagementPct == null || t.engagementPct === 0) return;
    const top = ok[0];
    const times = top.engagementPct! / t.engagementPct;
    if (times < 1.1) return;
    out.push(`${what} «${top.key}» logra ${pct1(top.engagementPct!)} de interacción: ${times.toLocaleString("es-MX", { maximumFractionDigits: 1 })} veces tu promedio.`);
  };
  compare(groupBy(videos, v => v.platform), "En");
  compare(groupBy(videos, v => v.kind), "El tipo");
  compare(groupBy(videos, v => v.hookType), "El gancho");
  compare(groupBy(videos, v => v.format), "El formato");
  const dur = byDuration(videos).filter(g => g.count >= 2 && g.engagementPct != null).sort((a, b) => b.engagementPct! - a.engagementPct!);
  if (dur.length >= 2) out.push(`Los videos de ${dur[0].key.toLowerCase()} son los que más se comparten y guardan.`);
  const days = byWeekday(videos).filter(d => d.count >= 2).sort((a, b) => b.avgViews - a.avgViews);
  if (days.length >= 2 && days[0].avgViews > 0) out.push(`Lo publicado en ${FULL_DAY[days[0].day]} suma más vistas de media (${days[0].avgViews.toLocaleString("es-MX")}).`);
  if (t.count > 0 && t.withReach < t.count) out.push(`${t.count - t.withReach} de ${t.count} publicaciones no tienen alcance registrado: complétalo para medir su interacción.`);
  return out;
}

const FULL_DAY: Record<string, string> = { Lun: "lunes", Mar: "martes", "Mié": "miércoles", Jue: "jueves", Vie: "viernes", "Sáb": "sábado", Dom: "domingo" };

export type SortKey = "title" | "publishedAt" | "kind" | "platform" | "reach" | "views" | "likes" | "shares" | "saves" | "comments" | "engagementPct";
export type SortDir = "asc" | "desc";

/** Orden de la hoja: los vacíos siempre al final, en cualquier dirección. */
export function sortVideos<T extends DashVideo>(videos: T[], key: SortKey, dir: SortDir): T[] {
  const value = (v: T): string | number | null => key === "publishedAt" ? (v.publishedAt ? Date.parse(v.publishedAt) : null) : (v[key] ?? null);
  return [...videos].sort((a, b) => {
    const x = value(a);
    const y = value(b);
    if (x == null || x === "") return y == null || y === "" ? 0 : 1;
    if (y == null || y === "") return -1;
    const c = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "es");
    return dir === "asc" ? c : -c;
  });
}

export type PeriodKey = "7" | "30" | "90" | "all" | "custom";
const ymd = (t: number) => new Date(t).toISOString().slice(0, 10);
/** Día de calendario de Cancún (AAAA-MM-DD) de un instante. */
export const localDay = (t: number) => ymd(t - LOCAL_OFFSET);
const longDay = (d: string) => new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));

/** Nombre del periodo en palabras («los últimos 30 días», «del 1 nov 2026 al 30 nov 2026»). */
export function periodLabel(key: PeriodKey, custom: { from: string; to: string }): string {
  if (key === "all") return "todo el historial";
  if (key === "custom") return `del ${longDay(custom.from)} al ${longDay(custom.to)}`;
  return `los últimos ${key} días`;
}

/** Parámetros de las APIs de redes para el mismo periodo que ve la pantalla. «Todo» = últimos 10 años en el reporte, sin filtro en el ranking. */
export function socialQuery(key: PeriodKey, custom: { from: string; to: string }, now: number): { report: string; ranking: string; label: string } {
  const label = periodLabel(key, custom);
  const today = localDay(now);
  if (key === "custom") {
    const q = `desde=${custom.from}&hasta=${custom.to}`;
    return { report: q, ranking: q, label };
  }
  if (key === "all") return { report: `desde=${localDay(now - 3650 * DAY)}&hasta=${today}`, ranking: "", label };
  const days = Number(key);
  return { report: `dias=${days}`, ranking: `desde=${localDay(now - (days - 1) * DAY)}&hasta=${today}`, label };
}

/** Filtro de cliente: «all» = todos, «none» = sin cliente asignado, o el id de un cliente de contenido. */
export type ClientKey = "all" | "none" | (string & {});
export function filterByClient<T extends { contentClientId?: string | null }>(videos: T[], key: ClientKey): T[] {
  if (key === "all") return videos;
  if (key === "none") return videos.filter(v => !v.contentClientId);
  return videos.filter(v => v.contentClientId === key);
}

export const CLIENT_STORAGE_KEY = "noxy.videos.cliente";
/** Cliente guardado, solo si sigue existiendo; si no, «todos». */
export function restoreClient(stored: string | null, clientIds: string[]): ClientKey {
  if (stored === "all" || stored === "none") return stored;
  return stored && clientIds.includes(stored) ? stored : "all";
}

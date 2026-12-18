// Sidebar inteligente: qué avisar, qué sugerir y qué crear, según el día y la pantalla.
// Todo es puro (sin red ni DOM) para poder probarlo; el endpoint /api/sidebar/summary trae los datos.
// Regla de oro: no saturar. Como mucho 2 avisos en la lista y 1 sugerencia a la vez.

export type SidebarSummary = {
  /** Zona de la organización (p. ej. America/Cancun): «hoy» se cuenta en ella. */
  timeZone: string;
  deals: { overdue: number; top: { id: string; title: string; followUpAt: string }[] } | null;
  quotes: { expiring: number; top: { folio: string; clientName: string; validUntil: string }[] } | null;
  tasks: { overdue: number; today: number; top: { id: string; title: string } | null } | null;
  appointments: { today: { id: string; startTime: string; label: string }[] } | null;
  /** `overdue`: piezas no subidas con fecha anterior a hoy (opcional para respuestas en caché de antes). */
  content: { todayPending: number; overdue?: number } | null;
};

export type Tone = "danger" | "warning" | "info";
export type ListHint = { href: string; label: string; tone: Tone; aria: string };

const TONE_RANK: Record<Tone, number> = { danger: 0, warning: 1, info: 2 };

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Avisos junto a cada sección de la lista. Solo de las secciones visibles en el modo, ordenados por urgencia
 * y con tope (por defecto 2): el resto no se muestra para que la lista no se llene de chips.
 */
export function listHints(summary: SidebarSummary | null, visibleHrefs: readonly string[], max = 2): ListHint[] {
  if (!summary) return [];
  const all: ListHint[] = [];
  if (summary.deals && summary.deals.overdue > 0)
    all.push({ href: "/pipeline", tone: "danger", label: plural(summary.deals.overdue, "vencido", "vencidos"), aria: plural(summary.deals.overdue, "deal con seguimiento vencido", "deals con seguimiento vencido") });
  if (summary.quotes && summary.quotes.expiring > 0)
    all.push({ href: "/cotizaciones", tone: "warning", label: `${summary.quotes.expiring} por vencer`, aria: plural(summary.quotes.expiring, "cotización por vencer", "cotizaciones por vencer") });
  if (summary.tasks && summary.tasks.overdue > 0)
    all.push({ href: "/tasks", tone: "danger", label: plural(summary.tasks.overdue, "vencida", "vencidas"), aria: plural(summary.tasks.overdue, "tarea vencida", "tareas vencidas") });
  const appts = summary.appointments?.today.length ?? 0;
  if (appts > 0) all.push({ href: "/appointments", tone: "info", label: `${appts} hoy`, aria: plural(appts, "cita hoy", "citas hoy") });
  const contentOverdue = summary.content?.overdue ?? 0;
  if (contentOverdue > 0)
    all.push({ href: "/contenido/general", tone: "danger", label: plural(contentOverdue, "atrasada", "atrasadas"), aria: plural(contentOverdue, "pieza de contenido atrasada", "piezas de contenido atrasadas") });
  else if (summary.content && summary.content.todayPending > 0)
    all.push({ href: "/contenido/general", tone: "warning", label: `${summary.content.todayPending} hoy`, aria: plural(summary.content.todayPending, "pieza para hoy sin publicar", "piezas para hoy sin publicar") });
  return all
    .filter((hint) => visibleHrefs.includes(hint.href))
    .sort((a, b) => TONE_RANK[a.tone] - TONE_RANK[b.tone])
    .slice(0, max);
}

/** Aviso resumido de un modo para su pestaña: el tono más urgente de sus secciones y cuántos avisos suma. */
export type ModeAlert = { tone: Tone; count: number; aria: string };

/**
 * Resume en la pestaña de cada modo lo que hay en sus secciones, aunque el modo no esté abierto: así lo urgente de
 * Ventas o Contenido se ve desde Trabajo. `unread` suma los correos sin leer (tono informativo).
 */
export function modeAlert(summary: SidebarSummary | null, hrefs: readonly string[], unread = 0): ModeAlert | null {
  const hints = listHints(summary, hrefs, Infinity);
  const parts = hints.map((hint) => hint.aria);
  if (unread > 0) parts.push(plural(unread, "correo sin leer", "correos sin leer"));
  if (parts.length === 0) return null;
  const tone = hints[0]?.tone ?? "info";
  return { tone, count: unread > 0 && hints.length === 0 ? unread : hints.length + (unread > 0 ? 1 : 0), aria: parts.join(", ") };
}

/** Día (AAAA-MM-DD) de una fecha en una zona horaria. */
export function dayKey(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

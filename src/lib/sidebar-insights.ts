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

export type Suggestion = { id: string; text: string; href: string; action: string; tone: Tone };

function daysAgo(iso: string, now: Date): number {
  return Math.max(0, Math.floor((now.getTime() - new Date(iso).getTime()) / 86_400_000));
}
function daysUntil(iso: string, now: Date): number {
  return Math.max(0, Math.ceil((new Date(iso).getTime() - now.getTime()) / 86_400_000));
}

/**
 * Sugerencias en orden de importancia. El modo abierto sube las suyas al principio (en Contenido manda
 * lo de contenido). El bloque «Hoy» enseña solo la primera que no hayas descartado.
 */
export function suggestions(summary: SidebarSummary | null, mode: string | null, now = new Date()): Suggestion[] {
  if (!summary) return [];
  const list: (Suggestion & { mode: string })[] = [];
  const deal = summary.deals?.top[0];
  if (deal) {
    const ago = daysAgo(deal.followUpAt, now);
    list.push({
      id: `deal:${deal.id}`,
      mode: "sales",
      tone: "danger",
      text: `Da seguimiento a «${deal.title}»${ago > 0 ? `, vencido hace ${plural(ago, "día", "días")}` : ", vence hoy"}.`,
      href: `/pipeline/${deal.id}`,
      action: "Abrir deal",
    });
  }
  const quote = summary.quotes?.top[0];
  if (quote) {
    const left = daysUntil(quote.validUntil, now);
    list.push({
      id: `quote:${quote.folio}`,
      mode: "sales",
      tone: "warning",
      text: `La cotización de ${quote.clientName} vence ${left <= 0 ? "hoy" : left === 1 ? "mañana" : `en ${left} días`}.`,
      href: `/cotizaciones/${encodeURIComponent(quote.folio)}`,
      action: "Ver cotización",
    });
  }
  if (summary.tasks && summary.tasks.overdue > 0) {
    const top = summary.tasks.top;
    list.push({
      id: `tasks:${summary.tasks.overdue}`,
      mode: "work",
      tone: "danger",
      text: summary.tasks.overdue === 1 && top ? `Tienes pendiente «${top.title}».` : `Tienes ${summary.tasks.overdue} tareas vencidas.`,
      href: "/tasks",
      action: "Ver tareas",
    });
  }
  if (summary.content && summary.content.todayPending > 0) {
    list.push({
      id: `content:${summary.content.todayPending}`,
      mode: "content",
      tone: "warning",
      text: `${plural(summary.content.todayPending, "pieza toca", "piezas tocan")} hoy y aún no se publican.`,
      href: "/contenido/general",
      action: "Ver calendario",
    });
  }
  const rank = (s: { mode: string; tone: Tone }) => (s.mode === mode ? 0 : 10) + TONE_RANK[s.tone];
  return list.sort((a, b) => rank(a) - rank(b)).map(({ mode: _mode, ...rest }) => rest);
}

/** Día (AAAA-MM-DD) de una fecha en una zona horaria. */
export function dayKey(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

/** La próxima cita de hoy que aún no empieza (o la que está en curso desde hace menos de 30 min). */
export function nextAppointment(summary: SidebarSummary | null, now = new Date()) {
  const list = summary?.appointments?.today ?? [];
  return list.find((item) => new Date(item.startTime).getTime() > now.getTime() - 30 * 60_000) ?? null;
}

// ── «Nuevo»: qué se crea en cada pantalla ─────────────────────────────────────

export type CreateKind = "deal" | "cotizacion" | "contacto" | "empresa" | "tarea" | "cita" | "proyecto" | "correo" | "pieza";
export type CreateAction = { kind: CreateKind; label: string; short: string; href: string; /** Ruta donde vive su diálogo (sin ella, `href` es una pantalla propia). */ page?: string };

export const CREATE_ACTIONS: Record<CreateKind, CreateAction> = {
  deal: { kind: "deal", label: "Nuevo deal", short: "Deal", href: "/pipeline", page: "/pipeline" },
  cotizacion: { kind: "cotizacion", label: "Nueva cotización", short: "Cotización", href: "/cotizaciones/nueva" },
  contacto: { kind: "contacto", label: "Nuevo contacto", short: "Contacto", href: "/contacts", page: "/contacts" },
  empresa: { kind: "empresa", label: "Nueva empresa", short: "Empresa", href: "/companies", page: "/companies" },
  tarea: { kind: "tarea", label: "Nueva tarea", short: "Tarea", href: "/tasks", page: "/tasks" },
  cita: { kind: "cita", label: "Nueva cita", short: "Cita", href: "/appointments", page: "/appointments" },
  proyecto: { kind: "proyecto", label: "Nuevo proyecto", short: "Proyecto", href: "/projects/create" },
  correo: { kind: "correo", label: "Redactar correo", short: "Correo", href: "/emails", page: "/emails" },
  pieza: { kind: "pieza", label: "Nueva pieza", short: "Pieza de contenido", href: "/contenido/general", page: "/contenido/general" },
};

/** Lo que se crea por defecto en cada modo, y el resto de su menú. */
const MODE_CREATE: Record<string, CreateKind[]> = {
  work: ["tarea", "contacto", "empresa", "cita", "proyecto"],
  sales: ["deal", "cotizacion", "contacto", "tarea", "cita"],
  spaces: ["correo", "contacto", "tarea"],
  knowledge: ["tarea", "contacto"],
  content: ["pieza", "tarea", "cita"],
};

/** Pantallas cuyo «crear» propio pasa a ser el principal mientras estás en ellas. */
const PAGE_CREATE: [RegExp, CreateKind][] = [
  [/^\/cotizaciones(\/|$)/, "cotizacion"],
  [/^\/contacts(\/|$)/, "contacto"],
  [/^\/companies(\/|$)/, "empresa"],
  [/^\/tasks(\/|$)/, "tarea"],
  [/^\/(appointments|appointment-types|availability)(\/|$)/, "cita"],
  [/^\/projects(\/|$)/, "proyecto"],
  [/^\/(pipeline)(\/|$)/, "deal"],
  [/^\/(emails|campaigns)(\/|$)/, "correo"],
  [/^\/contenido(\/|$)/, "pieza"],
];

/** Botón principal y menú de «Nuevo»: manda la pantalla; si no tiene uno propio, el modo. Sin repetir. */
export function createActionsFor(pathname: string, mode: string | null): { primary: CreateAction; more: CreateAction[] } {
  const modeKinds = MODE_CREATE[mode ?? ""] ?? MODE_CREATE.work;
  const pageKind = PAGE_CREATE.find(([pattern]) => pattern.test(pathname))?.[1];
  const primaryKind = pageKind ?? modeKinds[0];
  const more = [...modeKinds, ...MODE_CREATE.sales].filter((kind, index, all) => kind !== primaryKind && all.indexOf(kind) === index).slice(0, 4);
  return { primary: CREATE_ACTIONS[primaryKind], more: more.map((kind) => CREATE_ACTIONS[kind]) };
}

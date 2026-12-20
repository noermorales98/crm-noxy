import { taskDayKey } from "./task-due.ts";

export type SourceKey = "task" | "followUp" | "content" | "appointment";
export type TaskSrc = { id: string; title: string; dueDate: Date };
export type FollowUpSrc = { id: string; title: string; followUpAt: Date };
export type ContentSrc = { id: string; clientId: string; title: string; date: Date; /** Nombre de la clienta, para el título de la fila cuando se agrupan varias piezas suyas. */ clientName?: string };
export type ApptSrc = { id: string; title: string; startTime: Date; endTime: Date; /** Enlace propio (eventos de Google, que no tienen ficha); por defecto /appointments/<id>. */ href?: string };
export type TodayInput = {
  now: Date;
  timeZone: string;
  tasks?: TaskSrc[];
  followUps?: FollowUpSrc[];
  content?: ContentSrc[];
  appointments?: ApptSrc[];
  totals: { tasks: number; followUps: number; content: number; appointments: number };
  failed: SourceKey[];
  nextAppointment?: ApptSrc;
  /** Tope de filas visibles; por defecto 3 (crítica F1). Solo lo cambian las pruebas que miran más de tres filas a la vez. */
  maxRows?: number;
};
export type TodayRow = {
  key: string; source: SourceKey; id: string; title: string; when: string;
  overdue: boolean; sortAt: Date; href: string; canComplete: boolean;
  /** Texto de la acción en línea para las filas que no se completan desde «Hoy». */
  actionLabel?: string;
  /** Solo en filas agrupadas: cuántas piezas representa (F22). Sin valor, la fila es un solo elemento. */
  count?: number;
};
export type TodayModel = {
  rows: TodayRow[];
  more: { source: SourceKey; href: string; label: string; count: number }[];
  empty: boolean;
  nextAppointment?: { title: string; when: string; href: string };
  failed: { source: SourceKey; label: string }[];
};
const MAX_ROWS = 3;
const SOURCE_ORDER: SourceKey[] = ["task", "followUp", "content", "appointment"];
const SOURCE_LABEL: Record<SourceKey, string> = {
  task: "Tareas",
  followUp: "Seguimientos",
  content: "Contenido",
  appointment: "Citas",
};
const SOURCE_HREF: Record<SourceKey, string> = {
  task: "/tasks",
  followUp: "/pipeline",
  content: "/contenido/general",
  appointment: "/appointments",
};
const TOTAL_KEY: Record<SourceKey, keyof TodayInput["totals"]> = {
  task: "tasks",
  followUp: "followUps",
  content: "content",
  appointment: "appointments",
};
const ACTION_LABEL: Partial<Record<SourceKey, string>> = { content: "Abrir pieza", appointment: "Abrir cita" };
const WEEKDAYS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** Day key "YYYY-MM-DD" of an instant in the given IANA zone. */
function dayKeyIn(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

function dayNumber(key: string): number {
  const [y, m, d] = key.split("-").map(Number);
  return Date.UTC(y, m - 1, d) / 86_400_000;
}

function timeIn(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(date);
}

function overdueWhen(source: SourceKey, days: number): string {
  if (source === "content") return `atrasada ${days} d`;
  return days === 1 ? "vence ayer" : `venció hace ${days} d`;
}

function nextWhen(start: Date, now: Date, timeZone: string): string {
  const key = dayKeyIn(start, timeZone);
  const diff = dayNumber(key) - dayNumber(dayKeyIn(now, timeZone));
  const time = timeIn(start, timeZone);
  if (diff === 0) return `hoy ${time}`;
  if (diff === 1) return `mañana ${time}`;
  const n = dayNumber(key) * 86_400_000;
  const dt = new Date(n);
  return `${WEEKDAYS[dt.getUTCDay()]} ${dt.getUTCDate()} ${MONTHS[dt.getUTCMonth()]} ${time}`;
}

type Candidate = { row: TodayRow; dayKey: string; group: 0 | 1 | 2 };

export function buildToday(input: TodayInput): TodayModel {
  const { now, timeZone } = input;
  const today = dayKeyIn(now, timeZone);
  const todayN = dayNumber(today);
  const cands: Candidate[] = [];

  const push = (
    source: SourceKey,
    id: string,
    title: string,
    dayKey: string,
    sortAt: Date,
    href: string,
  ) => {
    const days = todayN - dayNumber(dayKey);
    if (days < 0) return; // de un día posterior: no es de hoy
    const overdue = days > 0;
    const isAppt = source === "appointment";
    const label = isAppt && href === "/appointments" ? "Ver agenda" : ACTION_LABEL[source];
    const when = isAppt ? timeIn(sortAt, timeZone) : overdue ? overdueWhen(source, days) : "hoy";
    cands.push({
      dayKey,
      group: overdue ? 0 : isAppt ? 1 : 2,
      row: {
        key: `${source}:${id}`,
        source,
        id,
        title,
        when,
        overdue,
        sortAt,
        href,
        canComplete: source === "task" || source === "followUp",
        ...(label ? { actionLabel: label } : {}),
      },
    });
  };

  for (const t of input.tasks ?? []) push("task", t.id, t.title, taskDayKey(t.dueDate, timeZone), t.dueDate, `/tasks?task=${t.id}`);
  for (const f of input.followUps ?? []) push("followUp", f.id, f.title, dayKeyIn(f.followUpAt, timeZone), f.followUpAt, `/pipeline/${f.id}`);
  // F22: las piezas de una misma clienta son una sola fila («Angie · 3 piezas»); una sola pieza sigue siendo su fila.
  const byClient = new Map<string, ContentSrc[]>();
  for (const c of input.content ?? []) {
    if (todayN - dayNumber(c.date.toISOString().slice(0, 10)) < 0) continue; // de un día posterior: no es de hoy
    byClient.set(c.clientId, [...(byClient.get(c.clientId) ?? []), c]);
  }
  for (const [clientId, pieces] of byClient) {
    if (pieces.length === 1) {
      const c = pieces[0];
      push("content", c.id, c.title, c.date.toISOString().slice(0, 10), c.date, `/contenido/${c.clientId}`);
      continue;
    }
    const oldest = pieces.reduce((a, b) => (b.date < a.date ? b : a));
    const dayKey = oldest.date.toISOString().slice(0, 10);
    const days = todayN - dayNumber(dayKey);
    const overdue = days > 0;
    cands.push({
      dayKey,
      group: overdue ? 0 : 2,
      row: {
        key: `content:client:${clientId}`,
        source: "content",
        id: clientId,
        title: `${oldest.clientName ?? ""}${oldest.clientName ? " · " : ""}${pieces.length} piezas`,
        when: overdue ? overdueWhen("content", days) : "hoy",
        overdue,
        sortAt: oldest.date,
        href: `/contenido/${clientId}`,
        canComplete: false,
        actionLabel: "Abrir clienta",
        count: pieces.length,
      },
    });
  }
  for (const a of input.appointments ?? []) push("appointment", a.id, a.title, dayKeyIn(a.startTime, timeZone), a.startTime, a.href ?? `/appointments/${a.id}`);

  const srcRank = (s: SourceKey) => SOURCE_ORDER.indexOf(s);
  cands.sort((a, b) => {
    if (a.group !== b.group) return a.group - b.group;
    if (a.group === 0 && a.dayKey !== b.dayKey) return a.dayKey < b.dayKey ? -1 : 1;
    if (a.group === 1) {
      const dt = a.row.sortAt.getTime() - b.row.sortAt.getTime();
      if (dt !== 0) return dt;
    }
    const sr = srcRank(a.row.source) - srcRank(b.row.source);
    if (sr !== 0) return sr;
    return a.row.id < b.row.id ? -1 : a.row.id > b.row.id ? 1 : 0;
  });

  const rows = cands.slice(0, input.maxRows ?? MAX_ROWS).map((c) => c.row);
  const arrays: Record<SourceKey, unknown[] | undefined> = {
    task: input.tasks,
    followUp: input.followUps,
    content: input.content,
    appointment: input.appointments,
  };
  const more: TodayModel["more"] = [];
  for (const source of SOURCE_ORDER) {
    if (arrays[source] === undefined) continue;
    const visible = rows.filter((r) => r.source === source).reduce((n, r) => n + (r.count ?? 1), 0);
    const count = input.totals[TOTAL_KEY[source]] - visible;
    if (count > 0) {
      more.push({ source, href: SOURCE_HREF[source], label: `Ver ${count} más en ${SOURCE_LABEL[source]}`, count });
    }
  }

  const failed = SOURCE_ORDER.filter((s) => input.failed.includes(s)).map((source) => ({ source, label: SOURCE_LABEL[source] }));
  const next = input.nextAppointment;
  return {
    rows,
    more,
    empty: rows.length === 0 && failed.length === 0,
    ...(next ? { nextAppointment: { title: next.title, when: nextWhen(next.startTime, now, timeZone), href: `/appointments/${next.id}` } } : {}),
    failed,
  };
}

/**
 * Resumen de la cabecera de «Hoy»: «1 atrasada · 2 para hoy · 3 más». Cuenta lo visible; lo oculto se dice «más»
 * porque no se sabe si es atrasado (solo se sabe lo de las filas que se ven). Vacío si no hay nada.
 */
export function todaySummaryLabel(rows: { overdue: boolean; count?: number }[], extra: number): string {
  const n = (r: { count?: number }) => r.count ?? 1; // una fila agrupada (F22) son varias piezas
  const late = rows.filter((r) => r.overdue).reduce((t, r) => t + n(r), 0);
  const today = rows.reduce((t, r) => t + n(r), 0) - late;
  const parts: string[] = [];
  if (late > 0) parts.push(late === 1 ? "1 atrasada" : `${late} atrasadas`);
  if (today > 0) parts.push(`${today} para hoy`);
  if (extra > 0) parts.push(`${extra} más`);
  return parts.join(" · ");
}

/** Cuántos elementos quedan fuera de las filas visibles (suma de los «Ver N más en…»). */
export function todayMoreTotal(more: { count: number }[]): number {
  return more.reduce((n, m) => n + m.count, 0);
}

// Saludo del Inicio: variaciones por hora, por estado del trabajo y por día. Puro y determinista:
// la misma persona ve el mismo saludo todo el día (semilla = día + nombre) y cambia de un día a otro.

export type DayPart = "madrugada" | "manana" | "tarde" | "noche";

export type GreetingInput = {
  now: Date;
  name: string | null | undefined;
  sexo?: "MASCULINO" | "FEMENINO" | null;
  /** Tareas pendientes con fecha anterior a hoy. */
  overdueTasks: number;
  /** Tareas pendientes que vencen hoy. */
  pendingToday: number;
  /** Total de tareas pendientes (cualquier fecha). */
  totalPending: number;
  nextAppointment: { inMinutes: number; title: string } | null;
  /** Piezas de contenido sin subir con fecha anterior a hoy. */
  overdueContent?: number;
  /** Zona horaria de la organización (IANA); por defecto America/Cancun. */
  timeZone?: string;
};

export type Greeting = { headline: string; status: string; kicker: string };

/** Zona por defecto (la de la organización de origen); cada organización puede indicar la suya. */
const DEFAULT_TIME_ZONE = "America/Cancun";

export function firstName(name: string | null | undefined): string {
  return (name ?? "").trim().split(/\s+/)[0] ?? "";
}

function localHour(now: Date, timeZone: string): number {
  const hour = new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", hourCycle: "h23" }).format(now);
  return Number(hour) % 24;
}

export function dayPart(now: Date, timeZone: string = DEFAULT_TIME_ZONE): DayPart {
  const hour = localHour(now, timeZone);
  if (hour < 5) return "madrugada";
  if (hour < 12) return "manana";
  if (hour < 19) return "tarde";
  return "noche";
}

function dayKey(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

function seededIndex(seed: string, length: number): number {
  let hash = 0;
  for (const character of seed) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return hash % length;
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export function greetingFor(input: GreetingInput): Greeting {
  const { now, sexo, overdueTasks, pendingToday, totalPending, nextAppointment } = input;
  const overdueContent = input.overdueContent ?? 0;
  const name = firstName(input.name);
  const timeZone = input.timeZone ?? DEFAULT_TIME_ZONE;
  const part = dayPart(now, timeZone);
  const awake = sexo === "FEMENINO" ? "despierta" : "despierto";
  const pools: Record<DayPart, string[]> = {
    madrugada: [`Aún ${awake}`, "Trabajando de madrugada"],
    manana: ["Buenos días", "Arrancamos el día", "Qué gusto verte"],
    tarde: ["Buenas tardes", "Buena tarde", "Sigamos con el día"],
    noche: ["Buenas noches", "Cerrando el día", "Aún por aquí"],
  };
  const pool = pools[part];
  const phrase = pool[seededIndex(`${dayKey(now, timeZone)}|${name}`, pool.length)];
  const headline = name ? `${phrase}, ${name}` : phrase;

  let status: string;
  if (overdueTasks > 0) {
    status = `Tienes ${plural(overdueTasks, "tarea vencida", "tareas vencidas")} que atender primero.`;
  } else if (overdueContent > 0) {
    status = `Tienes ${plural(overdueContent, "pieza de contenido atrasada", "piezas de contenido atrasadas")} por resolver.`;
  } else if (nextAppointment && nextAppointment.inMinutes >= 0 && nextAppointment.inMinutes <= 120) {
    status = `${nextAppointment.title} empieza en ${nextAppointment.inMinutes} min.`;
  } else if (pendingToday > 0) {
    status = `Tienes ${plural(pendingToday, "tarea para hoy", "tareas para hoy")}.`;
  } else if (nextAppointment) {
    status = `Tu próxima cita es ${nextAppointment.title}.`;
  } else if (totalPending > 0) {
    status = `Nada urgente: ${plural(totalPending, "tarea pendiente", "tareas pendientes")}.`;
  } else {
    status = "Estás al día: sin pendientes por ahora.";
  }

  const weekday = new Intl.DateTimeFormat("es-MX", { timeZone, weekday: "long", day: "numeric", month: "long" }).format(now);
  const dow = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short" }).format(now);
  const touch = dow === "Mon" ? " · empieza la semana" : dow === "Fri" ? " · último empujón de la semana" : "";
  const kicker = weekday.charAt(0).toUpperCase() + weekday.slice(1) + touch;

  return { headline, status, kicker };
}

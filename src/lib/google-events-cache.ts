import { createTimedCache } from "@/src/lib/timed-cache";
import type { CalendarEventSummary } from "@/src/lib/google-calendar";

/** Cuánto espera Inicio a Google antes de pintar sin sus eventos (o con los de la visita anterior). */
export const GOOGLE_EVENTS_TIMEOUT_MS = 2500;

/** Eventos de Google ya pedidos (frescos 60 s; si Google tarda, se sirve lo anterior hasta 10 min): «Hoy» y «Agenda de Google» no repiten la llamada en cada visita. */
export const googleEventsCache = createTimedCache<CalendarEventSummary[]>({ ttlMs: 60_000, maxStaleMs: 10 * 60_000 });

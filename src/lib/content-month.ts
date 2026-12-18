const MESES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

export function calendarMonthLabel(year: number, month: number): string {
  return `${MESES[month]} ${year}`;
}

export function parseMesParam(value: string | null): { year: number; month: number } | null {
  if (!value || !/^\d{4}-\d{2}$/.test(value)) return null;
  const [year, month] = value.split("-").map(Number);
  if (month < 1 || month > 12) return null;
  return { year, month: month - 1 };
}

export function formatMesParam(year: number, month: number): string {
  return `${year}-${String(month + 1).padStart(2, "0")}`;
}

export function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const next = month + delta;
  return { year: year + Math.floor(next / 12), month: ((next % 12) + 12) % 12 };
}

export function isCurrentMonth(year: number, month: number, date = new Date()): boolean {
  return year === date.getFullYear() && month === date.getMonth();
}

// Pantallas de Contenido que no son un calendario (el segmento suelto /contenido/<id> es el calendario de un cliente).
const CONTENT_NON_CALENDAR_SEGMENTS = new Set(["clientes", "social", "videos", "recordatorios"]);

/**
 * ¿La ruta es un calendario de contenido? El general (/contenido/general) o el de un cliente (/contenido/<id>).
 * Solo ahí se muestra el mini calendario del sidebar.
 */
export function isContentCalendarPath(pathname: string): boolean {
  const match = /^\/contenido\/([^/]+)\/?$/.exec(pathname);
  return !!match && !CONTENT_NON_CALENDAR_SEGMENTS.has(match[1]);
}

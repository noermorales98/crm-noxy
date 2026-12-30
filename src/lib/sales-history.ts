// Reglas del historial de ventas (/pipeline/historial): funciones puras, sin Prisma ni React.
import { monthRangeInZone, toMonthKey } from "./month-close.ts";

export type HistoryType = "won" | "lost" | "all";

/** Período elegido, cortado en la zona horaria de la organización (igual que el cierre mensual). null = sin período. */
export function historyRange(year: number | null, month: number | null, timeZone: string): { gte: Date; lt: Date } | null {
  if (!year) return null;
  const from = monthRangeInZone(toMonthKey(year, month ?? 1), timeZone).from;
  const to = monthRangeInZone(toMonthKey(year, month ?? 12), timeZone).to;
  return { gte: from, lt: to };
}

/**
 * Qué deals salen en el historial: todo lo archivado y, además, las ventas ganadas aún sin archivar («En proceso»).
 * Un perdido sin archivar no sale. El mes es el día en que se ganó o se perdió; sin esas fechas, el de archivado,
 * o la última edición si la venta sigue sin archivar.
 */
export function historyWhere(type: HistoryType, range: { gte: Date; lt: Date } | null) {
  const archived = { isArchived: true };
  const inProcess = { isArchived: false, stage: { isWon: true } };
  const scope =
    type === "won" ? { stage: { isWon: true } } : type === "lost" ? { isArchived: true, stage: { isLost: true } } : { OR: [archived, inProcess] };
  if (!range) return { AND: [scope] };
  return {
    AND: [
      scope,
      {
        OR: [
          { wonAt: range },
          { lostAt: range },
          { wonAt: null, lostAt: null, archivedAt: range },
          { wonAt: null, lostAt: null, isArchived: false, updatedAt: range },
        ],
      },
    ],
  };
}

/** Estado de una venta ganada: confirmada cuando ya está archivada; si no, en proceso. */
export function saleStatus(deal: { isArchived?: boolean }): "Confirmada" | "En proceso" {
  return deal.isArchived ? "Confirmada" : "En proceso";
}

/** Años del selector, del actual hacia atrás hasta 2024. */
export function historyYears(currentYear: number, firstYear = 2024): number[] {
  return Array.from({ length: Math.max(currentYear - firstYear + 1, 1) }, (_, i) => currentYear - i);
}

/** «hace 3 h»: tiempo relativo corto de las listas de Docs. */
export function kbTimeAgo(date: string | Date | number, now: number = Date.now()): string {
  const then = new Date(date);
  const diff = (now - then.getTime()) / 1000;
  if (diff < 60) return "hace un momento";
  if (diff < 3600) return `hace ${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `hace ${Math.floor(diff / 3600)} h`;
  if (diff < 604800) return `hace ${Math.floor(diff / 86400)} d`;
  const sameYear = then.getFullYear() === new Date(now).getFullYear();
  return then.toLocaleDateString("es-MX", { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) });
}

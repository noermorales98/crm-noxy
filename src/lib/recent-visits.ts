// «Recientes» de la sidebar: las fichas que abriste hace poco (un deal, un contacto, un formulario…).
// Solo se guardan rutas de detalle; las listas ya están en la navegación.

export type RecentVisit = { href: string; label: string; root: string };

export const RECENT_VISITS_KEY = "noxy.recent-visits";
export const RECENT_VISITS_MAX = 5;

const ROOTS = ["/pipeline", "/contacts", "/companies", "/forms", "/projects", "/cotizaciones", "/kb", "/clientes", "/contenido/clientes", "/campaigns"];
/** Subpáginas fijas que parecen un detalle pero son listas o pantallas de creación. */
const NOT_DETAIL = new Set(["nueva", "nuevo", "new", "clientes", "historial", "general", "recordatorios"]);

/** Raíz de navegación de una ruta de detalle (`/pipeline/abc` → `/pipeline`), o null si no es un detalle. */
export function recentRootFor(pathname: string): string | null {
  const root = [...ROOTS].sort((a, b) => b.length - a.length).find((candidate) => pathname.startsWith(`${candidate}/`));
  if (!root) return null;
  const rest = pathname.slice(root.length + 1);
  if (!rest || rest.includes("/") || NOT_DETAIL.has(rest)) return null;
  return root;
}

/** Pone la visita al principio, sin repetir la ruta, con un tope. */
export function pushRecent(list: RecentVisit[], visit: RecentVisit, max = RECENT_VISITS_MAX): RecentVisit[] {
  return [visit, ...list.filter((item) => item.href !== visit.href)].slice(0, max);
}

export function parseRecents(raw: string | null): RecentVisit[] {
  if (!raw) return [];
  try {
    const value = JSON.parse(raw);
    return Array.isArray(value)
      ? value.filter((item) => item && typeof item.href === "string" && typeof item.label === "string" && typeof item.root === "string").slice(0, RECENT_VISITS_MAX)
      : [];
  } catch {
    return [];
  }
}

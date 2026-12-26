// «Recientes» de la sidebar: las fichas que abriste hace poco (un deal, un contacto, un formulario…) y las pantallas
// del menú (Pipeline, Contactos, Asistente…). Así lo de otro modo queda a un clic sin cambiar de modo.

/** `org`: cuenta en la que se abrió. Las fichas de otra cuenta no se enseñan: darían error y mezclarían clientes. */
export type RecentVisit = { href: string; label: string; root: string; org?: string };

export const RECENT_VISITS_KEY = "noxy.recent-visits";
export const RECENT_VISITS_MAX = 8;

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

/**
 * Cuenta con la que se entró en la ruta. Al cambiar de cuenta la sesión cambia un momento antes de recargar: esa ficha
 * sigue siendo de la cuenta anterior. `null` en `org` es que la sesión aún no ha cargado.
 */
export function visitOwner(previous: { pathname: string; org: string | null } | null, pathname: string, org: string | null): { pathname: string; org: string | null } {
  return previous && previous.pathname === pathname && previous.org ? previous : { pathname, org };
}

/** Las visitas de la cuenta abierta, más las pantallas del menú, que son las mismas en todas. */
export function recentsOfOrg(list: readonly RecentVisit[], org: string | null | undefined): RecentVisit[] {
  return list.filter((visit) => visit.href === visit.root || (Boolean(org) && visit.org === org));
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

/**
 * Lo que se enseña en «Recientes»: sin la pantalla abierta ni lo que ya está en la lista del modo abierto
 * (sería una fila repetida), como mucho `count`.
 */
export function visibleRecents(list: readonly RecentVisit[], pathname: string, modeHrefs: readonly string[], count = 4): RecentVisit[] {
  const inMode = new Set(modeHrefs);
  return list.filter((visit) => visit.href !== pathname && !inMode.has(visit.href)).slice(0, count);
}

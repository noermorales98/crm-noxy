// Lógica del buscador (⌘K), sin red ni DOM: qué se puede hacer, qué coincide con lo escrito y cómo se mueve el teclado.
import { CRM_SEARCH_PAGES, type CrmSearchPage } from "./crm-search-pages.ts";
import { canManageTeam, hasPermission, resolveRouteAccess, type ModulePermissions, type PermissionModule, type RoleName } from "./permissions.ts";
import type { HitType, SearchHit } from "./search-types.ts";
import type { SidebarSummary } from "./sidebar-insights.ts";
import { foldText } from "./vault-ui.ts";

export type Access = { role: RoleName | null | undefined; permissions: Partial<ModulePermissions> | null | undefined };

export type CommandId = "correo" | "aviso" | "tarea" | "cita" | "contacto" | "empresa" | "deal" | "cotizacion" | "proyecto" | "pieza";

export type SpotlightCommand = {
  id: CommandId;
  /** Frase completa, para la lista de resultados. */
  title: string;
  /** Nombre corto, para los accesos de la pantalla inicial. `null`: solo sale al escribir. */
  short: string | null;
  /** `null`: cualquiera del equipo. */
  permission: PermissionModule | null;
  /** Pantalla que tiene su ventana de crear, o que es ella misma el formulario. */
  page: string;
  keywords: string[];
};

const CREATE = ["crear", "nuevo", "nueva", "agregar"];
/** «Añadir» vale como «crear», pero no va en las palabras clave: «ana» las encontraría todas. */
const sameVerb = (query: string) => query.trim().replace(/^añadir\b/i, "crear");

export const COMMANDS: readonly SpotlightCommand[] = [
  { id: "correo", title: "Escribir un correo", short: "Correo", permission: "mail", page: "/emails", keywords: ["enviar", "mandar", "redactar", "email", "mail", "mensaje"] },
  { id: "aviso", title: "Avisar al equipo", short: "Aviso", permission: null, page: "", keywords: ["enviar", "mandar", "notificacion", "notificar", "campana", "anuncio"] },
  { id: "tarea", title: "Crear tarea", short: "Tarea", permission: "crm", page: "/tasks", keywords: [...CREATE, "pendiente", "recordatorio"] },
  { id: "cita", title: "Agendar cita", short: "Cita", permission: "crm", page: "/appointments", keywords: [...CREATE, "reunion", "llamada", "agenda"] },
  { id: "contacto", title: "Crear contacto", short: "Contacto", permission: "crm", page: "/contacts", keywords: [...CREATE, "persona", "lead"] },
  { id: "empresa", title: "Crear empresa", short: "Empresa", permission: "crm", page: "/companies", keywords: [...CREATE, "compania"] },
  { id: "deal", title: "Crear deal", short: "Deal", permission: "crm", page: "/pipeline", keywords: [...CREATE, "venta", "oportunidad", "trato"] },
  { id: "cotizacion", title: "Crear cotización", short: "Cotización", permission: "crm", page: "/cotizaciones/nueva", keywords: [...CREATE, "presupuesto", "propuesta"] },
  { id: "proyecto", title: "Crear proyecto", short: "Proyecto", permission: "crm", page: "/projects/create", keywords: [...CREATE, "entrega"] },
  { id: "pieza", title: "Crear pieza de contenido", short: null, permission: "content", page: "/contenido/general", keywords: [...CREATE, "publicacion", "post", "reel"] },
];

export const commandById = (id: CommandId) => COMMANDS.find((command) => command.id === id)!;

export function visibleCommands({ role, permissions }: Access): SpotlightCommand[] {
  return COMMANDS.filter((command) => command.permission === null || hasPermission(role, permissions, command.permission));
}

/** ¿Puede abrir esa pantalla? Las mismas reglas que el middleware; Inicio, además, pide el módulo CRM. */
export function canOpen(href: string, { role, permissions }: Access): boolean {
  const path = href.split(/[?#]/)[0];
  if (path === "/") return hasPermission(role, permissions, "crm");
  const access = resolveRouteAccess(path);
  if (access.kind === "team") return canManageTeam(role);
  if (access.kind === "module") return hasPermission(role, permissions, access.module);
  return true;
}

const wordsOf = (text: string) => foldText(text).split(/[^\p{L}\p{N}@.]+/u).filter(Boolean);

/** 0 exacto · 1 empieza igual · 2 está en el nombre · 3 en las palabras clave · `null` no coincide. Compara por inicio de palabra. */
export function matchScore(query: string, title: string, extra: readonly string[] = []): number | null {
  const needles = wordsOf(query);
  if (needles.length === 0) return null;
  const name = foldText(title);
  const whole = foldText(query);
  if (name === whole) return 0;
  if (name.startsWith(whole)) return 1;
  const inTitle = wordsOf(title);
  if (needles.every((needle) => inTitle.some((word) => word.startsWith(needle)))) return 2;
  const all = [...inTitle, ...extra.flatMap(wordsOf)];
  return needles.every((needle) => all.some((word) => word.startsWith(needle))) ? 3 : null;
}

function ranked<T>(items: readonly T[], score: (item: T) => number | null): { item: T; score: number }[] {
  return items
    .flatMap((item) => {
      const value = score(item);
      return value === null ? [] : [{ item, score: value }];
    })
    .sort((a, b) => a.score - b.score);
}

export const matchCommands = (query: string, access: Access) =>
  ranked(visibleCommands(access), (command) => {
    const base = matchScore(sameVerb(query), command.title, command.keywords);
    // «Tarea» a secas también es su nombre.
    return command.short && foldText(command.short) === foldText(query) ? 0 : base;
  });

const COMMAND_PAGES = new Set(COMMANDS.map((command) => command.page));
/** Pantallas que coinciden y que la persona puede abrir; las que ya son una acción no se repiten. */
export const matchPages = (query: string, access: Access) =>
  ranked<CrmSearchPage>(
    CRM_SEARCH_PAGES.filter((page) => canOpen(page.href, access) && !(COMMAND_PAGES.has(page.href) && /^Nuev[ao] /.test(page.title))),
    (page) => matchScore(query, page.title, [page.subtitle ?? "", ...page.keywords]),
  );

/** Lo que una acción necesita para abrir su ventana ya rellena. */
export type Prefill = {
  title?: string;
  name?: string;
  to?: string;
  phone?: string;
  link?: { type: "contact" | "company" | "deal" | "project"; id: string; label: string };
  /** Pantalla a la que lleva un aviso. */
  page?: { href: string; label: string };
};

const ORDERS: { id: CommandId; verb: RegExp }[] = [
  { id: "tarea", verb: /^(?:tarea|pendiente)$/ },
  { id: "contacto", verb: /^contacto$/ },
  { id: "empresa", verb: /^empresa$/ },
  { id: "deal", verb: /^deal$/ },
  { id: "proyecto", verb: /^proyecto$/ },
  { id: "aviso", verb: /^(?:aviso|avisar|avisa|notificar)$/ },
  { id: "correo", verb: /^(?:correo|email|mail|escribir|escribe)$/ },
];
const EMAIL = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;

/** Orden escrita: «tarea llamar a Juan» → crear una tarea con ese título. Solo prepara la ventana; no guarda ni envía nada. */
export function parseOrder(query: string, access: Access): { command: SpotlightCommand; text: string; prefill: Prefill } | null {
  const parts = sameVerb(query).split(/\s+/);
  if (parts.length > 1 && CREATE.includes(foldText(parts[0]))) parts.shift();
  const order = ORDERS.find(({ verb }) => verb.test(foldText(parts[0] ?? "")));
  if (!order) return null;
  if (parts.length > 2 && /^(?:a|al|de|que|para)$/.test(foldText(parts[1])) && order.id !== "tarea") parts.splice(1, 1);
  const text = parts.slice(1).join(" ");
  const command = visibleCommands(access).find((item) => item.id === order.id);
  if (!text || !command) return null;
  if (command.id === "correo") return EMAIL.test(text) ? { command, text, prefill: { to: text } } : null;
  return { command, text, prefill: command.id === "contacto" || command.id === "empresa" ? { name: text } : { title: text } };
}

/** Sin resultados: lo escrito sirve para crear algo. */
export function createFromText(query: string, access: Access): { command: SpotlightCommand; text: string; prefill: Prefill }[] {
  const text = query.trim();
  if (!text) return [];
  const isMail = EMAIL.test(text);
  const wanted: [CommandId, Prefill][] = isMail
    ? [["correo", { to: text }], ["contacto", { to: text }]]
    : text.split(/\s+/).length > 4
      ? [["tarea", { title: text }]] // Una frase larga no es el nombre de nadie.
      : [["contacto", { name: text }], ["tarea", { title: text }]];
  const allowed = visibleCommands(access);
  return wanted.flatMap(([id, prefill]) => {
    const command = allowed.find((item) => item.id === id);
    return command ? [{ command, text, prefill }] : [];
  });
}

export type HitAction =
  | { id: "open"; title: string; href: string }
  | { id: "copy"; title: string; text: string; done: string }
  | { id: "command"; title: string; command: CommandId; prefill: Prefill };

const LINKABLE: Partial<Record<HitType, "contact" | "company" | "deal" | "project">> = { contact: "contact", company: "company", deal: "deal", project: "project" };

/** Lo que se puede hacer con un resultado, según qué es, qué datos tiene y qué permisos tiene la persona. */
export function actionsFor(hit: SearchHit, access: Access): HitAction[] {
  const allowed = new Set(visibleCommands(access).map((command) => command.id));
  const actions: HitAction[] = [{ id: "open", title: "Abrir", href: hit.href }];
  const type = LINKABLE[hit.type];
  const link = type ? { type, id: hit.id, label: hit.title } : undefined;

  if (hit.type === "contact" && hit.email && allowed.has("correo")) actions.push({ id: "command", title: "Escribirle un correo", command: "correo", prefill: { to: hit.email } });
  if (link && allowed.has("tarea")) actions.push({ id: "command", title: "Crear tarea vinculada", command: "tarea", prefill: { link } });
  if (hit.type === "contact" && allowed.has("cita")) actions.push({ id: "command", title: "Agendar cita", command: "cita", prefill: { name: hit.title, to: hit.email, phone: hit.phone, link } });
  if (hit.type === "company" && canOpen("/contacts", access)) actions.push({ id: "open", title: "Ver sus contactos", href: `/contacts?empresa=${encodeURIComponent(hit.id)}` });
  // Un chat es solo de quien lo escribió: avisar al equipo llevaría a una página que no pueden abrir.
  if (allowed.has("aviso") && hit.type !== "email" && hit.type !== "chat") actions.push({ id: "command", title: "Avisar al equipo", command: "aviso", prefill: { page: { href: hit.href, label: hit.title } } });
  if (hit.email) actions.push({ id: "copy", title: "Copiar su correo", text: hit.email, done: "Correo copiado." });
  if (hit.phone) actions.push({ id: "copy", title: "Copiar su teléfono", text: hit.phone, done: "Teléfono copiado." });
  return actions;
}

/** Mientras llega la búsqueda nueva, de la anterior solo se dejan los que siguen coincidiendo con lo escrito. */
export function stillMatching(hits: readonly SearchHit[], query: string): SearchHit[] {
  const needles = foldText(query).split(/\s+/).filter(Boolean);
  return hits.filter((hit) => {
    const text = foldText(`${hit.title} ${hit.subtitle ?? ""}`);
    return needles.every((needle) => text.includes(needle));
  });
}

const TYPE_ORDER: HitType[] = ["contact", "company", "deal", "project", "task", "appointment", "quote", "subscription", "email", "kb", "form", "contentClient", "chat"];

/** Resultados por tipo. El grupo con la mejor coincidencia va primero; a igualdad, el orden de siempre. `first` va delante de todos. */
export function groupHits(hits: readonly SearchHit[], query: string, first?: HitType): { type: HitType; hits: SearchHit[] }[] {
  const score = (group: SearchHit[]) => Math.min(...group.map((hit) => matchScore(query, hit.title) ?? 4));
  return TYPE_ORDER.map((type) => ({ type, hits: hits.filter((hit) => hit.type === type) }))
    .filter((group) => group.hits.length > 0)
    .map((group) => ({ ...group, score: group.type === first ? -1 : score(group.hits) }))
    .sort((a, b) => a.score - b.score)
    .map(({ type, hits: list }) => ({ type, hits: list }));
}

/** Trozos del texto que coinciden con lo escrito, sin perder tildes ni mayúsculas. */
export function highlight(text: string, query: string): { text: string; hit: boolean }[] {
  const chars = [...text];
  const folded = chars.map((char) => foldText(char) || (/\s/.test(char) ? " " : char));
  const joined = folded.join("");
  // Si al quitar tildes cambia el largo (ligaduras, emojis), no se marca nada antes que marcar mal.
  if (joined.length !== chars.length) return [{ text, hit: false }];
  const marks = new Array<boolean>(chars.length).fill(false);
  for (const needle of foldText(query).split(/\s+/).filter(Boolean)) {
    const at = joined.search(new RegExp(`(?<![\\p{L}\\p{N}])${needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "u"));
    const start = at >= 0 ? at : joined.indexOf(needle);
    if (start >= 0) marks.fill(true, start, start + needle.length);
  }
  const out: { text: string; hit: boolean }[] = [];
  chars.forEach((char, index) => {
    const last = out[out.length - 1];
    if (last && last.hit === marks[index]) last.text += char;
    else out.push({ text: char, hit: marks[index] });
  });
  return out;
}

export type NavKey = "ArrowDown" | "ArrowUp" | "ArrowLeft" | "ArrowRight" | "Home" | "End";
export const TILE_COLUMNS = 3;

/**
 * Siguiente fila al pulsar una flecha. `tiles`: cuántas van en cuadrícula de tres columnas (los accesos de «Crear»),
 * detrás de `lead` filas sueltas (la del asistente). En la lista, izquierda y derecha no mueven: devuelven `null` y el campo sigue moviendo su cursor.
 */
export function nextIndex(key: NavKey, index: number, total: number, tiles: number, lead = 0): number | null {
  if (total === 0) return null;
  const tile = index - lead;
  const inTiles = index >= 0 && tile >= 0 && tile < tiles;
  if (key === "Home") return 0;
  if (key === "End") return total - 1;
  if (key === "ArrowLeft") return inTiles ? Math.max(lead, index - 1) : null;
  if (key === "ArrowRight") return inTiles ? Math.min(lead + tiles - 1, index + 1) : null;
  if (index < 0) return key === "ArrowDown" ? 0 : total - 1;
  if (key === "ArrowDown") {
    if (!inTiles) return (index + 1) % total;
    if (tile + TILE_COLUMNS < tiles) return index + TILE_COLUMNS;
    const lastRow = Math.floor((tiles - 1) / TILE_COLUMNS);
    if (Math.floor(tile / TILE_COLUMNS) < lastRow) return lead + tiles - 1;
    return lead + tiles < total ? lead + tiles : 0;
  }
  if (inTiles && tile >= TILE_COLUMNS) return index - TILE_COLUMNS;
  const above = inTiles ? lead - 1 : index - 1;
  return above >= 0 ? above : total - 1;
}

/** ¿Lo escrito es claramente una pregunta? Pide signo de interrogación o una palabra con tilde («cuánto», «qué»…: sin ella, «Como en casa» sería un nombre) seguida de dos más («Qué Rico» también lo es). */
export function isQuestion(text: string): boolean {
  const value = text.trim().normalize("NFC");
  return /^¿.*\p{L}|\p{L}.*\?$/u.test(value) || /^(por |a |de |con |para |en )?(qué|cuáles|cuál|cuántos|cuántas|cuánto|cuánta|cómo|quiénes|quién|dónde|cuándo)\s+\p{L}+\s+\p{L}/iu.test(value);
}

export type TodayItem = { key: string; title: string; subtitle: string; href: string; tone: "danger" | "warning" | "info" };
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Lo que pide atención hoy, de lo más urgente a lo menos y como mucho tres filas. Sale del mismo resumen que la barra lateral. */
export function todayItems(summary: SidebarSummary | null, access: Access, max = 3): TodayItem[] {
  if (!summary) return [];
  const items: TodayItem[] = [];
  const { tasks, deals, appointments, quotes, content } = summary;
  if (tasks && tasks.overdue > 0)
    items.push(
      tasks.overdue === 1 && tasks.top
        ? { key: "tasks", title: tasks.top.title, subtitle: "Tarea vencida", href: `/tasks?task=${encodeURIComponent(tasks.top.id)}`, tone: "danger" }
        : { key: "tasks", title: count(tasks.overdue, "tarea vencida", "tareas vencidas"), subtitle: "Tareas", href: "/tasks", tone: "danger" },
    );
  if (deals && deals.overdue > 0)
    items.push(
      deals.overdue === 1 && deals.top[0]
        ? { key: "deals", title: deals.top[0].title, subtitle: "Seguimiento vencido", href: `/pipeline/${deals.top[0].id}`, tone: "danger" }
        : { key: "deals", title: count(deals.overdue, "deal con seguimiento vencido", "deals con seguimiento vencido"), subtitle: "Pipeline", href: "/pipeline", tone: "danger" },
    );
  const next = appointments?.today[0];
  if (next) {
    const time = new Intl.DateTimeFormat("es-MX", { hour: "numeric", minute: "2-digit", timeZone: summary.timeZone }).format(new Date(next.startTime));
    items.push({ key: "cita", title: next.label, subtitle: `Cita hoy, ${time}`, href: `/appointments/${next.id}`, tone: "info" });
  }
  if (quotes && quotes.expiring > 0) items.push({ key: "quotes", title: count(quotes.expiring, "cotización por vencer", "cotizaciones por vencer"), subtitle: "Cotizaciones", href: "/cotizaciones", tone: "warning" });
  if (content?.overdue) items.push({ key: "content", title: count(content.overdue, "pieza de contenido atrasada", "piezas de contenido atrasadas"), subtitle: "Contenido", href: "/contenido/general", tone: "danger" });
  return items.filter((item) => canOpen(item.href, access)).slice(0, max);
}

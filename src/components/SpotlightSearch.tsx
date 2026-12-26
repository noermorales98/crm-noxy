"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  AiChatIcon,
  AlertCircleIcon,
  ArrowLeft01Icon,
  ArrowUpRight01Icon,
  BarChartIcon,
  Book01Icon,
  BrowserIcon,
  Building04Icon,
  Calendar03Icon,
  CalendarAdd01Icon,
  CalendarCheckIn01Icon,
  Cancel01Icon,
  Copy01Icon,
  FolderKanbanIcon,
  Home01Icon,
  InboxIcon,
  Invoice01Icon,
  Mail01Icon,
  Megaphone01Icon,
  MoreHorizontalIcon,
  RepeatIcon,
  Search01Icon,
  SmileIcon,
  Task01Icon,
  UserAdd01Icon,
  UserMultipleIcon,
} from "@hugeicons/core-free-icons";
import { NAV_ICONS } from "@/src/components/sidebar-parts";
import AskAnswer, { useAsk } from "@/src/components/spotlight/AskAnswer";
import type { CreateRequest } from "@/src/components/spotlight/CreateHost";
import NoticeForm, { type NoticeState } from "@/src/components/spotlight/NoticeForm";
import { useSpotlightSearch } from "@/src/components/spotlight/useSpotlightSearch";
import { Button, useDialog } from "@/src/components/ui";
import { useConfirm } from "@/src/context/ConfirmContext";
import { useToast } from "@/src/context/ToastContext";
import { requestCreate } from "@/src/hooks/useCreateIntent";
import { useKeyboardBox } from "@/src/hooks/useKeyboardBox";
import { useSidebarSummary } from "@/src/hooks/useSidebarSummary";
import { hasPermission } from "@/src/lib/permissions";
import { RECENT_VISITS_KEY, parseRecents, recentsOfOrg } from "@/src/lib/recent-visits";
import { SEARCH_MAX, type HitType, type SearchHit } from "@/src/lib/search-types";
import {
  TILE_COLUMNS,
  actionsFor,
  canOpen,
  commandById,
  createFromText,
  groupHits,
  highlight,
  isQuestion,
  matchCommands,
  matchPages,
  matchScore,
  nextIndex,
  parseOrder,
  todayItems,
  visibleCommands,
  type Access,
  type CommandId,
  type NavKey,
  type Prefill,
  type TodayItem,
} from "@/src/lib/spotlight";

type Icon = typeof Home01Icon;

const HIT_ICON: Record<HitType, Icon> = {
  contact: UserMultipleIcon,
  company: Building04Icon,
  deal: BarChartIcon,
  project: FolderKanbanIcon,
  task: Task01Icon,
  appointment: CalendarCheckIn01Icon,
  quote: Invoice01Icon,
  form: BrowserIcon,
  email: InboxIcon,
  kb: Book01Icon,
  contentClient: Calendar03Icon,
  subscription: RepeatIcon,
  chat: AiChatIcon,
};
const HIT_GROUP: Record<HitType, string> = {
  contact: "Contactos",
  company: "Empresas",
  deal: "Deals",
  project: "Entregas",
  task: "Tareas",
  appointment: "Citas",
  quote: "Cotizaciones",
  form: "Formularios",
  email: "Correos",
  kb: "Docs",
  contentClient: "Contenido",
  subscription: "Suscripciones",
  chat: "Tus chats",
};
const COMMAND_ICON: Record<CommandId, Icon> = {
  correo: Mail01Icon,
  aviso: Megaphone01Icon,
  tarea: Task01Icon,
  cita: CalendarAdd01Icon,
  contacto: UserAdd01Icon,
  empresa: Building04Icon,
  deal: BarChartIcon,
  cotizacion: Invoice01Icon,
  proyecto: FolderKanbanIcon,
  pieza: Calendar03Icon,
};
const TONE: Record<TodayItem["tone"], string> = { danger: "text-danger", warning: "text-warning", info: "text-text-secondary-strong" };

type Row = {
  key: string;
  title: string;
  /** Lo escrito por la persona, en negrita detrás del título. */
  typed?: string;
  subtitle?: string;
  icon: Icon;
  iconClass?: string;
  /** Pantalla a la que lleva: también se puede abrir en otra pestaña con ⌘ Intro. */
  href?: string;
  /** Resultado con acciones propias («⋯» o flecha derecha). */
  hit?: SearchHit;
  run: () => void;
};
type Group = { key: string; label: string; rows: Row[]; tiles?: boolean };
type View = { name: "search" } | { name: "actions"; hit: SearchHit } | { name: "notice"; prefill: Prefill } | { name: "ask" };

/** Con Intro mantenido, las repeticiones caerían en la ventana que se abre y la guardarían: se ignoran hasta soltar la tecla. */
function swallowHeldEnter() {
  const block = (event: KeyboardEvent) => {
    if (event.key === "Enter" && event.repeat) {
      event.preventDefault();
      event.stopPropagation();
    }
  };
  const release = () => {
    document.removeEventListener("keydown", block, true);
    window.removeEventListener("keyup", release, true);
    window.removeEventListener("blur", release);
  };
  document.addEventListener("keydown", block, true);
  window.addEventListener("keyup", release, true);
  window.addEventListener("blur", release);
}

function readRecents(org: string | null | undefined) {
  try {
    return recentsOfOrg(parseRecents(window.localStorage.getItem(RECENT_VISITS_KEY)), org);
  } catch {
    return [];
  }
}

/** Buscador del CRM (⌘K): encuentra, abre, crea y avisa. Tarjeta centrada en escritorio; pantalla completa con el campo abajo en el teléfono. */
export default function SpotlightSearch({ onClose, onCreate }: { onClose: () => void; onCreate: (request: CreateRequest) => void }) {
  const id = useId();
  const router = useRouter();
  const pathname = usePathname() ?? "/";
  const { data: session } = useSession();
  const { addToast } = useToast();
  const { confirm } = useConfirm();
  const access = useMemo<Access>(() => ({ role: session?.role, permissions: session?.permissions }), [session?.role, session?.permissions]);
  const canAsk = hasPermission(access.role, access.permissions, "assistant");

  const [query, setQuery] = useState("");
  const [view, setView] = useState<View>({ name: "search" });
  /** Lo buscado antes de entrar en las acciones de un resultado, para volver a ello. */
  const [searched, setSearched] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const [recents] = useState(() => readRecents(session?.currentOrganizationId));
  const notice = useRef<NoticeState>("empty");
  const onNoticeState = useCallback((state: NoticeState) => {
    notice.current = state;
  }, []);

  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const keyboard = useKeyboardBox(true);
  const { summary } = useSidebarSummary(pathname);
  const search = useSpotlightSearch(view.name === "search" ? query : "");
  const { thread, asking, conversationId, ask } = useAsk();

  const show = (next: View, text = "") => {
    setView(next);
    setQuery(text);
    setPicked(null);
  };
  const leaveNotice = async () => {
    if (notice.current === "sending") return false; // Ya va en camino: cerrar no lo pararía.
    if (notice.current === "empty") return true;
    return confirm({ title: "¿Descartar el aviso?", description: notice.current === "unsure" ? "El último intento falló y puede que sí se enviara. Míralo en la campana." : "Este texto no se ha enviado.", confirmText: "Descartar", cancelText: "Seguir escribiendo", variant: "warning" });
  };
  const back = async () => {
    if (view.name === "notice" && !(await leaveNotice())) return;
    notice.current = "empty";
    show({ name: "search" }, searched);
  };
  const close = async () => {
    if (view.name === "notice" && !(await leaveNotice())) return;
    onClose();
  };
  // Escape deshace un paso: primero vuelve a la búsqueda y luego cierra.
  useDialog(panelRef, true, () => void (view.name === "search" ? close() : back()));

  const hasField = view.name !== "notice";
  useEffect(() => {
    if (hasField) inputRef.current?.focus();
  }, [hasField, view.name]);

  const go = (href: string) => {
    router.push(href);
    onClose();
  };
  const runCommand = (command: CommandId, prefill?: Prefill) => {
    const { page } = commandById(command);
    if (command === "aviso") {
      if (view.name === "search") setSearched(query);
      return show({ name: "notice", prefill: prefill ?? {} });
    }
    if (command === "cotizacion") return go(page);
    // En la pantalla que ya enseña esa lista, la ventana la abre ella: así lo nuevo aparece al guardar.
    const host = command === "proyecto" ? "/projects" : page;
    if (command === "pieza" || pathname === host) requestCreate(command, host, router.push, prefill);
    else onCreate({ kind: command, prefill });
    onClose();
  };
  const openActions = (hit: SearchHit) => {
    setSearched(query);
    show({ name: "actions", hit });
  };
  /** Abre la conversación sin enviar nada: la pregunta se escribe después. */
  const openAsk = () => {
    setSearched("");
    show({ name: "ask" });
  };
  const askAi = (question: string) => {
    setSearched(query);
    show({ name: "ask" });
    void ask(question);
  };
  const copy = async (text: string, done: string) => {
    try {
      await navigator.clipboard.writeText(text);
      addToast(done, "success");
      onClose();
    } catch {
      addToast("No se pudo copiar.", "error");
    }
  };

  const text = query.trim();
  const order = view.name === "search" && text ? parseOrder(text, access) : null;
  // Una orden («aviso ¿alguien me cubre?») manda sobre la pregunta, y lo ya preguntado no se reenvía con otro Intro al volver.
  const question = canAsk && view.name === "search" && !order && isQuestion(text) && !thread.some((message) => message.role === "user" && message.text === text);
  const groups: Group[] = [];
  const add = (key: string, label: string, rows: Row[], tiles?: boolean) => {
    if (rows.length > 0) groups.push({ key, label, rows, tiles });
  };

  if (view.name === "actions") {
    const rows = actionsFor(view.hit, access)
      .filter((action) => !text || matchScore(text, action.title) !== null)
      .map((action): Row => {
        const key = `${action.id}:${action.title}`;
        if (action.id === "open") return { key, title: action.title, icon: ArrowUpRight01Icon, href: action.href, run: () => go(action.href) };
        if (action.id === "copy") return { key, title: action.title, subtitle: action.text, icon: Copy01Icon, run: () => void copy(action.text, action.done) };
        return { key, title: action.title, subtitle: action.command === "correo" ? action.prefill.to : undefined, icon: COMMAND_ICON[action.command], run: () => runCommand(action.command, action.prefill) };
      });
    add("actions", `Acciones de ${view.hit.title}`, rows);
  } else if (view.name === "search" && !text) {
    if (canAsk) add("ask-open", "Asistente", [{ key: "ask-open", title: "Preguntar al asistente", subtitle: thread.length > 0 ? "Sigue la conversación" : "Escribe tu duda y te responde aquí", icon: SmileIcon, iconClass: "text-action-ink", run: openAsk }]);
    add(
      "create",
      "Crear y enviar",
      visibleCommands(access)
        .filter((command) => command.short)
        .map((command) => ({ key: `command:${command.id}`, title: command.short!, icon: COMMAND_ICON[command.id], run: () => runCommand(command.id) })),
      true,
    );
    add("today", "Para hoy", todayItems(summary, access).map((item) => ({ key: `today:${item.key}`, title: item.title, subtitle: item.subtitle, icon: item.key === "cita" ? CalendarCheckIn01Icon : AlertCircleIcon, iconClass: TONE[item.tone], href: item.href, run: () => go(item.href) })));
    add(
      "recent",
      "Recientes",
      recents
        .filter((visit) => visit.href !== pathname && canOpen(visit.href, access))
        .slice(0, 5)
        .map((visit) => ({ key: `recent:${visit.href}`, title: visit.label, icon: NAV_ICONS[visit.root] ?? Home01Icon, href: visit.href, run: () => go(visit.href) })),
    );
  } else if (view.name === "search") {
    const commands = matchCommands(text, access);
    const pages = matchPages(text, access);
    const commandRow = ({ item }: (typeof commands)[number]): Row => ({ key: `command:${item.id}`, title: item.title, icon: COMMAND_ICON[item.id], run: () => runCommand(item.id) });
    const pageRow = ({ item }: (typeof pages)[number]): Row => ({ key: `page:${item.href}`, title: item.title, subtitle: item.subtitle, icon: NAV_ICONS[item.href] ?? NAV_ICONS[`/${item.href.split("/")[1]}`] ?? Home01Icon, href: item.href, run: () => go(item.href) });
    const orderRows = order ? [{ key: `order:${order.command.id}`, title: `${order.command.title}: `, typed: order.text, subtitle: "Abre la ventana ya rellena", icon: COMMAND_ICON[order.command.id], run: () => runCommand(order.command.id, order.prefill) }] : [];

    const askRows: Row[] = [{ key: "ask", title: "Preguntar al asistente: ", typed: text, icon: SmileIcon, iconClass: "text-action-ink", run: () => askAi(text) }];
    if (question) add("ask", "Asistente", askRows);

    // Lo que se llama como lo escrito va arriba; lo que solo coincide por palabras relacionadas, debajo de los resultados.
    add("order", "Acción", orderRows);
    add("pages", "Ir a", pages.filter((page) => page.score < 3).slice(0, 4).map(pageRow));
    add("commands", "Acciones", commands.filter((command) => command.score < 3).slice(0, 4).map(commandRow));
    // En el asistente se buscan sobre todo chats: su grupo va delante.
    for (const group of groupHits(search.hits, text, pathname.startsWith("/assistant") ? "chat" : undefined))
      add(group.type, HIT_GROUP[group.type], group.hits.map((hit) => ({ key: `${hit.type}:${hit.id}`, title: hit.title, subtitle: hit.subtitle, icon: HIT_ICON[hit.type], href: hit.href, hit: hit.id === "kb-all" || hit.type === "chat" ? undefined : hit, run: () => go(hit.href) })));
    add("related", "Relacionado", [...commands.filter((command) => command.score === 3).slice(0, 3).map(commandRow), ...pages.filter((page) => page.score === 3).slice(0, 3).map(pageRow)]);
    if (!groups.some((group) => group.key !== "ask") && !search.loading)
      add("create-text", "Crear con ese texto", createFromText(text, access).map((item) => ({ key: `create:${item.command.id}`, title: `${item.command.title}: `, typed: item.text, icon: COMMAND_ICON[item.command.id], run: () => runCommand(item.command.id, item.prefill) })));
    if (canAsk && !question) add("ask", "Asistente", askRows);
  }

  const rows = groups.flatMap((group) => group.rows);
  const tilesAt = groups.findIndex((group) => group.tiles);
  const tiles = tilesAt < 0 ? 0 : groups[tilesAt].rows.length;
  const lead = groups.slice(0, Math.max(0, tilesAt)).reduce((sum, group) => sum + group.rows.length, 0);
  const found = search.hits.length;
  // Mientras se busca no se elige sola la fila de la IA: un Intro rápido no debe gastar una pregunta sin querer. Si lo escrito es una pregunta, sí.
  const automatic = rows[0]?.key === "ask" && !question ? undefined : rows[0];
  const active = rows.find((row) => row.key === picked) ?? automatic;
  const activeIndex = active ? rows.indexOf(active) : -1;
  const rowId = (row: Row) => `${id}-row-${rows.indexOf(row)}`;

  useEffect(() => {
    if (!picked) {
      listRef.current?.scrollTo({ top: 0 });
      return;
    }
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [picked, activeIndex]);

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter") {
      event.preventDefault();
      if (event.repeat) return;
      if (view.name === "ask") {
        if (!text || asking) return;
        void ask(text);
        setQuery("");
        return;
      }
      if (!active) return;
      if ((event.metaKey || event.ctrlKey) && active.href) {
        window.open(active.href, "_blank", "noopener");
        return;
      }
      swallowHeldEnter();
      active.run();
      return;
    }
    if (event.key === "Backspace" && !query && (view.name === "actions" || view.name === "ask")) {
      event.preventDefault();
      void back();
      return;
    }
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || view.name === "ask") return;
    const atEnd = event.currentTarget.selectionStart === query.length && event.currentTarget.selectionEnd === query.length;
    if (event.key === "ArrowRight" && view.name === "search" && active?.hit && atEnd) {
      event.preventDefault();
      openActions(active.hit);
      return;
    }
    if (event.key === "ArrowLeft" && view.name === "actions" && !query) {
      event.preventDefault();
      void back();
      return;
    }
    if (!["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight"].includes(event.key)) return;
    const next = nextIndex(event.key as NavKey, activeIndex, rows.length, tiles, lead);
    if (next === null) return;
    event.preventDefault();
    setPicked(rows[next].key);
  };

  const marked = (value: string): ReactNode =>
    text && view.name === "search"
      ? highlight(value, text).map((part, index) => (part.hit ? <mark key={index} className="bg-transparent font-semibold text-text-primary">{part.text}</mark> : part.text))
      : value;

  const renderTile = (row: Row) => (
    <div key={row.key} id={rowId(row)} role="row" aria-selected={row === active} onMouseMove={() => row !== active && setPicked(row.key)} onClick={row.run} className={`flex cursor-pointer rounded-control border border-line text-text-primary transition-colors duration-150 motion-reduce:transition-none ${row === active ? "bg-nav-active" : "active:bg-nav-hover"}`}>
      <div role="gridcell" className="flex min-w-0 flex-1 items-center gap-2 px-3 text-sm font-medium max-lg:min-h-16 max-lg:flex-col max-lg:justify-center max-lg:gap-1 max-lg:px-1 lg:min-h-10">
        <HugeiconsIcon icon={row.icon} size={18} aria-hidden="true" className="shrink-0 text-action-ink" />
        <span className="max-w-full truncate">{row.title}</span>
      </div>
    </div>
  );

  const renderRow = (row: Row) => {
    const selected = row === active;
    return (
      <div key={row.key} id={rowId(row)} role="row" aria-selected={selected} onMouseMove={() => row !== active && setPicked(row.key)} className={`flex items-center rounded-control ${selected ? "bg-nav-active" : ""}`}>
        <div
          role="gridcell"
          onClick={(event) => {
            if ((event.metaKey || event.ctrlKey) && row.href) window.open(row.href, "_blank", "noopener");
            else row.run();
          }}
          className="flex min-h-13 min-w-0 flex-1 cursor-pointer items-center gap-3 px-3 py-1.5 lg:min-h-11"
        >
          <HugeiconsIcon icon={row.icon} size={18} aria-hidden="true" className={`shrink-0 ${row.iconClass ?? "text-text-secondary-strong"}`} />
          <span className="min-w-0 flex-1 lg:flex lg:items-baseline lg:gap-2">
            <span className="block truncate text-sm text-text-primary lg:max-w-[70%] lg:shrink-0">{row.typed ? <>{row.title}<span className="font-semibold">{row.typed}</span></> : marked(row.title)}</span>
            {row.subtitle && <span className="block min-w-0 truncate text-xs text-text-secondary-strong">{marked(row.subtitle)}</span>}
          </span>
        </div>
        {row.hit && (
          <div role="gridcell" className="shrink-0">
            <button
              type="button"
              tabIndex={-1}
              onClick={() => openActions(row.hit!)}
              aria-label={`Acciones de ${row.title}`}
              title="Acciones"
              className={`flex size-11 items-center justify-center rounded-control text-text-secondary-strong hover:text-text-primary lg:size-10 ${selected ? "" : "lg:invisible"}`}
            >
              <HugeiconsIcon icon={MoreHorizontalIcon} size={18} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    );
  };

  const noResults = view.name === "search" && Boolean(text) && !search.loading && !search.error && !groups.some((group) => !["create-text", "ask"].includes(group.key));
  const status =
    view.name === "search" && text && !search.loading && !search.error ? (noResults ? "Sin resultados" : `${rows.length} opciones, ${found} ${found === 1 ? "resultado" : "resultados"}`) : "";
  const placeholder = view.name === "ask" ? (thread.length > 0 ? "Sigue preguntando…" : "Escribe tu pregunta") : view.name === "actions" ? "Elige una acción" : canAsk ? "Busca o pregunta algo" : "Busca o escribe qué hacer";
  const deep = view.name === "actions" || view.name === "ask";

  return (
    <div
      style={keyboard ? { top: keyboard.top, height: keyboard.height, bottom: "auto" } : undefined}
      className="fixed inset-0 z-[95] flex justify-center max-lg:bg-surface-elevated lg:items-start lg:px-4 lg:pt-[12vh]"
    >
      <div aria-hidden="true" onClick={() => void close()} className="absolute inset-0 bg-brand-obsidian/35 max-lg:hidden" />
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Buscar y hacer"
        className={`relative flex w-full min-h-0 flex-col overflow-hidden bg-surface-elevated text-text-primary outline-none! max-lg:h-full max-lg:pt-[env(safe-area-inset-top)] ${keyboard ? "" : "max-lg:pb-[env(safe-area-inset-bottom)]"} crm-menu-enter lg:max-h-[min(34rem,76vh)] lg:max-w-2xl lg:rounded-surface lg:border lg:border-line lg:shadow-overlay`}
      >
        {hasField && (
          // El campo va primero para el teclado y el lector de pantalla; en el teléfono se pinta abajo, junto al pulgar.
          <div className="flex shrink-0 items-center gap-1 border-line px-2 max-lg:order-last max-lg:border-t max-lg:py-2 lg:h-14 lg:border-b">
            {deep ? (
              <button type="button" onClick={() => void back()} aria-label="Volver a buscar" className="flex size-11 shrink-0 items-center justify-center rounded-control text-text-secondary-strong hover:bg-nav-hover hover:text-text-primary lg:size-10">
                <HugeiconsIcon icon={ArrowLeft01Icon} size={18} aria-hidden="true" />
              </button>
            ) : (
              <span className="flex size-11 shrink-0 items-center justify-center lg:size-10">
                <HugeiconsIcon icon={Search01Icon} size={18} aria-hidden="true" className="text-text-secondary-strong" />
              </span>
            )}
            <input
              ref={inputRef}
              value={query}
              maxLength={view.name === "ask" ? 2000 : SEARCH_MAX}
              onChange={(event) => {
                setQuery(event.target.value);
                setPicked(null);
              }}
              onKeyDown={onKeyDown}
              placeholder={placeholder}
              aria-label={view.name === "ask" ? "Pregunta para el asistente" : view.name === "actions" ? `Acciones de ${view.hit.title}` : "Buscar o hacer algo en el CRM"}
              {...(view.name === "ask" ? {} : { role: "combobox", "aria-expanded": rows.length > 0, "aria-haspopup": "grid" as const, "aria-controls": `${id}-list`, "aria-autocomplete": "list" as const, "aria-activedescendant": active ? rowId(active) : undefined })}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint={view.name === "ask" ? "send" : "go"}
              className="min-h-11 min-w-0 flex-1 border-none bg-transparent lg:min-h-10 text-base text-text-primary outline-none placeholder:text-text-secondary-strong"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setPicked(null);
                  inputRef.current?.focus();
                }}
                className="min-h-11 shrink-0 rounded-control px-3 text-sm font-medium text-text-secondary-strong hover:bg-nav-hover hover:text-text-primary lg:min-h-10"
              >
                Borrar
              </button>
            )}
            <button type="button" onClick={() => void close()} aria-label="Cerrar" className="flex size-11 shrink-0 items-center justify-center rounded-control text-text-secondary-strong hover:bg-nav-hover hover:text-text-primary lg:size-10">
              <HugeiconsIcon icon={Cancel01Icon} size={18} aria-hidden="true" />
            </button>
          </div>
        )}

        {view.name === "notice" ? (
          <NoticeForm prefill={view.prefill} onBack={() => void back()} onSent={onClose} onState={onNoticeState} />
        ) : (
          <div ref={listRef} className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain scroll-py-2">
            {view.name === "ask" ? (
              <AskAnswer thread={thread} asking={asking} conversationId={conversationId} onClose={onClose} />
            ) : (
              // `mt-auto`: con poco contenido, en el teléfono queda pegado al campo y no arriba del todo.
              <div className="p-2 max-lg:mt-auto">
                {search.error && (
                  <div role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm text-text-primary">
                    <span className="min-w-0 flex-1">{search.error} Las acciones siguen disponibles.</span>
                    <Button variant="outline" size="sm" onClick={search.retry}>Reintentar</Button>
                  </div>
                )}
                {noResults && <p className="px-3 pb-1 pt-3 text-sm text-text-primary">Sin resultados para «{text}».</p>}
                <div id={`${id}-list`} role="grid" aria-label={view.name === "actions" ? `Acciones de ${view.hit.title}` : "Resultados y acciones"} aria-busy={search.loading}>
                  {groups.map((group) => (
                    <div key={group.key} role="rowgroup" aria-label={group.label} className="pb-1">
                      <div aria-hidden="true" className="truncate px-3 pb-1 pt-2 text-xs font-medium text-text-secondary-strong">{group.label}</div>
                      {group.tiles ? <div role="presentation" className="grid gap-2 px-1 pb-1" style={{ gridTemplateColumns: `repeat(${TILE_COLUMNS}, minmax(0, 1fr))` }}>{group.rows.map(renderTile)}</div> : group.rows.map(renderRow)}
                    </div>
                  ))}
                </div>
                {search.loading && found === 0 && (
                  <div aria-hidden="true" className="px-3 py-2">
                    {[56, 40, 48].map((width) => (
                      <div key={width} className="flex h-11 items-center gap-3">
                        <span className="size-5 rounded-control bg-surface-sidebar motion-safe:animate-pulse" />
                        <span className="h-3 rounded-control bg-surface-sidebar motion-safe:animate-pulse" style={{ width: `${width}%` }} />
                      </div>
                    ))}
                  </div>
                )}
                {search.failed.length > 0 && (
                  <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm text-text-secondary-strong">
                    <span className="min-w-0 flex-1">No se pudo buscar en {search.failed.map((type) => HIT_GROUP[type]).join(", ")}.</span>
                    <Button variant="outline" size="sm" onClick={search.retry}>Reintentar</Button>
                  </div>
                )}
                {view.name === "actions" && rows.length === 0 && <p className="px-3 py-4 text-sm text-text-secondary-strong">Ninguna acción se llama así.</p>}
              </div>
            )}
          </div>
        )}

        <p role="status" className="sr-only">{status}</p>
        {hasField && (
          <div aria-hidden="true" className="hidden shrink-0 items-center gap-4 border-t border-line px-4 py-2 text-xs text-text-secondary-strong lg:flex">
            {view.name === "ask" ? (
              <Hint keys="↵">enviar</Hint>
            ) : (
              <>
                <Hint keys="↑ ↓">moverse</Hint>
                <Hint keys="↵">{active?.href ? "abrir" : "elegir"}</Hint>
                {active?.hit && view.name === "search" && <Hint keys="→">acciones</Hint>}
                {active?.href && <Hint keys="⌘ ↵">otra pestaña</Hint>}
              </>
            )}
            <span className="flex-1" />
            <Hint keys="esc">{deep ? "volver" : "cerrar"}</Hint>
          </div>
        )}
      </div>
    </div>
  );
}

function Hint({ keys, children }: { keys: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <kbd className="rounded border border-line px-1.5 font-sans text-xs">{keys}</kbd>
      {children}
    </span>
  );
}

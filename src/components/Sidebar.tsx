"use client";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { usePathname, useRouter } from "next/navigation";
import {
  Fragment,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Add01Icon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  ChartIncreaseIcon,
  Clock01Icon,
  LibraryIcon,
  Briefcase01Icon,
  Mail01Icon,
  Megaphone01Icon,
  Home01Icon,
  Search01Icon,
  SidebarLeftIcon,
  SidebarRightIcon,
} from "@hugeicons/core-free-icons";
import { useGlobalSearch } from "@/src/context/SearchContext";
import AccountMenu from "@/src/components/AccountMenu";
import NotificationsMenu from "@/src/components/NotificationsMenu";
import { AssistantNav } from "@/src/components/context-navs";
import { useOptionalEmailContext } from "@/src/context/EmailContext";
import { ContextContent } from "@/src/components/ContextContent";
import ContentMiniMonth from "@/src/components/content/ContentMiniMonth";
import { isContentCalendarPath } from "@/src/lib/content-month";
import SettingsSidebar from "@/src/components/SettingsSidebar";
import { KbRootActions } from "@/src/components/kb/KbRootActions";
import { CountBadge, ICON_SIZE, NAV_ICONS, NavLeaf, groupLabelClass } from "@/src/components/sidebar-parts";
import SidebarBrandList from "@/src/components/sidebar/SidebarBrandList";
import ShortcutsDialog from "@/src/components/sidebar/ShortcutsDialog";
import { useSidebarMotion } from "@/src/components/sidebar/useSidebarMotion";
import SidebarSwitchNotice from "@/src/components/sidebar/SidebarSwitchNotice";
import { useHeader } from "@/src/context/HeaderContext";
import { RECENT_VISITS_KEY, parseRecents, pushRecent, recentRootFor, recentsOfOrg, visitOwner, visibleRecents, type RecentVisit } from "@/src/lib/recent-visits";
import { useThemeBoot } from "@/src/context/CrmThemeContext";
import { useSidebarSummary } from "@/src/hooks/useSidebarSummary";
import { listHints, modeAlert, type Tone } from "@/src/lib/sidebar-insights";
import { play } from "cuelume";
import { NEW_CHAT_PATH, announceNewChat, isPlainClick } from "@/src/lib/new-chat-view";
import type { ModulePermissions, RoleName } from "@/src/lib/permissions";
import {
  MODE_STORAGE_KEY,
  SIDEBAR_COLLAPSED_STORAGE_KEY,
  activeNavHref,
  CONTEXT_OWNER_HREF,
  contextPanelFor,
  isAssistantShortcut,
  isCollapseShortcut,
  isSettingsRoute,
  modeForPath,
  modeHome,
  modeShortcutIndex,
  resolveMode,
  visibleModes,
  type NavEntry,
  type NavMode,
} from "@/src/lib/crm-navigation";

// ─── Sidebar por modos (marco claro) ─────────────────────────────────────────────
// Ancho: 272px desplegada, 64px como riel (⌘B). Arriba, contraer (siempre en la misma esquina) y los avisos; el
// buscador ⌘K; la franja de modos (Trabajo, Ventas, Correo, Biblioteca, Contenido e IA), cada uno con un punto si
// tiene algo pendiente aunque no esté abierto; el nombre del modo y su lista plana; «Recientes». Abajo, la tarjeta de
// marca y cuenta (en el riel, el isotipo en el mismo sitio). Las listas propias de Correo, Docs, Bóveda y Contenido
// se abren bajo su fila, en esta misma sidebar. Medidas: tokens --sb-* de globals.css (skill sidebar-polish).

const MODE_ICONS: Record<NavMode, typeof Home01Icon> = {
  work: Briefcase01Icon,
  sales: ChartIncreaseIcon,
  spaces: Mail01Icon, // Correo
  knowledge: LibraryIcon, // Biblioteca (Docs y Bóveda)
  content: Megaphone01Icon,
};

const DOT_TONE: Record<Tone, string> = {
  danger: "bg-danger",
  warning: "bg-warning",
  info: "bg-action-primary",
};

const HINT_TONE: Record<Tone, string> = {
  danger: "bg-danger-soft text-danger",
  warning: "bg-warning-soft text-warning",
  info: "bg-nav-active text-[var(--nav-active-ink)]",
};

interface SidebarProps {
  variant?: "docked" | "floating" | "pinned";
  onNavigate?: () => void;
  /** Control a la derecha de la marca (en el asistente: fijar/soltar). */
  headerControl?: ReactNode;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName);
}

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

// Sin almacenamiento, la preferencia dura lo que la pestaña (se guarda aquí).
const memoryStorage = new Map<string, string>();
const STORAGE_EVENT = "noxy:sidebar-storage";

function writeStorage(key: string, value: string) {
  memoryStorage.set(key, value);
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Sin almacenamiento la preferencia dura la sesión.
  }
  window.dispatchEvent(new Event(STORAGE_EVENT));
}

function subscribeStorage(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(STORAGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(STORAGE_EVENT, onChange);
  };
}

/**
 * Lee una preferencia guardada como estado externo (useSyncExternalStore): en el servidor y en la primera pintura
 * es `null`, así el HTML coincide; luego vale lo guardado y se actualiza al escribirla (aquí o en otra pestaña).
 */
function useStoredValue(key: string): string | null {
  return useSyncExternalStore(
    subscribeStorage,
    () => readStorage(key) ?? memoryStorage.get(key) ?? null,
    () => null,
  );
}

/** Nombre de la ficha abierta: el título que puso la pantalla o, si no puso ninguno, su encabezado principal. */
function pageHeading(): string {
  const heading = document.querySelector("main h1");
  return heading?.textContent?.replace(/\s+/g, " ").trim().slice(0, 80) ?? "";
}

/**
 * Guarda la ficha o la pantalla del menú abierta y devuelve las últimas visitas (Recientes).
 * `screenLabel`: nombre en el menú de la pantalla abierta, si la ruta es justo un destino (Pipeline, Contactos…).
 */
function useRecentVisits(pathname: string, screenLabel: string | null, org: string | null): RecentVisit[] {
  const { config } = useHeader();
  const raw = useStoredValue(RECENT_VISITS_KEY);
  const recents = useMemo(() => recentsOfOrg(parseRecents(raw), org), [raw, org]);
  const owner = useRef<{ pathname: string; org: string | null } | null>(null);
  const headerTitle = typeof config.title === "string" ? config.title.trim() : "";
  useEffect(() => {
    owner.current = visitOwner(owner.current, pathname, org);
    if (owner.current.org !== org) return;
    const save = (label: string, root: string) => {
      const list = parseRecents(readStorage(RECENT_VISITS_KEY) ?? memoryStorage.get(RECENT_VISITS_KEY) ?? null);
      if (list[0]?.href === pathname && list[0]?.label === label && list[0]?.org === (org ?? undefined)) return;
      writeStorage(RECENT_VISITS_KEY, JSON.stringify(pushRecent(list, { href: pathname, label, root, ...(org ? { org } : {}) })));
    };
    if (screenLabel) {
      save(screenLabel, pathname);
      return;
    }
    const root = recentRootFor(pathname);
    if (!root) return;
    if (headerTitle) {
      save(headerTitle, root);
      return;
    }
    // La ficha carga sus datos después de la ruta: se espera a su encabezado (como mucho ~4 s).
    let tries = 0;
    const timer = window.setInterval(() => {
      const label = pageHeading();
      if (label || ++tries > 16) {
        window.clearInterval(timer);
        if (label) save(label, root);
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [pathname, headerTitle, screenLabel, org]);
  return recents;
}

const ICON_BUTTON =
  "flex size-11 lg:size-9 lg:!min-h-9 lg:!min-w-9 shrink-0 items-center justify-center rounded-control border border-transparent hover:border-line text-text-secondary-strong outline-none transition-colors duration-150 hover:bg-nav-hover hover:text-text-primary focus-visible:ring-2 focus-visible:ring-focus motion-reduce:transition-none";

/** En Ajustes y Perfil la sidebar principal no aparece: manda la propia de Ajustes. */
export default function Sidebar(props: SidebarProps) {
  const pathname = usePathname() ?? "/";
  return isSettingsRoute(pathname) ? <SettingsSidebar variant={props.variant} onNavigate={props.onNavigate} /> : <MainSidebar {...props} />;
}

function MainSidebar({ variant = "docked", onNavigate, headerControl }: SidebarProps) {
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  const { data: session } = useSession();
  const { openSearch } = useGlobalSearch();
  const boot = useThemeBoot();
  const asideRef = useRef<HTMLElement>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [tip, setTip] = useState<{ label: string; top: number; left: number; below?: boolean } | null>(null);

  const { summary, failed: summaryFailed, retry: retrySummary } = useSidebarSummary(pathname);
  // Correos sin leer de verdad, no avisos: así coincide con la lista de Correo.
  const unreadEmailCount = useOptionalEmailContext()?.unreadCount ?? 0;
  const role = session?.role as RoleName | undefined;
  const permissions = session?.permissions as ModulePermissions | undefined;
  const modes = visibleModes(role, permissions);
  // Si la ruta es justo un destino del menú, «Recientes» la guarda con su nombre del menú.
  const screenLabel = modes.flatMap((mode) => mode.groups.flatMap((group) => group.items)).find((item) => item.href === pathname)?.label ?? null;
  const recents = useRecentVisits(pathname, screenLabel, session?.currentOrganizationId ?? null);

  // ── Modo: lo manda la ruta; en rutas sin modo (Ajustes, Perfil), el último elegido ──
  // Lo guardado es el modo de la última pantalla con modo (o el último elegido): en rutas sin modo se queda ese.
  const stored = useStoredValue(MODE_STORAGE_KEY);
  // La elección manual vale solo para la ruta en que se hizo; al navegar manda de nuevo la ruta.
  const [picked, setPicked] = useState<{ mode: NavMode; path: string } | null>(null);
  const routeMode = modeForPath(pathname);
  const onAssistant = pathname === "/assistant" || pathname.startsWith("/assistant/");
  // Al cambiar de pantalla se olvida la elección: volver a la misma ruta no debe recuperarla.
  const [pickedOn, setPickedOn] = useState(pathname);
  if (pickedOn !== pathname) {
    // Un chat nuevo recibe su dirección al terminar la primera respuesta: no es cambiar de pantalla, y el menú abierto sigue abierto.
    const chatGotItsAddress = pickedOn === NEW_CHAT_PATH && pathname.startsWith("/assistant/");
    setPickedOn(pathname);
    setPicked(chatGotItsAddress && picked ? { ...picked, path: pathname } : null);
  }
  useEffect(() => {
    if (routeMode) writeStorage(MODE_STORAGE_KEY, routeMode);
  }, [routeMode]);
  const wanted = picked && picked.path === pathname ? picked.mode : resolveMode(pathname, stored);
  const activeMode = modes.find((mode) => mode.key === wanted)?.key ?? modes[0]?.key ?? null;
  const groups = modes.find((mode) => mode.key === activeMode)?.groups ?? [];
  const canCollapse = variant === "docked";
  const collapsedPref = useStoredValue(SIDEBAR_COLLAPSED_STORAGE_KEY) === "1";
  const collapsed = canCollapse && collapsedPref;
  // Elegir un modo abre su primera pantalla (Trabajo → Inicio, Ventas → Pipeline…), decisión de la dueña 2026-12-17.
  // Si ya estás en una pantalla de ese modo, solo vuelve a su lista: no te saca de donde estás.
  const pickMode = (mode: NavMode) => {
    // En el asistente, la pestaña abierta alterna entre sus chats y el menú del modo.
    // En el riel no se ve ese cambio, así que ahí no alterna: al desplegar la barra saldrían los chats, como siempre.
    const backToOwnList = onAssistant && (collapsed ? mode === routeMode : picked?.mode === mode);
    setPicked(backToOwnList ? null : { mode, path: pathname });
    writeStorage(MODE_STORAGE_KEY, mode);
    if (mode === routeMode) return;
    const def = modes.find((item) => item.key === mode);
    const home = def ? modeHome(def) : null;
    if (!home || home === pathname) return;
    router.push(home);
    setTip(null);
    onNavigate?.();
  };

  // El destino más específico de todos los modos marca la fila activa.
  const allHrefs = modes.flatMap((mode) => mode.groups.flatMap((group) => group.items.map((item) => item.href)));
  // Rutas de un espacio que no cuelgan de su href (campañas, clientes de contenido) marcan su destino.
  const spaceFallback = contextPanelFor(pathname) === "mail" ? "/emails" : null;
  const rawLeaf = activeNavHref(pathname, allHrefs);
  // Las páginas de un cliente de contenido pertenecen al calendario, no al resumen.
  const contentCalendarRoute = rawLeaf === "/contenido" && pathname.startsWith("/contenido/") && !/^\/contenido\/(clientes|recordatorios)(\/|$)/.test(pathname);
  const routeLeaf = contentCalendarRoute ? "/contenido/general" : (rawLeaf ?? (spaceFallback && allHrefs.includes(spaceFallback) ? spaceFallback : null));
  const activeLeaf = routeLeaf;
  const tablistRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  // La escucha de ⌥1…5 lee siempre los modos y el elegir de este render.
  const modesRef = useRef(modes);
  const pickModeRef = useRef(pickMode);
  useEffect(() => {
    modesRef.current = modes;
    pickModeRef.current = pickMode;
  });

  // ── Riel (solo la sidebar acoplada de escritorio) ─────────────────────────────

  const toggleCollapsed = useCallback(() => {
    const wasCollapsed = (readStorage(SIDEBAR_COLLAPSED_STORAGE_KEY) ?? memoryStorage.get(SIDEBAR_COLLAPSED_STORAGE_KEY)) === "1";
    writeStorage(SIDEBAR_COLLAPSED_STORAGE_KEY, wasCollapsed ? "0" : "1");
    setTip(null);
    setNotifOpen(false);
  }, []);

  useEffect(() => {
    if (!canCollapse) return;
    const onKey = (event: KeyboardEvent) => {
      if (
        isCollapseShortcut({
          key: event.key,
          metaKey: event.metaKey,
          ctrlKey: event.ctrlKey,
          altKey: event.altKey,
          shiftKey: event.shiftKey,
          editable: isEditableTarget(event.target),
        })
      ) {
        event.preventDefault();
        toggleCollapsed();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canCollapse, toggleCollapsed]);

  // ⌥1…⌥5 abren cada modo (su primera pantalla), igual que hacer clic en él.
  useEffect(() => {
    if (!canCollapse) return;
    const onKey = (event: KeyboardEvent) => {
      const index = modeShortcutIndex({ code: event.code, metaKey: event.metaKey, ctrlKey: event.ctrlKey, altKey: event.altKey, shiftKey: event.shiftKey, editable: isEditableTarget(event.target) });
      const mode = index === null ? undefined : modesRef.current[index];
      if (!mode) return;
      event.preventDefault();
      pickModeRef.current(mode.key);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canCollapse]);

  // ⌘J abre el Asistente desde cualquier pantalla (una sola escucha: la de la barra acoplada).
  const canAssist = allHrefs.includes("/assistant");
  useEffect(() => {
    if (!canCollapse || !canAssist) return;
    const onKey = (event: KeyboardEvent) => {
      const editable = isEditableTarget(event.target);
      if (!isAssistantShortcut({ key: event.key, metaKey: event.metaKey, ctrlKey: event.ctrlKey, altKey: event.altKey, shiftKey: event.shiftKey, editable })) return;
      event.preventDefault();
      router.push("/assistant");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canCollapse, canAssist, router]);

  // ── Tooltip del riel (a la derecha) y de las pestañas de sección con la barra abierta (debajo) ─────────
  const showTip = (label: string, el: HTMLElement) => {
    if (!collapsed) return;
    const rect = el.getBoundingClientRect();
    setTip({ label, top: rect.top + rect.height / 2, left: rect.right + 8 });
  };
  const showTipBelow = (label: string, el: HTMLElement) => {
    if (collapsed) { showTip(label, el); return; }
    const rect = el.getBoundingClientRect();
    setTip({ label, top: rect.bottom + 6, left: rect.left + rect.width / 2, below: true });
  };
  const hideTip = () => setTip(null);
  const modeTipProps = (label: string) => ({
    onPointerEnter: (e: React.PointerEvent<HTMLElement>) => { if (e.pointerType === "mouse") showTipBelow(label, e.currentTarget); },
    onPointerLeave: hideTip,
    onFocus: (e: React.FocusEvent<HTMLElement>) => { if (e.currentTarget.matches(":focus-visible")) showTipBelow(label, e.currentTarget); },
    onBlur: hideTip,
  });
  const tipProps = (label: string) => ({
    onPointerEnter: (e: React.PointerEvent<HTMLElement>) => showTip(label, e.currentTarget),
    onPointerLeave: hideTip,
    onFocus: (e: React.FocusEvent<HTMLElement>) => showTip(label, e.currentTarget),
    onBlur: hideTip,
  });

  // Elegir un destino cierra el panel flotante (móvil o vistazo del asistente).
  const chooseDestination = () => {
    setTip(null);
    onNavigate?.();
  };

  // Sonido al elegir un enlace de navegación (solo esta columna). Antes sonaba en cada paso del cursor y cansaba.
  useEffect(() => {
    const container = asideRef.current;
    if (!container) return;
    function handleClick(e: MouseEvent) {
      const link = (e.target as HTMLElement).closest("a");
      if (link && container!.contains(link)) play("tick");
    }
    container.addEventListener("click", handleClick);
    return () => container.removeEventListener("click", handleClick);
  }, []);

  useSidebarMotion({ tablistRef, pillRef, listRef, modeKeys: modes.map((mode) => mode.key), activeMode, activeLeaf, collapsed });

  // ── Selector de modos: elegir navega, así que las flechas solo mueven el foco; Intro o Espacio eligen (activación manual) ──
  const onTabsKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(event.key) || modes.length === 0) return;
    event.preventDefault();
    const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("[role=tab]"));
    const current = tabs.indexOf(document.activeElement as HTMLElement);
    const index = current >= 0 ? current : Math.max(0, modes.findIndex((mode) => mode.key === activeMode));
    const forward = event.key === "ArrowRight" || event.key === "ArrowDown";
    const next = event.key === "Home" ? 0 : event.key === "End" ? modes.length - 1 : (index + (forward ? 1 : -1) + modes.length) % modes.length;
    tabs[next]?.focus();
  };

  // Lo pendiente de cada modo, aunque no esté abierto (vencidos en Ventas, correos sin leer, contenido de hoy…).
  const alertFor = (mode: (typeof modes)[number]) =>
    modeAlert(
      summary,
      mode.groups.flatMap((group) => group.items.map((item) => item.href)),
      mode.key === "spaces" ? unreadEmailCount : 0,
    );

  const shellClass =
    variant === "floating"
      ? "flex h-full w-full flex-col rounded-surface border border-line bg-surface-sidebar"
      : variant === "pinned"
        ? "flex h-full w-full flex-col bg-surface-sidebar"
        : `crm-sidebar-width flex h-full shrink-0 flex-col border-r border-line bg-surface-sidebar ${collapsed ? "w-16" : "w-[272px]"}`;

  // Avisos (como mucho 2, los urgentes primero) solo de las secciones del modo abierto.
  const hints = listHints(summary, groups.flatMap((group) => group.items.map((item) => item.href)));
  const shownRecents = visibleRecents(recents, pathname, groups.flatMap((group) => group.items.map((item) => item.href)));
  const hintFor = (href: string) => hints.find((hint) => hint.href === href);
  const badgeFor = (item: NavEntry) => (item.kind !== "area" && item.badge === "unread-mail" ? unreadEmailCount : 0);

  const collapseButton = canCollapse ? (
    <button
      type="button"
      onClick={toggleCollapsed}
      aria-label={collapsed ? "Expandir barra lateral" : "Contraer barra lateral"}
      aria-expanded={!collapsed}
      {...tipProps("Expandir · ⌘B")}
      className={ICON_BUTTON}
    >
      <HugeiconsIcon icon={collapsed ? SidebarRightIcon : SidebarLeftIcon} size={18} aria-hidden="true" />
    </button>
  ) : null;

  // Un solo control para buscar y para el asistente: al abrirlo, «Preguntar al asistente» es la primera opción.
  const searchLabel = canAssist ? "Buscar o preguntar" : "Buscar";
  const searchButton = (
    <button type="button" onClick={() => { onNavigate?.(); openSearch(); }} aria-label={searchLabel} data-sidebar-search {...tipProps(`${searchLabel} · ⌘K`)} className={ICON_BUTTON}>
      <HugeiconsIcon icon={Search01Icon} size={18} aria-hidden="true" />
    </button>
  );

  // Debajo de la lista del modo, integrada en la misma sidebar (no hay segunda columna).
  const section = contextPanelFor(pathname);
  // En el asistente la barra enseña solo sus chats: con el menú de Contenido encima quedaban al fondo. Pulsar la pestaña
  // del modo enseña ese menú, y su fila «Asistente» devuelve a los chats sin salir del que está abierto. Con un solo modo no hay pestañas: los chats van bajo su fila.
  const hasTabs = modes.length > 1;
  const showChats = onAssistant && canAssist && hasTabs && !collapsed && picked === null;
  // Al cambiar entre chats y menú desaparece lo que se pulsó: el foco pasa a su equivalente en la otra lista.
  const moveFocus = useRef(false);
  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    listRef.current?.querySelector<HTMLElement>(showChats ? "[data-chats-menu]" : "[aria-current=page]")?.focus();
  }, [showChats]);
  // El riel no enseña los chats: sin esto, dentro del asistente no había forma de empezar otro sin desplegar la barra.
  const railNewChat = collapsed && canAssist && onAssistant ? (
    <Link
      href={NEW_CHAT_PATH}
      prefetch
      data-rail-new-chat
      aria-label="Nuevo chat"
      {...tipProps("Nuevo chat")}
      onClick={(event) => {
        announceNewChat(event);
        if (isPlainClick(event)) setPicked(null);
        chooseDestination();
      }}
      className={ICON_BUTTON}
    >
      <HugeiconsIcon icon={Add01Icon} size={18} aria-hidden="true" />
    </Link>
  ) : null;
  const activeModeLabel = modes.find((mode) => mode.key === activeMode)?.label ?? "la sección";
  const openModeMenu = () => {
    if (!activeMode) return;
    hideTip();
    moveFocus.current = true;
    setPicked({ mode: activeMode, path: pathname });
  };
  const ownsSection = (href: string) => onAssistant ? !hasTabs && href === "/assistant" : section !== null && href === CONTEXT_OWNER_HREF[section];

  // Lista de los destinos del modo, o su icono en el riel.
  const itemRow = (item: NavEntry) => {
    const badge = badgeFor(item);
    const isActive = item.href === activeLeaf;
    const icon = NAV_ICONS[item.href] ?? Home01Icon;
    if (collapsed) {
      return (
        <Link
          key={item.href}
          href={item.href}
          onClick={chooseDestination}
          // El aviso del punto va en el nombre del enlace: un aria-label en el punto no se anunciaría.
          aria-label={badge > 0 ? `${item.label}, ${badge} sin leer` : hintFor(item.href) ? `${item.label}, ${hintFor(item.href)!.aria}` : item.label}
          aria-current={isActive ? "page" : undefined}
          {...tipProps(item.href === "/assistant" ? `${item.label} · ⌘J` : item.label)}
          className={`relative flex size-11 items-center justify-center rounded-control outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-focus motion-reduce:transition-none lg:size-9 lg:!min-h-9 lg:!min-w-9 ${
            isActive ? "border border-line bg-nav-active text-[var(--nav-active-ink)]" : "border border-transparent text-text-secondary-strong hover:bg-nav-hover hover:text-text-primary"
          }`}
        >
          <HugeiconsIcon icon={icon} size={18} aria-hidden="true" />
          {badge === 0 && hintFor(item.href) && (
            <span aria-hidden="true" className={`crm-pop absolute right-1.5 top-1.5 size-2 rounded-full ${hintFor(item.href)!.tone === "info" ? "bg-action-primary" : hintFor(item.href)!.tone === "danger" ? "bg-danger" : "bg-warning"}`} />
          )}
          {badge > 0 && (
            <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-action-primary px-1 text-xs font-semibold leading-none tabular-nums text-action-primary-foreground">
              {badge > 9 ? "9+" : badge}
            </span>
          )}
        </Link>
      );
    }
    // En Correo, la carpeta abierta (p. ej. «Entrada») ya marca dónde estás: el elemento padre no repite la pastilla.
    const childMarksPage = section === "mail" && item.href === CONTEXT_OWNER_HREF.mail;
    // Con el menú abierto desde un chat, la fila «Asistente» es la vuelta a los chats, y lo dice.
    const backToChats = onAssistant && hasTabs && item.href === "/assistant";
    return (
      <NavLeaf
        key={item.href}
        href={item.href}
        label={item.label}
        icon={icon}
        isActive={isActive && !childMarksPage}
        onChoose={(event) => {
          if (backToChats && isPlainClick(event)) {
            event.preventDefault();
            moveFocus.current = true;
            setPicked(null);
          }
          chooseDestination();
        }}
        trailing={
          backToChats ? (
            <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-text-secondary-strong">
              Ver chats
              <HugeiconsIcon icon={ArrowRight01Icon} size={14} aria-hidden="true" />
            </span>
          ) : badge > 0 ? (
            <CountBadge count={badge} label={`${badge} correos sin leer`} />
          ) : hintFor(item.href) ? (
            <span
              title={hintFor(item.href)!.aria}
              aria-label={hintFor(item.href)!.aria}
              className={`crm-pop ml-auto shrink-0 whitespace-nowrap rounded-full px-1.5 py-0.5 text-xs font-semibold tabular-nums ${HINT_TONE[hintFor(item.href)!.tone]}`}
            >
              {hintFor(item.href)!.label}
            </span>
          ) : undefined
        }
      />
    );
  };

  const lowerSection = onAssistant ? (hasTabs ? null : <AssistantNav />) : section ? <ContextContent section={section} onNavigate={onNavigate} /> : null;
  // Un modo de un solo destino (Correo) no repite su nombre en una fila: con su lista abierta, se muestra la lista y ya.
  const singleDestination = groups.length === 1 && groups[0].items.length === 1 ? groups[0].items[0].href : null;
  const singleList = singleDestination && lowerSection && ownsSection(singleDestination) ? singleDestination : null;

  return (
    <>
      {/* Una sola ventana de atajos: la monta la barra acoplada (escritorio). */}
      {canCollapse && <ShortcutsDialog />}
      <aside ref={asideRef} aria-label="Barra lateral principal" data-sidebar-collapsed={collapsed || undefined} className={shellClass}>
        {/* ── Cabecera: contraer siempre en la misma esquina (arriba a la izquierda) y los avisos ── */}
        {collapsed ? (
          <div className="flex shrink-0 flex-col items-center gap-0.5 px-2 pb-2 pt-2.5">
            {collapseButton}
            {searchButton}
            {railNewChat}
            <NotificationsMenu open={notifOpen} onOpenChange={setNotifOpen} placement="right" onNavigate={onNavigate} />
          </div>
        ) : (
          <>
            <div className="flex h-14 shrink-0 items-center gap-0.5 px-[var(--sb-pad)]">
              {collapseButton}
              <span className="flex-1" />
              <NotificationsMenu open={notifOpen} onOpenChange={setNotifOpen} placement="below" onNavigate={onNavigate} />
              {headerControl}
            </div>
            {/* Un solo acceso a la búsqueda cuando la barra está abierta (la lupa queda solo en el riel). */}
            <div className="shrink-0 px-[var(--sb-pad)] pb-2">
              <button
                type="button"
                onClick={() => { onNavigate?.(); openSearch(); }}
                data-sidebar-search
                title={`${searchLabel} · ⌘K`}
                className="flex h-11 w-full items-center gap-[var(--sb-gap)] rounded-control border border-line bg-transparent [[data-borders=none]_&]:bg-[color-mix(in_oklab,var(--color-nav-active)_70%,transparent)] [[data-borders=soft]_&]:bg-[color-mix(in_oklab,var(--color-nav-active)_70%,transparent)] pl-[calc(var(--sb-inset)-1px)] pr-2 text-left text-sm text-text-placeholder outline-none transition-colors duration-150 hover:bg-nav-hover [[data-borders=none]_&]:hover:bg-nav-active [[data-borders=soft]_&]:hover:bg-nav-active focus-visible:ring-2 focus-visible:ring-focus motion-reduce:transition-none lg:h-9 lg:!min-h-9"
              >
                <HugeiconsIcon icon={Search01Icon} size={16} aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate">{searchLabel}</span>
                <kbd aria-hidden="true" className="rounded border border-line px-1.5 font-sans text-xs text-text-secondary">⌘K</kbd>
              </button>
            </div>
          </>
        )}

        {/* ── Franja de modos (igual abierta o en el riel): ficha blanca con su nombre para el activo y un punto si hay algo pendiente ── */}
        {modes.length > 1 && (
          <div
            ref={tablistRef}
            role="tablist"
            aria-label="Secciones"
            aria-orientation={collapsed ? "vertical" : "horizontal"}
            onKeyDown={onTabsKeyDown}
            className={`group/tabs relative shrink-0 gap-0.5 rounded-[12px] bg-[color-mix(in_oklab,var(--color-nav-active)_70%,transparent)] p-[3px] ${
              collapsed ? "mx-auto mb-2 flex w-[42px] flex-col" : "mx-[var(--sb-pad)] mb-3 flex"
            }`}
          >
            {/* Ficha blanca del modo activo: una capa recortada (clip-path) que se desliza al elegir otro modo.
                Hasta medirla está oculta y cada pestaña pinta su ficha; luego la pestaña deja de pintarla. */}
            <span aria-hidden="true" className="pointer-events-none absolute inset-[3px] [filter:drop-shadow(0_1px_1px_rgb(0_0_0/0.04))_drop-shadow(0_1px_2px_rgb(0_0_0/0.08))]">
              <span ref={pillRef} className="block size-full bg-surface-elevated" style={{ clipPath: "inset(50%)" }} />
            </span>
            {modes.map((mode) => {
              const selected = mode.key === activeMode;
              const alert = selected ? null : alertFor(mode);
              return (
                <button
                  key={mode.key}
                  type="button"
                  role="tab"
                  id={`sidebar-tab-${mode.key}`}
                  aria-selected={selected}
                  aria-controls={selected ? "sidebar-destinos" : undefined}
                  aria-label={alert ? `${mode.label}, ${alert.aria}` : mode.label}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => { hideTip(); pickMode(mode.key); }}
                  {...(selected && !collapsed ? (onAssistant ? modeTipProps(showChats ? `Ver el menú de ${mode.label}` : "Ver tus chats") : {}) : modeTipProps(`${mode.label} · ⌥${modes.indexOf(mode) + 1}`))}
                  className={`relative flex h-11 items-center justify-center gap-1.5 rounded-[9px] ${collapsed ? "w-full" : selected ? "min-w-0 flex-1 px-2 lg:gap-1 lg:px-1" : "w-11 shrink-0 lg:w-8"} outline-none transition-[background-color,color,box-shadow] duration-200 focus-visible:ring-2 focus-visible:ring-focus motion-reduce:transition-none lg:!min-w-0 ${
                    collapsed ? "lg:h-9 lg:!min-h-9" : "lg:h-[30px] lg:!min-h-[30px]"
                  } ${selected ? "bg-surface-elevated text-text-primary shadow-[0_1px_2px_rgb(0_0_0/0.08),0_1px_1px_rgb(0_0_0/0.04)] group-data-[pill=on]/tabs:bg-transparent group-data-[pill=on]/tabs:shadow-none" : "text-text-secondary-strong hover:text-text-primary"}`}
                >
                  <HugeiconsIcon icon={MODE_ICONS[mode.key]} size={18} strokeWidth={selected ? 1.9 : 1.6} aria-hidden="true" className="shrink-0" />
                  {/* El modo abierto dice su nombre: los iconos solos no orientan (crítica 2026-12-18, F2). */}
                  {selected && !collapsed && <span aria-hidden="true" className="crm-label-in truncate text-xs font-semibold">{mode.label}</span>}
                  {alert && (
                    <span
                      aria-hidden="true"
                      data-mode-alert={alert.tone}
                      className={`crm-pop absolute right-[calc(50%-13px)] top-[calc(50%-11px)] size-[7px] rounded-full ring-2 ring-[color-mix(in_oklab,var(--color-nav-active)_70%,var(--color-surface-sidebar))] ${DOT_TONE[alert.tone]}`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Si los avisos no cargan, se dice: el silencio no puede parecer «todo al día» (F12). */}
        {summaryFailed && !collapsed && (
          <p role="status" className="mx-[var(--sb-pad)] -mt-1 mb-2 flex items-center gap-1 px-[var(--sb-inset)] text-xs text-text-secondary">
            No se pudieron cargar los avisos.
            <button type="button" onClick={retrySummary} className="min-h-6 font-medium text-text-primary underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-focus">
              Reintentar
            </button>
          </p>
        )}

        {/* ── Lista del modo: su nombre arriba (los iconos solos no orientan) y la lista plana ── */}
        <nav
          aria-label={showChats ? "Chats del asistente" : "Destinos"}
          className={`relative isolate min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain pb-3 ${collapsed ? "border-t border-line px-2 pt-2 [scrollbar-gutter:stable_both-edges]" : "px-[var(--sb-pad)]"}`}
        >
          <div
            ref={listRef}
            role="tabpanel"
            id="sidebar-destinos"
            aria-labelledby={activeMode ? `sidebar-tab-${activeMode}` : undefined}
            className={collapsed ? "flex flex-col items-center gap-0.5" : undefined}
          >
            {/* Ocupa el sitio de «‹ Menú»: sin él, un doble clic caía en la primera pantalla del menú y sacaba del asistente. */}
            {onAssistant && hasTabs && !collapsed && !showChats && (
              <h2 className="mb-2 flex min-h-11 select-none items-center px-[var(--sb-inset)] text-sm font-semibold text-text-primary lg:min-h-[var(--sb-row)]">
                {modes.find((mode) => mode.key === activeMode)?.label}
              </h2>
            )}
            {showChats ? (
              <>
                {/* Volver es secundario: sin recuadro, como «Volver al CRM» en Ajustes, para que mande «Nuevo chat». */}
                <button
                  type="button"
                  data-chats-menu
                  onClick={openModeMenu}
                  aria-label={`Volver al menú de ${activeModeLabel}`}
                  className="mb-2 flex min-h-11 w-full items-center gap-[var(--sb-gap)] rounded-control px-[var(--sb-inset)] text-left text-sm text-text-secondary-strong outline-none transition-colors duration-150 hover:bg-nav-hover hover:text-text-primary focus-visible:ring-2 focus-visible:ring-focus motion-reduce:transition-none lg:!min-h-[var(--sb-row)]"
                >
                  <HugeiconsIcon icon={ArrowLeft01Icon} size={ICON_SIZE} aria-hidden="true" className="shrink-0" />
                  <span className="min-w-0 truncate">Menú de {activeModeLabel}</span>
                </button>
                <h2 className="sr-only">Asistente</h2>
                <AssistantNav />
              </>
            ) : groups.map((group, index) =>
              collapsed ? (
                <div key={group.label} className={`flex flex-col items-center gap-0.5 ${index > 0 ? "mt-3 border-t border-line pt-3" : ""}`}>
                  {group.items.map(itemRow)}
                </div>
              ) : (
                <div key={group.label}>
                  {index > 0 && <h3 className={groupLabelClass}>{group.label}</h3>}
                  {group.items.map((item) => (
                    <Fragment key={item.href}>
                      {singleList === item.href ? (
                        lowerSection
                      ) : item.href === "/kb" ? (
                        <div className="group/kb relative">
                          {itemRow(item)}
                          <div className="absolute right-1 top-1/2 z-20 -translate-y-1/2">
                            <KbRootActions onNavigate={onNavigate} />
                          </div>
                        </div>
                      ) : (
                        itemRow(item)
                      )}
                      {/* La lista propia se abre justo debajo de su elemento y se va al cambiar de sección. */}
                      {lowerSection && ownsSection(item.href) && singleList !== item.href && (
                        <div className="my-1 border-y border-line py-1">{lowerSection}</div>
                      )}
                    </Fragment>
                  ))}
                </div>
              ),
            )}
          </div>

          {/* Recientes: fichas y pantallas abiertas hace poco que no están en la lista del modo abierto. */}
          {!collapsed && !showChats && shownRecents.length > 0 && (
            <div data-sidebar-recents>
              <h3 className={groupLabelClass}>Recientes</h3>
              {shownRecents.map((visit) => (
                  <NavLeaf key={visit.href} href={visit.href} label={visit.label} icon={NAV_ICONS[visit.root] ?? Clock01Icon} isActive={false} onChoose={chooseDestination} />
                ))}
            </div>
          )}
        </nav>

        {/* Mini calendario del mes: solo en los calendarios de Contenido (general o de un cliente), fijo abajo. */}
        {!collapsed && isContentCalendarPath(pathname) && (
          <Suspense fallback={null}>
            <ContentMiniMonth />
          </Suspense>
        )}

        {/* ── Pie: marca y cuenta, abajo en los dos estados. Su menú trae las marcas, Perfil, Equipo, Ajustes, Tema y Cerrar sesión ── */}
        {collapsed ? (
          <div className="flex shrink-0 flex-col items-center border-t border-line px-2 py-2">
            <AccountMenu
              placement="up"
              compact
              onNavigate={onNavigate}
              onOpenChange={(open) => open && setNotifOpen(false)}
              brand={{ name: boot.org?.name ?? "Noxy", brandColor: boot.org?.brandColor ?? null, brandIcon: boot.org?.brandIcon ?? null }}
              top={(close) => <SidebarBrandList onDone={() => { close(); chooseDestination(); }} />}
            />
          </div>
        ) : (
          <div className="shrink-0 px-[var(--sb-pad)] pb-[var(--sb-pad)] pt-2">
            <SidebarSwitchNotice current={boot.org?.name ?? "Noxy"} />
            <AccountMenu
              placement="up"
              onNavigate={onNavigate}
              onOpenChange={(open) => open && setNotifOpen(false)}
              className="w-full"
              brand={{ name: boot.org?.name ?? "Noxy", brandColor: boot.org?.brandColor ?? null, brandIcon: boot.org?.brandIcon ?? null }}
              top={(close) => <SidebarBrandList onDone={() => { close(); chooseDestination(); }} />}
            />
          </div>
        )}
      </aside>

      {tip && (collapsed || tip.below) && (
        <div
          role="tooltip"
          style={{ top: tip.top, left: tip.left }}
          className={`pointer-events-none fixed z-[90] whitespace-nowrap rounded-control bg-brand-obsidian px-2 py-1 text-xs font-medium text-white ${tip.below ? "-translate-x-1/2" : "-translate-y-1/2"}`}
        >
          {tip.label}
        </div>
      )}
    </>
  );
}

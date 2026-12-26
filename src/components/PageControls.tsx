"use client";

import Link from "next/link";
import { Fragment, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { centeredMenuTop } from "@/src/lib/menu-placement";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Add01Icon,
  ArrowDown01Icon,
  ArrowLeft01Icon,
  ArrowUp01Icon,
  ArrowUpDownIcon,
  SlidersHorizontalIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { useHeader, type HeaderAction } from "@/src/context/HeaderContext";

// Controles de la página (antes en la barra superior): volver, orden, filtros, botón principal y
// acciones. Los pinta PageHeader; las páginas sin PageHeader los llevan en PageBar.

const CONTROL =
  "flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-control px-3 text-sm font-medium outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-focus motion-reduce:transition-none lg:min-h-10 lg:min-w-10";
const MENU = "crm-floating-menu absolute z-[80] mt-2 rounded-surface border border-line bg-surface-elevated";
// Ordenar y filtrar van juntos en una pieza (como un control segmentado) con el alto exacto de `<Button>`: 44 px en móvil y 40 en
// escritorio. El contorno se pinta por dentro: por fuera, la pieza se veía 2 px más alta que los botones de al lado.
// Sin esquina propia: la pone el grupo, que sigue el radio de botón del ajuste de Apariencia.
const SEGMENT =
  "relative flex min-h-11 min-w-11 items-center justify-center gap-1.5 px-3 text-sm font-medium outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus motion-reduce:transition-none max-sm:px-0 lg:min-h-10";
const SEGMENT_IDLE = "text-text-secondary-strong hover:bg-nav-hover hover:text-text-primary";
const SEGMENT_ON = "text-text-primary";
/** Punto de «hay algo activo» en el móvil, donde el control es solo un icono. */
const ACTIVE_DOT = "absolute right-2 top-2 size-2 rounded-full bg-action-primary ring-2 ring-surface-elevated sm:hidden";

function useOutsideClose(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);
  return ref;
}

/** Flecha «Regresar» de las pantallas de detalle. */
export function BackLink() {
  const { config } = useHeader();
  if (!config.backHref) return null;
  return (
    <Link
      href={config.backHref}
      aria-label="Regresar"
      title="Regresar"
      // Botón de volver visible: círculo con borde fino, la flecha en el color del texto.
      className="flex size-11 shrink-0 items-center justify-center rounded-full border border-line bg-surface-elevated text-text-primary outline-none transition-colors hover:bg-nav-hover focus-visible:ring-2 focus-visible:ring-focus lg:size-10"
    >
      <HugeiconsIcon icon={ArrowLeft01Icon} size={18} aria-hidden="true" />
    </Link>
  );
}

function SortMenu() {
  const { config, sortField, sortOrder, setSort } = useHeader();
  const [open, setOpen] = useState(false);
  const ref = useOutsideClose(open, () => setOpen(false));
  const options = config.sortOptions ?? [];
  if (options.length === 0) return null;
  const current = options.find((option) => option.value === sortField)?.label;
  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        title={current ? `Ordenado por ${current.toLowerCase()}` : "Ordenar"}
        className={`${SEGMENT} ${sortField ? SEGMENT_ON : SEGMENT_IDLE}`}
      >
        <HugeiconsIcon icon={ArrowUpDownIcon} size={16} aria-hidden="true" />
        <span className="hidden items-center gap-1 sm:flex">
          {current ?? "Ordenar"}
          {current && <HugeiconsIcon icon={sortOrder === "asc" ? ArrowUp01Icon : ArrowDown01Icon} size={12} aria-hidden="true" />}
        </span>
        <span className="sr-only sm:hidden">{current ? `Ordenado por ${current}` : "Ordenar"}</span>
        {sortField && <span className={ACTIVE_DOT} aria-hidden="true" />}
      </button>
      {open && (
        <div role="menu" className={`${MENU} right-0 w-48 py-1`}>
          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              role="menuitem"
              onClick={() => {
                setSort(option.value);
                setOpen(false);
              }}
              className={`flex min-h-11 w-full items-center justify-between px-4 text-left text-sm transition-colors hover:bg-nav-hover lg:min-h-10 ${
                sortField === option.value ? "font-semibold text-text-primary" : "text-text-secondary-strong"
              }`}
            >
              {option.label}
              {sortField === option.value && <HugeiconsIcon icon={sortOrder === "asc" ? ArrowUp01Icon : ArrowDown01Icon} size={13} aria-hidden="true" />}
            </button>
          ))}
          {sortField && (
            <div className="mt-1 border-t border-line pt-1">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setSort("");
                  setOpen(false);
                }}
                className="min-h-11 w-full px-4 text-left text-sm text-text-secondary-strong hover:bg-nav-hover hover:text-text-primary lg:min-h-10"
              >
                Quitar orden
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function FilterMenu() {
  const { config, activeFilters, setFilter } = useHeader();
  const [open, setOpen] = useState(false);
  const ref = useOutsideClose(open, () => setOpen(false));
  const groups = config.filterGroups ?? [];
  if (groups.length === 0) return null;
  const count = Object.keys(activeFilters).length;
  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={count > 0 ? `${count} filtro${count === 1 ? "" : "s"} activo${count === 1 ? "" : "s"}` : "Filtros"}
        className={`${SEGMENT} ${count > 0 ? SEGMENT_ON : SEGMENT_IDLE}`}
      >
        <HugeiconsIcon icon={SlidersHorizontalIcon} size={16} aria-hidden="true" />
        <span className="hidden sm:inline">Filtros</span>
        <span className="sr-only sm:hidden">{count > 0 ? `Filtros (${count} activos)` : "Filtros"}</span>
        {count > 0 && (
          <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-action-primary px-1 text-xs font-semibold tabular-nums text-action-primary-foreground max-sm:hidden">{count}</span>
        )}
        {count > 0 && <span className={ACTIVE_DOT} aria-hidden="true" />}
      </button>
      {open && (
        <div role="dialog" aria-label="Filtros" className={`${MENU} right-0 flex w-60 flex-col gap-4 p-4`}>
          {groups.map((group) => (
            <label key={group.key} className="block">
              <span className="mb-1.5 block text-xs font-semibold text-text-secondary-strong">{group.label}</span>
              <select
                value={activeFilters[group.key] || ""}
                onChange={(event) => setFilter(group.key, event.target.value)}
                className="min-h-11 w-full rounded-control border border-line bg-surface-elevated px-3 text-sm lg:min-h-10"
              >
                <option value="">Todos</option>
                {group.options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          ))}
          {count > 0 && (
            <button
              type="button"
              onClick={() => groups.forEach((group) => setFilter(group.key, ""))}
              className="min-h-11 text-left text-sm text-danger hover:underline lg:min-h-10"
            >
              Limpiar filtros
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Acción declarada por la pantalla. La principal (`active`) es un botón sólido suelto; las demás van como
 * segmentos dentro del grupo de controles (`segment`), con su visibilidad resuelta por el grupo.
 */
function ActionButton({ action, segment = false }: { action: HeaderAction; segment?: boolean }) {
  const [open, setOpen] = useState(false);
  // Sin barra lateral el menú se centra en la pantalla (si no, se sale por la izquierda); con ella, queda anclado al botón.
  const [centeredTop, setCenteredTop] = useState<number | null>(null);
  const ref = useOutsideClose(open, () => setOpen(false));
  // El menú centrado es `fixed` con el `top` del clic: si la página se desplaza o cambia de tamaño se separaría del botón. Se cierra.
  useEffect(() => {
    if (!open || centeredTop === null) return;
    const close = (event: Event) => {
      // Desplazar el propio menú (muchas cuentas) no lo cierra.
      if (event.target instanceof Node && event.target !== document && ref.current?.contains(event.target)) return;
      setOpen(false);
    };
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open, centeredTop, ref]);
  const hide = segment ? "" : [action.hideOnMobile ? "max-sm:hidden" : "", action.compactOnly ? "lg:hidden" : ""].filter(Boolean).join(" ");
  const cls = segment
    ? `${SEGMENT} ${SEGMENT_IDLE} disabled:opacity-50`
    : `${CONTROL} disabled:opacity-50 ${action.active ? "bg-action-primary text-action-primary-foreground hover:opacity-90" : "border border-line bg-surface-elevated text-text-secondary-strong hover:bg-nav-hover hover:text-text-primary"}`;
  const icon = <HugeiconsIcon icon={action.icon} size={16} aria-hidden="true" className={action.spinning ? "animate-spin" : ""} />;

  if (action.menu?.length) {
    return (
      <div className={`relative ${hide}`} ref={ref}>
        <button type="button" onClick={(event) => {
            setCenteredTop(centeredMenuTop(event.currentTarget.getBoundingClientRect().bottom, window.innerWidth));
            setOpen((value) => !value);
          }} disabled={action.disabled} aria-haspopup="menu" aria-expanded={open} aria-label={action.label} title={action.label} className={cls}>
          {icon}
        </button>
        {open && (
          <div
            role="menu"
            className={centeredTop === null ? `${MENU} right-0 w-56 py-1` : "crm-floating-menu fixed left-1/2 -translate-x-1/2 z-[80] max-h-[70dvh] overflow-y-auto w-[min(14rem,calc(100vw-2rem))] rounded-surface border border-line bg-surface-elevated py-1"}
            style={centeredTop === null ? undefined : { top: centeredTop }}
          >
            {action.menu.map((item) => (
              <Fragment key={`${item.heading ?? ""}${item.label}`}>
              {item.heading && <p role="presentation" className="mt-1 border-t border-line px-4 pb-1 pt-2 text-xs font-medium text-text-secondary-strong">{item.heading}</p>}
              <button
                type="button"
                role={item.checked === undefined ? "menuitem" : "menuitemradio"}
                aria-checked={item.checked}
                onClick={() => {
                  item.onClick();
                  setOpen(false);
                }}
                className={`flex min-h-11 w-full items-center justify-between gap-2 px-4 text-left text-sm hover:bg-nav-hover hover:text-text-primary lg:min-h-10 ${item.checked ? "font-semibold text-text-primary" : "text-text-secondary-strong"}`}
              >
                <span className="min-w-0 truncate">{item.label}</span>
                {item.checked && <HugeiconsIcon icon={Tick02Icon} size={16} aria-hidden="true" className="shrink-0" />}
              </button>
              </Fragment>
            ))}
          </div>
        )}
      </div>
    );
  }
  if (action.href) {
    const link = (
      <Link href={action.href} aria-label={action.label} title={action.label} className={`${cls} ${hide}`}>
        {icon}
      </Link>
    );
    return segment ? <div className="flex">{link}</div> : link;
  }
  const button = (
    <button type="button" onClick={action.onClick} disabled={action.disabled} aria-label={action.label} title={action.label} className={`${cls} ${hide}`}>
      {icon}
    </button>
  );
  return segment ? <div className="flex">{button}</div> : button;
}

/**
 * Acción principal flotante: botón circular fijo abajo a la derecha, por encima del contenido. Negro con icono claro en
 * tema claro y blanco con icono negro en oscuro (usa los colores del tema: texto primario y fondo de la app). Se oculta mientras
 * haya un diálogo modal abierto (como el redactor de correo): invisible e inerte, pero montado.
 * Va en un portal en `body` para que ningún ancestro con transform rompa `position: fixed`. Solo sin barra lateral
 * (< 1024 px) y no se pinta mientras la barra de la página está oculta (p. ej. al leer un correo).
 */
const MODAL = '[role="dialog"][aria-modal="true"]';
const subscribeNothing = () => () => {};
// Un diálogo modal (el redactor, un aviso) queda en un contexto de apilamiento propio y un botón en `body` lo superaría
// sea cual sea su z-index: mientras haya uno abierto, el botón flotante se vuelve invisible e inerte. No se desmonta:
// useDialog devuelve el foco al elemento que lo abrió y ese elemento tiene que seguir en el DOM al cerrar.
function subscribeModalOpen(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.body, { childList: true, subtree: true });
  return () => observer.disconnect();
}
/** Al bajar por una lista el botón se aparta para no tapar filas; vuelve al subir. */
function useScrolledDown() {
  const [down, setDown] = useState(false);
  useEffect(() => {
    const tops = new WeakMap<Element, number>();
    const onScroll = (event: Event) => {
      const box = event.target instanceof Element ? event.target : document.scrollingElement;
      if (!box) return;
      const top = box.scrollTop;
      const previous = tops.get(box) ?? 0;
      if (top > 0 && Math.abs(top - previous) < 8) return;
      tops.set(box, top);
      setDown(top > previous && top > 24);
    };
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => document.removeEventListener("scroll", onScroll, { capture: true });
  }, []);
  return down;
}
const isModalOpen = () => Boolean(document.querySelector(MODAL));

function FloatingAction({ action }: { action: HeaderAction }) {
  const { config } = useHeader();
  const mounted = useSyncExternalStore(subscribeNothing, () => true, () => false);
  const modalOpen = useSyncExternalStore(subscribeModalOpen, isModalOpen, () => false);
  const scrolledDown = useScrolledDown();
  if (!mounted || config.hideBarOnMobile) return null;
  return createPortal(
    <button
      type="button"
      onClick={action.onClick}
      disabled={action.disabled}
      aria-label={action.label}
      title={action.label}
      aria-hidden={modalOpen || undefined}
      tabIndex={modalOpen ? -1 : undefined}
      className={`${modalOpen ? "pointer-events-none opacity-0 " : ""}${scrolledDown ? "translate-y-48 focus-visible:translate-y-0 " : ""}fixed right-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom,0px))] z-[45] grid size-14 place-items-center rounded-full bg-text-primary text-surface-app shadow-[0_8px_8px_rgb(11_11_24/0.10)] outline-none transition-transform duration-150 hover:scale-105 focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-surface-app active:scale-95 disabled:opacity-50 motion-reduce:transition-none lg:hidden`}
    >
      <HugeiconsIcon icon={action.icon} size={22} aria-hidden="true" />
    </button>,
    document.body,
  );
}

type Range = "mobile" | "tablet" | "desktop";
const RANGES: Range[] = ["mobile", "tablet", "desktop"];
/** Clases que ocultan un grupo en los tramos donde no va (móvil < 640, tableta 640–1023, escritorio ≥ 1024). */
const HIDE_IN: Record<Range, string> = { mobile: "max-sm:hidden", tablet: "sm:max-lg:hidden", desktop: "lg:hidden" };

type Segment = { key: string; node: (key: string) => React.ReactNode; in: Set<Range> };

/**
 * Ordenar, filtrar y las acciones secundarias, juntos en una pieza con contorno y divisiones.
 * Algunas acciones solo se ven en ciertos tamaños; para que las esquinas y las divisiones cuadren siempre,
 * se arma un grupo por cada combinación distinta de segmentos visibles y cada uno se muestra solo en su tramo.
 */
function ControlGroups({ segments }: { segments: Segment[] }) {
  const byKey = new Map<string, Range[]>();
  for (const range of RANGES) {
    const sig = segments.filter((s) => s.in.has(range)).map((s) => s.key).join("|");
    if (!sig) continue;
    byKey.set(sig, [...(byKey.get(sig) ?? []), range]);
  }
  return (
    <>
      {[...byKey.entries()].map(([sig, ranges]) => {
        const hide = RANGES.filter((r) => !ranges.includes(r)).map((r) => HIDE_IN[r]).join(" ");
        const keys = sig.split("|");
        return (
          <div
            key={sig}
            role="group"
            aria-label="Ordenar, filtrar y acciones"
            className={`relative flex items-stretch divide-x divide-line rounded-[var(--radius-button,var(--radius-control))] bg-surface-elevated after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:ring-1 after:ring-inset after:ring-line [&>*:first-child]:rounded-l-[inherit] [&>*:first-child>*]:rounded-l-[inherit] [&>*:last-child]:rounded-r-[inherit] [&>*:last-child>*]:rounded-r-[inherit] ${hide}`}
          >
            {keys.map((key) => segments.find((s) => s.key === key)!.node(`${sig}-${key}`))}
          </div>
        );
      })}
    </>
  );
}

/** ¿La pantalla declaró algún control (orden, filtros, botón principal o acciones)? */
export function useHasPageControls(): boolean {
  const { config } = useHeader();
  return Boolean(config.sortOptions?.length || config.filterGroups?.length || config.addButton || config.actions?.length);
}

/** Orden, filtros, acciones y botón principal declarados por la pantalla en HeaderContext. */
export default function PageControls() {
  const { config } = useHeader();
  const has = useHasPageControls();
  if (!has) return null;
  const everywhere = () => new Set<Range>(RANGES);
  const segments: Segment[] = [
    ...(config.sortOptions?.length ? [{ key: "sort", node: (k: string) => <SortMenu key={k} />, in: everywhere() }] : []),
    ...(config.filterGroups?.length ? [{ key: "filter", node: (k: string) => <FilterMenu key={k} />, in: everywhere() }] : []),
    ...(config.actions ?? [])
      .filter((action) => !action.active && !action.floating)
      .map((action) => {
        const visible = new Set<Range>(RANGES.filter((r) => !(action.hideOnMobile && r === "mobile") && !(action.compactOnly && r === "desktop")));
        return { key: `a-${action.key}`, node: (k: string) => <ActionButton key={k} action={action} segment />, in: visible };
      }),
  ];
  return (
    <div className="flex flex-wrap items-center gap-2" data-page-controls>
      <ControlGroups segments={segments} />
      {config.actions?.filter((action) => action.active && !action.floating).map((action) => (
        <ActionButton key={action.key} action={action} />
      ))}
      {config.actions?.filter((action) => action.floating).map((action) => (
        <FloatingAction key={action.key} action={action} />
      ))}
      {config.addButton && (
        <button
          type="button"
          onClick={config.addButton.onClick}
          className={`${CONTROL} bg-action-primary text-action-primary-foreground hover:opacity-90 ${config.addButton.hideOnMobile ? "max-sm:hidden" : ""}`}
        >
          <HugeiconsIcon icon={Add01Icon} size={15} aria-hidden="true" />
          {config.addButton.label}
        </button>
      )}
    </div>
  );
}

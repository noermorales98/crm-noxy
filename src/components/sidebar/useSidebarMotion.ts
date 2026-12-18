"use client";

// Movimiento del sidebar al cambiar de área (petición de la dueña, 2026-12-17). Solo transform, opacity y clip-path.
// 1. La ficha blanca del selector se desliza al modo elegido (clip-path sobre una capa fija) y los iconos se
//    recolocan con FLIP en vez de saltar.
// 2. La lista del modo entra desde el lado del modo elegido (derecha si avanzas, izquierda si retrocedes), escalonada.
// 3. Al elegir un destino de la misma lista, el resaltado viaja de la fila anterior a la nueva.
// Con «reducir movimiento» del sistema no se mueve nada: el cambio es inmediato.
import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";

const EASE_ENTER = "cubic-bezier(0.16, 1, 0.3, 1)";
const PILL_MS = 300;
const LIST_MS = 240;
const ROW_MS = 220;
const STAGGER_MS = 18;
const STAGGER_CAP = 6;

function reducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Recorte de la capa de la ficha que deja ver solo el rectángulo de la pestaña activa. */
export function pillClip(layer: { width: number; height: number }, tab: { left: number; top: number; width: number; height: number }, radius = 9): string {
  const right = Math.max(0, layer.width - tab.left - tab.width);
  const bottom = Math.max(0, layer.height - tab.top - tab.height);
  return `inset(${tab.top}px ${right}px ${bottom}px ${tab.left}px round ${radius}px)`;
}

/** Sentido de la entrada de la lista: 1 si el modo nuevo está a la derecha del anterior, -1 si está a la izquierda. */
export function listDirection(prevIndex: number, nextIndex: number): 1 | -1 {
  return nextIndex >= prevIndex ? 1 : -1;
}

type Options = {
  tablistRef: RefObject<HTMLElement | null>;
  pillRef: RefObject<HTMLElement | null>;
  listRef: RefObject<HTMLElement | null>;
  modeKeys: readonly string[];
  activeMode: string | null;
  activeLeaf: string | null;
  collapsed: boolean;
};

export function useSidebarMotion({ tablistRef, pillRef, listRef, modeKeys, activeMode, activeLeaf, collapsed }: Options) {
  const prev = useRef<{ mode: string | null; collapsed: boolean; tabRects: Map<string, DOMRect>; clip: string | null } | null>(null);
  const prevLeaf = useRef<{ href: string | null; mode: string | null } | null>(null);
  const modeIndex = modeKeys.indexOf(activeMode ?? "");

  // ── 1 y 2: ficha del selector, iconos y lista al cambiar de modo ──
  useLayoutEffect(() => {
    const tablist = tablistRef.current;
    const pill = pillRef.current;
    if (!tablist || !pill) return;
    const tabs = Array.from(tablist.querySelectorAll<HTMLElement>("[role=tab]"));
    const selected = tabs.find((tab) => tab.getAttribute("aria-selected") === "true");
    if (!selected) return;

    const layerBox = pill.getBoundingClientRect();
    const tabBox = selected.getBoundingClientRect();
    // Oculta (panel estrecho, cajón cerrado): no hay nada que medir; la pestaña sigue pintando su propia ficha.
    if (tabBox.width === 0 || layerBox.width === 0) {
      delete tablist.dataset.pill;
      prev.current = null;
      return;
    }
    const clip = pillClip(layerBox, { left: tabBox.left - layerBox.left, top: tabBox.top - layerBox.top, width: tabBox.width, height: tabBox.height });
    const tabRects = new Map(tabs.map((tab) => [tab.id, tab.getBoundingClientRect()]));
    const before = prev.current;
    const modeChanged = !!before && before.mode !== activeMode && before.collapsed === collapsed;
    const animate = modeChanged && !reducedMotion();

    if (animate && before.clip) {
      pill.animate([{ clipPath: before.clip }, { clipPath: clip }], { duration: PILL_MS, easing: EASE_ENTER });
      // FLIP: cada icono arranca donde estaba y llega a su sitio nuevo.
      for (const tab of tabs) {
        const old = before.tabRects.get(tab.id);
        const now = tabRects.get(tab.id);
        if (!old || !now) continue;
        const dx = old.left - now.left;
        const dy = old.top - now.top;
        if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue;
        tab.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], { duration: PILL_MS, easing: EASE_ENTER });
      }
      // La lista entra desde el lado del modo elegido.
      const list = listRef.current;
      const oldIndex = before.mode ? modeKeys.indexOf(before.mode) : modeIndex;
      if (list) {
        const shift = 10 * listDirection(oldIndex, modeIndex);
        const rows = Array.from(list.querySelectorAll<HTMLElement>(":scope > div > *, :scope > a, :scope > button, :scope > h3"));
        const recents = list.parentElement?.querySelector<HTMLElement>("[data-sidebar-recents]");
        if (recents) rows.push(recents);
        rows.forEach((row, i) => {
          row.animate([{ opacity: 0, transform: `translateX(${shift}px)` }, { opacity: 1, transform: "none" }], {
            duration: LIST_MS,
            delay: Math.min(i, STAGGER_CAP) * STAGGER_MS,
            easing: EASE_ENTER,
            fill: "backwards",
          });
        });
      }
    }

    pill.style.clipPath = clip;
    // La capa pinta la ficha; la pestaña deja de pintarla ella misma.
    tablist.dataset.pill = "on";
    prev.current = { mode: activeMode, collapsed, tabRects, clip };
  });

  // Si cambia el ancho (contraer a riel, fijar el Asistente), la ficha sigue a su pestaña sin animar.
  useEffect(() => {
    const tablist = tablistRef.current;
    const pill = pillRef.current;
    if (!tablist || !pill || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      const selected = tablist.querySelector<HTMLElement>("[role=tab][aria-selected=true]");
      if (!selected) return;
      const layerBox = pill.getBoundingClientRect();
      const tabBox = selected.getBoundingClientRect();
      if (tabBox.width === 0 || layerBox.width === 0) {
        delete tablist.dataset.pill;
        return;
      }
      const clip = pillClip(layerBox, { left: tabBox.left - layerBox.left, top: tabBox.top - layerBox.top, width: tabBox.width, height: tabBox.height });
      pill.style.clipPath = clip;
      tablist.dataset.pill = "on";
      if (prev.current) prev.current.clip = clip;
    });
    observer.observe(tablist);
    return () => observer.disconnect();
  }, [tablistRef, pillRef]);

  // ── 3: el resaltado viaja de la fila anterior a la nueva dentro de la misma lista ──
  useLayoutEffect(() => {
    const before = prevLeaf.current;
    prevLeaf.current = { href: activeLeaf, mode: activeMode };
    const list = listRef.current;
    if (!before || !list || !activeLeaf || before.href === activeLeaf || before.mode !== activeMode || reducedMotion()) return;
    const from = Array.from(list.querySelectorAll<HTMLAnchorElement>("a[href]")).find((link) => link.getAttribute("href") === before.href);
    const to = list.querySelector<HTMLElement>("[aria-current=page]");
    if (!from || !to) return;

    // El resaltado vive en la lista desplazable (nav, relative + isolate) con z-index -1: queda bajo el texto de todas las filas.
    const host = list.parentElement;
    if (!host) return;
    const hostBox = host.getBoundingClientRect();
    const fromBox = from.getBoundingClientRect();
    const toBox = to.getBoundingClientRect();
    // La fila pinta su resaltado en ::before (con márgenes, borde y radio propios): se copia ese pseudo-elemento.
    // Color y borde salen de la fila anterior: en este instante aún lo tiene entero (la nueva está en su transición).
    const mark = getComputedStyle(to, "::before");
    const look = getComputedStyle(from, "::before");
    const insetTop = parseFloat(mark.top) || 0;
    const insetBottom = parseFloat(mark.bottom) || 0;
    const insetLeft = parseFloat(mark.left) || 0;
    const insetRight = parseFloat(mark.right) || 0;
    const ghost = document.createElement("span");
    ghost.setAttribute("aria-hidden", "true");
    Object.assign(ghost.style, {
      position: "absolute",
      left: `${toBox.left - hostBox.left + host.scrollLeft + insetLeft}px`,
      top: `${toBox.top - hostBox.top + host.scrollTop + insetTop}px`,
      width: `${toBox.width - insetLeft - insetRight}px`,
      height: `${toBox.height - insetTop - insetBottom}px`,
      borderRadius: look.borderRadius,
      background: look.backgroundColor,
      border: `${look.borderTopWidth} solid ${look.borderTopColor}`,
      boxSizing: "border-box",
      pointerEvents: "none",
      zIndex: "-1",
    });
    // Las dos filas esconden su resaltado mientras viaja el de la animación (regla [data-row-arriving] en globals.css).
    to.setAttribute("data-row-arriving", "");
    from.setAttribute("data-row-arriving", "");
    host.appendChild(ghost);
    const dy = fromBox.top - toBox.top;
    const dx = fromBox.left - toBox.left;
    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      ghost.remove();
      to.removeAttribute("data-row-arriving");
      from.removeAttribute("data-row-arriving");
    };
    const run = ghost.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], { duration: ROW_MS, easing: EASE_ENTER });
    run.onfinish = done;
    run.oncancel = done;
    // Con la pestaña en segundo plano el navegador pausa la animación: la fila recupera su fondo igualmente.
    window.setTimeout(done, ROW_MS + 150);
  }, [activeLeaf, activeMode, listRef]);
}

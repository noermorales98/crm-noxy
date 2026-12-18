"use client";

// Entrada suave del contenido de la derecha al cambiar de pantalla (petición de la dueña, 2026-12-18).
// Cada vez que la hoja recibe un bloque nuevo (la pantalla de carga o la pantalla ya lista) entra con opacidad y un
// desplazamiento mínimo, en vez de aparecer de golpe. La pantalla de carga espera un poco antes de verse: si la
// pantalla llega rápido, no destella entre una y otra. Solo opacity y transform; con «reducir movimiento», nada.
import { useEffect, type RefObject } from "react";

const EASE_ENTER = "cubic-bezier(0.16, 1, 0.3, 1)";
export const CONTENT_ENTER_MS = 220;
export const SKELETON_DELAY_MS = 160;

/** Retraso de entrada de un bloque: la pantalla de carga espera para no destellar; el contenido real entra ya. */
export function enterDelay(isSkeleton: boolean): number {
  return isSkeleton ? SKELETON_DELAY_MS : 0;
}

export function useContentTransition(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const host = ref.current;
    if (!host || typeof MutationObserver === "undefined") return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const observer = new MutationObserver((records) => {
      if (reduce.matches) return;
      for (const record of records) {
        record.addedNodes.forEach((node) => {
          if (!(node instanceof HTMLElement)) return;
          const isSkeleton = node.hasAttribute("data-route-skeleton");
          node.animate([{ opacity: 0, transform: "translateY(4px)" }, { opacity: 1, transform: "none" }], {
            duration: CONTENT_ENTER_MS,
            delay: enterDelay(isSkeleton),
            easing: EASE_ENTER,
            fill: "backwards",
          });
        });
      }
    });
    // Solo los hijos directos: lo que cambia por dentro de una pantalla (listas, menús) no se anima aquí.
    observer.observe(host, { childList: true });
    return () => observer.disconnect();
  }, [ref]);
}

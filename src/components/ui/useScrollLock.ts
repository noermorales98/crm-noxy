"use client";

import { useEffect, type RefObject } from "react";

/** Lo mínimo que se necesita de un elemento para bloquearlo (un `HTMLElement` lo cumple). */
export type ScrollNode = {
  parentElement: ScrollNode | null;
  scrollHeight: number;
  clientHeight: number;
  style: { overflowX: string; overflowY: string; scrollbarGutter: string };
};

type Held = { count: number; overflowX: string; overflowY: string; scrollbarGutter: string };
const held = new WeakMap<object, Held>();

/** Desde `start` hacia arriba: los elementos que de verdad hacen scroll (overflow auto/scroll y contenido que desborda). */
export function scrollContainers<T extends ScrollNode>(start: T | null, overflowYOf: (el: T) => string): T[] {
  const found: T[] = [];
  for (let el: T | null = start; el; el = el.parentElement as T | null) {
    const overflowY = overflowYOf(el);
    if ((overflowY === "auto" || overflowY === "scroll") && el.scrollHeight > el.clientHeight) found.push(el);
  }
  return found;
}

/** Bloquea el scroll del elemento. Cuenta los bloqueos: solo el último en cerrar lo libera y restaura lo que había. */
export function lockElement(el: ScrollNode): void {
  const current = held.get(el);
  if (current) {
    current.count += 1;
    return;
  }
  held.set(el, { count: 1, overflowX: el.style.overflowX, overflowY: el.style.overflowY, scrollbarGutter: el.style.scrollbarGutter });
  el.style.scrollbarGutter = "stable";
  el.style.overflowX = "hidden";
  el.style.overflowY = "hidden";
}

export function unlockElement(el: ScrollNode): void {
  const current = held.get(el);
  if (!current) return;
  current.count -= 1;
  if (current.count > 0) return;
  held.delete(el);
  el.style.overflowX = current.overflowX;
  el.style.overflowY = current.overflowY;
  el.style.scrollbarGutter = current.scrollbarGutter;
}

/**
 * Mientras un modal está abierto, el contenido de detrás no debe desplazarse (la rueda o el dedo sobre el
 * fondo arrastra al contenedor con scroll más cercano, que en el CRM es `main`, no `body`).
 * Bloquea cada ancestro de `ref` que hace scroll y lo restaura al cerrar. `scrollbar-gutter: stable` evita
 * que el contenido salte al desaparecer la barra.
 */
export function useScrollLock(ref: RefObject<HTMLElement | null>, open: boolean) {
  useEffect(() => {
    if (!open) return;
    const locked = scrollContainers<HTMLElement>(ref.current?.parentElement ?? null, (el) => getComputedStyle(el).overflowY);
    locked.forEach(lockElement);
    return () => locked.forEach(unlockElement);
  }, [open, ref]);
}

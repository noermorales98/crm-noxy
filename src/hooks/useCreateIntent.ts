"use client";

import { useEffect, useRef, useState } from "react";

/** Evento con el que el botón «Nuevo» del sidebar pide abrir un diálogo de crear en la pantalla abierta. */
export const CREATE_EVENT = "noxy:create";
/** Parámetro de la URL con el que llega la misma petición al entrar desde otra pantalla (`?nuevo=deal`). */
export const CREATE_PARAM = "nuevo";

/** Pide abrir el «crear» de `kind`: en la pantalla actual por evento, o navegando con `?nuevo=`. */
export function requestCreate(kind: string, page: string, navigate: (href: string) => void) {
  if (window.location.pathname === page) {
    window.dispatchEvent(new CustomEvent(CREATE_EVENT, { detail: kind }));
    return;
  }
  navigate(`${page}?${CREATE_PARAM}=${encodeURIComponent(kind)}`);
}

/**
 * Abre el diálogo de crear de la pantalla cuando el sidebar lo pide. `ready` espera a que la pantalla
 * tenga lo que necesita (p. ej. el pipeline cargado). Quita `?nuevo=` de la URL para que recargar no lo repita.
 */
export function useCreateIntent(kind: string, open: () => void, ready = true) {
  const openRef = useRef(open);
  useEffect(() => {
    openRef.current = open;
  });
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get(CREATE_PARAM) === kind) {
      url.searchParams.delete(CREATE_PARAM);
      window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
      queueMicrotask(() => setPending(true));
    }
    const onCreate = (event: Event) => {
      if ((event as CustomEvent<string>).detail === kind) setPending(true);
    };
    window.addEventListener(CREATE_EVENT, onCreate);
    return () => window.removeEventListener(CREATE_EVENT, onCreate);
  }, [kind]);

  useEffect(() => {
    if (!pending || !ready) return;
    queueMicrotask(() => {
      setPending(false);
      openRef.current();
    });
  }, [pending, ready]);
}

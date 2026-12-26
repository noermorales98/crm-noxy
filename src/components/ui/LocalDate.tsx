"use client";

import { useSyncExternalStore } from "react";

const never = () => () => {};

/** Fecha en la zona de quien mira. El servidor no la conoce: la deja vacía y el navegador la escribe. */
export function LocalDate({ iso, withTime = false }: { iso: string; withTime?: boolean }) {
  const text = useSyncExternalStore(
    never,
    () => new Date(iso).toLocaleString("es-MX", { day: "numeric", month: "short", year: "numeric", ...(withTime ? { hour: "numeric", minute: "2-digit" } : {}) }),
    () => "",
  );
  return <time dateTime={iso}>{text}</time>;
}

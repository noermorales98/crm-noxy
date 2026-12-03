"use client";

import { useEffect, useState } from "react";

/** La hora actual como estado (se refresca cada `ms`), para no llamar a `Date.now()` durante el render. */
export function useNow(ms = 30_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

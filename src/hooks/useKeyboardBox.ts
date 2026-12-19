"use client";

import { useEffect, useState } from "react";
import { watchKeyboardBox, type ViewportBox } from "@/src/lib/keyboard-viewport";

/**
 * La caja del viewport visual mientras el teclado del móvil está abierto, o `null`.
 * Solo escucha mientras `active` es true (un modal abierto).
 */
export function useKeyboardBox(active: boolean): ViewportBox | null {
  const [box, setBox] = useState<ViewportBox | null>(null);
  useEffect(() => {
    if (!active) return;
    const stop = watchKeyboardBox(window, (next) => setBox((prev) => (prev?.top === next?.top && prev?.height === next?.height ? prev : next)));
    return () => {
      stop();
      setBox(null);
    };
  }, [active]);
  return active ? box : null;
}

"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

type OpenSidebarHandler = () => void;

/** Un detalle (p. ej. una cita) pone su título y su «volver» en la barra móvil, en lugar del nombre de la sección. */
export type MobileDetailHeader = { title: string; backHref: string; backLabel: string };

interface MobileChromeContextValue {
  openMobileSidebar: () => void;
  registerOpenMobileSidebar: (handler: OpenSidebarHandler | null) => void;
  detailHeader: MobileDetailHeader | null;
  setDetailHeader: (header: MobileDetailHeader | null) => void;
}

const MobileChromeContext = createContext<MobileChromeContextValue | null>(null);

export function MobileChromeProvider({ children }: { children: ReactNode }) {
  const openHandlerRef = useRef<OpenSidebarHandler | null>(null);

  const registerOpenMobileSidebar = useCallback((handler: OpenSidebarHandler | null) => {
    openHandlerRef.current = handler;
  }, []);

  const openMobileSidebar = useCallback(() => {
    openHandlerRef.current?.();
  }, []);

  const [detailHeader, setDetailHeader] = useState<MobileDetailHeader | null>(null);

  const value = useMemo(
    () => ({ openMobileSidebar, registerOpenMobileSidebar, detailHeader, setDetailHeader }),
    [openMobileSidebar, registerOpenMobileSidebar, detailHeader],
  );

  return <MobileChromeContext.Provider value={value}>{children}</MobileChromeContext.Provider>;
}

export function useMobileChrome() {
  const ctx = useContext(MobileChromeContext);
  if (!ctx) throw new Error("useMobileChrome must be used within MobileChromeProvider");
  return ctx;
}

export function useOptionalMobileChrome() {
  return useContext(MobileChromeContext);
}

/** Mientras la pantalla esté montada, la barra móvil muestra «volver» y este título; al salir vuelve a la sección. */
export function useMobileDetailHeader(header: MobileDetailHeader) {
  const setDetailHeader = useContext(MobileChromeContext)?.setDetailHeader;
  const { title, backHref, backLabel } = header;
  useEffect(() => {
    if (!setDetailHeader) return;
    setDetailHeader({ title, backHref, backLabel });
    return () => setDetailHeader(null);
  }, [setDetailHeader, title, backHref, backLabel]);
}

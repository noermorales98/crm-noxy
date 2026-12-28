"use client";

import "@/src/styles/crm-framed.css";
import Sidebar from "@/src/components/Sidebar";
import PageBar from "@/src/components/PageBar";
import MobileTopBar from "@/src/components/MobileTopBar";
import MobileMoreSheet from "@/src/components/MobileMoreSheet";
import SettingsMobileNav from "@/src/components/SettingsMobileNav";
import MobileBottomTabBar from "@/src/components/MobileBottomTabBar";
import DbOutageBanner from "@/src/components/DbOutageBanner";
import PermissionGate from "@/src/components/PermissionGate";
import { KbProvider } from "@/src/context/KbContext";
import { EmailProvider } from "@/src/context/EmailContext";
import { SearchProvider } from "@/src/context/SearchContext";
import { MobileChromeProvider } from "@/src/context/MobileChromeContext";
import { usePathname } from "next/navigation";
import { useCrmTheme } from "@/src/context/CrmThemeContext";
import { crmThemeCssVariables, darkTheme } from "@/src/lib/crm-themes";
import { appearanceStyleSheet, appearanceVars } from "@/src/lib/appearance-css";
import { useAppearance } from "@/src/context/AppearanceContext";
import { useEffect, useRef, type CSSProperties } from "react";
import { useContentTransition } from "@/src/components/useContentTransition";

function isHideHeaderRoute(pathname: string) {
  return /^\/kb\/[^/]+$/.test(pathname) || pathname.startsWith("/assistant");
}

export default function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { themeId, theme: baseTheme } = useCrmTheme();
  const { appearance } = useAppearance();
  // Oscuro fijo: la variante oscura del tema. Automático: la clara en línea y el CSS cambia a oscuro si el dispositivo lo pide.
  const theme = appearance.mode === "dark" ? darkTheme(baseTheme) : baseTheme;
  const hideHeader = isHideHeaderRoute(pathname ?? "");
  const frameRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  useContentTransition(contentRef);
  const isAssistant = (pathname ?? "").startsWith("/assistant");

  // La barra de estado y de navegación del sistema (Android/iOS) toman el color del navbar del tema activo.
  useEffect(() => {
    const color = frameRef.current ? getComputedStyle(frameRef.current).getPropertyValue("--color-surface-sidebar").trim() : "";
    if (!color) return;
    let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const created = !meta;
    if (!meta) {
      meta = document.createElement("meta");
      meta.name = "theme-color";
      document.head.appendChild(meta);
    }
    const previous = meta.content;
    meta.content = color;
    // Lo que queda detrás de la barra de navegación inferior (Android/iOS) es el fondo de html/body.
    const html = document.documentElement;
    const previousHtml = html.style.backgroundColor;
    const previousBody = document.body.style.backgroundColor;
    html.style.backgroundColor = color;
    document.body.style.backgroundColor = color;
    return () => {
      html.style.backgroundColor = previousHtml;
      document.body.style.backgroundColor = previousBody;
      if (created) meta?.remove();
      else if (meta) meta.content = previous;
    };
  }, [themeId, appearance.mode, appearance.borders]);

  // Los menús y el Spotlight se pintan fuera del marco (en `body`): para que tomen el tema, el radio, los bordes y el modo oscuro,
  // las mismas variables se publican en la raíz mientras el CRM está abierto y se quitan al salir. En automático se sigue al dispositivo.
  useEffect(() => {
    const html = document.documentElement;
    const query = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const dark = appearance.mode === "dark" || (appearance.mode === "auto" && query.matches);
      const active = dark ? darkTheme(baseTheme) : baseTheme;
      const vars = { ...crmThemeCssVariables(active), ...appearanceVars(active, appearance) } as Record<string, string>;
      for (const [name, value] of Object.entries(vars)) html.style.setProperty(name, value);
      html.style.colorScheme = dark ? "dark" : "light";
      html.dataset.crmRadius = appearance.radius;
      html.dataset.crmScheme = dark ? "dark" : "light";
      return Object.keys(vars);
    };
    let names = apply();
    const onChange = () => {
      names = apply();
    };
    query.addEventListener("change", onChange);
    return () => {
      query.removeEventListener("change", onChange);
      for (const name of names) html.style.removeProperty(name);
      html.style.removeProperty("color-scheme");
      delete html.dataset.crmRadius;
      delete html.dataset.crmScheme;
    };
  }, [baseTheme, appearance]);

  return (
    <SearchProvider>
      <KbProvider>
        <EmailProvider>
          <MobileChromeProvider>
            {/* `relative` + `overflow-clip`: el marco recorta también lo absoluto (los textos `sr-only` de las tarjetas); si no, la página
                entera crece, sale un segundo scroll y el sidebar se mueve. */}
            <div
              ref={frameRef}
              className="noxy-product-frame crm-shell-enter relative flex h-dvh overflow-clip bg-surface-sidebar"
              data-crm-theme={themeId}
              data-appearance={appearance.mode}
              data-borders={appearance.borders}
              style={{ ...crmThemeCssVariables(theme), ...appearanceVars(theme, appearance) } as CSSProperties}
            >
              <style>{appearanceStyleSheet(baseTheme, appearance)}</style>
              {/* Primera parada de Tab: salta la barra lateral y la cabecera hasta el contenido de la pantalla. */}
              <a
                href="#contenido-principal"
                className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-control focus:border focus:border-line focus:bg-surface-elevated focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-text-primary focus:shadow-overlay focus:outline-none focus:ring-2 focus:ring-focus"
              >
                Saltar al contenido
              </a>
              <div className="hidden lg:flex">
                <Sidebar />
              </div>
              <MobileTopBar />
              <MobileMoreSheet />
              <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
                <DbOutageBanner />
                {/* Hoja de contenido: lo que separa el marco claro del trabajo. */}
                <div
                  data-crm-sheet
                  className={`flex min-h-0 flex-1 flex-col overflow-hidden border-line bg-surface-app pt-[calc(3.5rem+env(safe-area-inset-top))] lg:border-l lg:border-t lg:pt-0 ${isAssistant ? "pb-[max(0.5rem,calc(env(safe-area-inset-bottom)-0.75rem))] lg:pb-0" : ""}`}
                >
                  <SettingsMobileNav />
                  {!hideHeader && <PageBar />}
                  {/* Contenido de la pantalla: cada bloque nuevo (carga o pantalla lista) entra suave (useContentTransition). */}
                  <div ref={contentRef} id="contenido-principal" tabIndex={-1} data-crm-content className="flex min-h-0 flex-1 flex-col outline-none">
                    <PermissionGate>{children}</PermissionGate>
                  </div>
                </div>
              </div>
              <MobileBottomTabBar />
            </div>
          </MobileChromeProvider>
        </EmailProvider>
      </KbProvider>
    </SearchProvider>
  );
}

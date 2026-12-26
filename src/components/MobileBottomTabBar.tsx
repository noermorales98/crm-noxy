"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import { Home01Icon, Megaphone01Icon, MoreHorizontalCircle01Icon } from "@hugeicons/core-free-icons";
import { NAV_ICONS } from "@/src/components/sidebar-parts";
import { useMobileTabs } from "@/src/hooks/useMobileTabs";
import { useOptionalMobileChrome } from "@/src/context/MobileChromeContext";
import { activeMobileTab } from "@/src/lib/crm-navigation";

const iconFor = (href: string) => NAV_ICONS[href] ?? (href.startsWith("/contenido") ? Megaphone01Icon : Home01Icon);

const itemClass =
  "relative flex min-h-12 w-full flex-col items-center justify-center gap-0.5 rounded-full px-1 text-xs outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-focus motion-reduce:transition-none";
const ACTIVE = "bg-nav-active font-semibold text-[var(--nav-active-ink)]";
const IDLE = "font-medium text-text-secondary-strong hover:text-text-primary";

/**
 * Barra inferior móvil en cápsula flotante, plana y opaca con borde (decisión del 2026-12-16, F45): Inicio, tres secciones a tu elección y «Más»,
 * que abre la hoja de secciones. El asistente la oculta para no tapar el campo de mensaje.
 */
export default function MobileBottomTabBar() {
  const pathname = usePathname() ?? "/";
  const mobileChrome = useOptionalMobileChrome();
  const { tabs } = useMobileTabs();
  const activeHref = activeMobileTab(pathname, tabs);

  if (pathname === "/assistant" || pathname.startsWith("/assistant/")) return null;
  // Editor de cotizaciones: su barra con el total y «Crear cotización» ocupa el pie en lugar de la navegación.
  // Editores con pie propio (Guardar / Crear): la barra de navegación les quitaba sitio.
  if (pathname === "/cotizaciones/nueva" || pathname === "/projects/create" || /^\/forms\/[^/]+$/.test(pathname ?? "")) return null;

  return (
    <nav
      aria-label="Navegación principal"
      className="fixed inset-x-0 bottom-0 z-[55] flex justify-center px-4 pb-[max(0.5rem,calc(env(safe-area-inset-bottom)-0.75rem))] lg:hidden pointer-events-none"
    >
      <ul className="pointer-events-auto flex w-full max-w-sm items-stretch gap-0.5 rounded-full border border-line bg-surface-elevated p-1.5 shadow-[0_6px_20px_-8px_rgb(0_0_0/0.22),0_1px_3px_rgb(0_0_0/0.06)]">
        {tabs.map((tab) => {
          const isActive = tab.href === activeHref;
          return (
            <li key={tab.href} className="min-w-0 flex-1">
              <Link href={tab.href} aria-current={isActive ? "page" : undefined} className={`${itemClass} ${isActive ? ACTIVE : IDLE}`}>
                <HugeiconsIcon icon={iconFor(tab.href)} size={21} aria-hidden="true" />
                <span className="max-w-full truncate">{tab.label}</span>
              </Link>
            </li>
          );
        })}
        <li className="min-w-0 flex-1">
          <button type="button" aria-haspopup="dialog" onClick={() => mobileChrome?.openMobileSidebar()} className={`${itemClass} ${activeHref === null ? ACTIVE : IDLE}`}>
            <HugeiconsIcon icon={MoreHorizontalCircle01Icon} size={21} aria-hidden="true" />
            <span>Más</span>
          </button>
        </li>
      </ul>
    </nav>
  );
}

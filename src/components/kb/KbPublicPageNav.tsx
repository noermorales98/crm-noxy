"use client";

import Link from "next/link";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowLeft01Icon, ArrowRight01Icon, Home01Icon } from "@hugeicons/core-free-icons";
import type { PublicPageNav } from "@/src/lib/kb-public-nav";

interface KbPublicPageNavProps {
  token: string;
  nav: PublicPageNav;
  folderTitle?: string;
  hasLeftSidebar?: boolean;
  /** Solo si hay texto sin guardar: pregunta antes de salir. */
  onNavigate?: (href: string) => void;
}

function NavButton({
  href,
  disabled,
  label,
  children,
  className = "",
}: {
  href?: string;
  disabled?: boolean;
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  const base =
    "inline-flex items-center justify-center gap-1 rounded-lg text-xs font-medium transition-colors aria-disabled:opacity-35 aria-disabled:pointer-events-none outline-none focus-visible:ring-2 focus-visible:ring-focus";

  if (disabled || !href) {
    return (
      <span className={`${base} ${className}`} aria-disabled="true" title={label}>
        {children}
      </span>
    );
  }

  return (
    <Link href={href} className={`${base} ${className}`} title={label} aria-label={label}>
      {children}
    </Link>
  );
}

export default function KbPublicPageNav({
  token,
  nav,
  folderTitle,
  hasLeftSidebar = false,
  onNavigate,
}: KbPublicPageNavProps) {
  const homeHref = `/docs/s/${token}`;
  const prevHref = nav.prev ? `/docs/s/${token}/${nav.prev.id}` : undefined;
  const nextHref = nav.next ? `/docs/s/${token}/${nav.next.id}` : undefined;

  const ask = (event: React.MouseEvent<HTMLElement>) => {
    const href = (event.target as HTMLElement).closest("a")?.getAttribute("href");
    if (!onNavigate || !href || event.metaKey || event.ctrlKey) return;
    event.preventDefault();
    event.stopPropagation();
    onNavigate(href);
  };

  const desktopPrevLeft = hasLeftSidebar
    ? "md:left-[calc(18rem+0.75rem)] lg:left-[calc(20rem+0.75rem)]"
    : "md:left-6";

  return (
    <div className="contents" onClickCapture={ask}>
      {/* Mobile navbar — fixed at viewport top */}
      <nav
        className="fixed inset-x-0 top-0 z-50 border-b border-line bg-surface-elevated md:hidden"
        aria-label="Navegación entre documentos"
      >
        <div className="crm-safe-top">
          <div className="flex h-14 items-center gap-1 px-2">
            <NavButton
              href={prevHref}
              disabled={!nav.prev}
              label={nav.prev ? `Anterior: ${nav.prev.title}` : "Sin documento anterior"}
              className="size-11 shrink-0 text-text-primary hover:bg-nav-hover"
            >
              <HugeiconsIcon icon={ArrowLeft01Icon} aria-hidden="true" size={18} />
            </NavButton>

            <div className="flex min-w-0 flex-1 flex-col items-center px-1">
              <Link
                href={homeHref}
                className="inline-flex min-h-8 max-w-full items-center gap-1 rounded-control px-2 text-sm font-medium text-text-secondary transition-colors hover:bg-nav-hover hover:text-text-primary"
                title={folderTitle ? `Volver a ${folderTitle}` : "Inicio de la carpeta"}
              >
                <HugeiconsIcon icon={Home01Icon} aria-hidden="true" size={12} />
                <span className="truncate ">{folderTitle || "Inicio"}</span>
              </Link>
              <p className="text-xs tabular-nums text-text-secondary">
                {nav.index + 1} de {nav.total}
              </p>
            </div>

            <NavButton
              href={nextHref}
              disabled={!nav.next}
              label={nav.next ? `Siguiente: ${nav.next.title}` : "Sin documento siguiente"}
              className="size-11 shrink-0 text-text-primary hover:bg-nav-hover"
            >
              <HugeiconsIcon icon={ArrowRight01Icon} aria-hidden="true" size={18} />
            </NavButton>
          </div>
        </div>
      </nav>

      {/* Spacer so content clears the fixed mobile navbar */}
      <div className="h-[calc(3.5rem+env(safe-area-inset-top,0px))] shrink-0 md:hidden" aria-hidden />

      {/* Desktop floating buttons — fixed, vertically centered in viewport */}
      {nav.prev && (
        <Link
          href={prevHref!}
          className={`hidden md:flex fixed top-1/2 -translate-y-1/2 z-40 w-11 h-11 items-center justify-center rounded-full bg-surface-elevated border border-line text-text-primary hover:bg-nav-hover transition-colors ${desktopPrevLeft}`}
          title={`Anterior: ${nav.prev.title}`}
          aria-label={`Anterior: ${nav.prev.title}`}
        >
          <HugeiconsIcon icon={ArrowLeft01Icon} aria-hidden="true" size={20} />
        </Link>
      )}
      {nav.next && (
        <Link
          href={nextHref!}
          className="hidden md:flex fixed top-1/2 -translate-y-1/2 right-6 z-40 w-11 h-11 items-center justify-center rounded-full bg-surface-elevated border border-line text-text-primary hover:bg-nav-hover transition-colors"
          title={`Siguiente: ${nav.next.title}`}
          aria-label={`Siguiente: ${nav.next.title}`}
        >
          <HugeiconsIcon icon={ArrowRight01Icon} aria-hidden="true" size={20} />
        </Link>
      )}
    </div>
  );
}

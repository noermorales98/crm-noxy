"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon, CheckmarkCircle02Icon, Home01Icon, Megaphone01Icon, Search01Icon, Settings01Icon, User02Icon } from "@hugeicons/core-free-icons";
import { NAV_ICONS } from "@/src/components/sidebar-parts";
import OrgSwitchList from "@/src/components/org/OrgSwitchList";
import { useDialog } from "@/src/components/ui";
import { useOptionalMobileChrome } from "@/src/context/MobileChromeContext";
import { useKeyboardBox } from "@/src/hooks/useKeyboardBox";
import { useMobileTabs } from "@/src/hooks/useMobileTabs";
import { MAX_CUSTOM_TABS, activeNavHref, visibleModes } from "@/src/lib/crm-navigation";
import type { ModulePermissions, RoleName } from "@/src/lib/permissions";

function iconFor(href: string) {
  return NAV_ICONS[href] ?? (href.startsWith("/contenido") ? Megaphone01Icon : Home01Icon);
}

/**
 * Menú «Más» del móvil: hoja que sube desde abajo con un buscador y todas las secciones en dos columnas,
 * con su nombre completo. Al pie, las cuentas y «Personalizar barra inferior».
 * No reutiliza la sidebar de escritorio. Se abre desde la barra inferior y desde el botón de menú.
 */
export default function MobileMoreSheet() {
  const pathname = usePathname() ?? "/";
  const { data: session } = useSession();
  const mobileChrome = useOptionalMobileChrome();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [query, setQuery] = useState("");
  const { selected, toggle, reset } = useMobileTabs();
  const ref = useRef<HTMLDivElement>(null);
  const close = useCallback(() => {
    setOpen(false);
    setEditing(false);
    setQuery("");
  }, []);
  useDialog(ref, open, close);
  // En iOS y Android el teclado no encoge la página, solo el viewport visual: con él abierto, la hoja se ancla encima del teclado.
  const keyboard = useKeyboardBox(open);
  // En pantallas táctiles el foco va a la hoja, no al buscador: así no se abre el teclado al entrar.
  useEffect(() => {
    if (open && window.matchMedia("(pointer: coarse)").matches) ref.current?.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    if (!mobileChrome) return;
    mobileChrome.registerOpenMobileSidebar(() => setOpen(true));
    return () => mobileChrome.registerOpenMobileSidebar(null);
  }, [mobileChrome]);

  // Cambiar de pantalla cierra la hoja.
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    if (open) close();
  }

  const role = session?.role as RoleName | undefined;
  const permissions = session?.permissions as ModulePermissions | undefined;
  const modes = visibleModes(role, permissions);
  const all = modes.flatMap((mode) => mode.groups.flatMap((group) => group.items.map((item) => item.href)));
  const active = activeNavHref(pathname, all);

  if (!open) return null;

  // Filas con el nombre completo, en dos columnas (antes: iconos en cuadrícula de 4 con nombres recortados).
  const rowClass =
    "flex min-h-11 min-w-0 items-center gap-2.5 rounded-control px-2 text-left text-sm outline-none transition-colors hover:bg-nav-hover focus-visible:ring-2 focus-visible:ring-focus";
  const full = selected.length >= MAX_CUSTOM_TABS;
  const needle = query.trim().toLocaleLowerCase("es");
  const matches = (label: string) => !needle || label.toLocaleLowerCase("es").normalize("NFD").replace(/\p{M}/gu, "").includes(needle.normalize("NFD").replace(/\p{M}/gu, ""));

  const row = (href: string, label: string, icon: typeof Home01Icon, isActive: boolean, pickable = false) => {
    if (editing && pickable) {
      const picked = selected.includes(href);
      return (
        <button key={href} type="button" aria-pressed={picked} disabled={!picked && full} onClick={() => toggle(href)} className={`${rowClass} disabled:opacity-40 ${picked ? "bg-nav-active font-semibold text-[var(--nav-active-ink)]" : "text-text-primary"}`}>
          <HugeiconsIcon icon={picked ? CheckmarkCircle02Icon : icon} size={18} aria-hidden="true" className="shrink-0" />
          <span className="min-w-0 flex-1 leading-tight">{label}</span>
        </button>
      );
    }
    if (editing) return null;
    return (
      <Link
        key={href}
        href={href}
        onClick={close}
        aria-current={isActive ? "page" : undefined}
        className={`${rowClass} ${isActive ? "bg-nav-active font-semibold text-[var(--nav-active-ink)]" : "text-text-primary"}`}
      >
        <HugeiconsIcon icon={icon} size={18} aria-hidden="true" className={`shrink-0 ${isActive ? "" : "text-text-secondary-strong"}`} />
        <span className="min-w-0 flex-1 leading-tight">{label}</span>
      </Link>
    );
  };

  // Un bloque por modo (sin el segundo nivel «Principal», «Agenda»…), filtrado por la búsqueda.
  const blocks = [
    ...modes.map((mode) => ({ key: mode.key, label: mode.label, items: mode.groups.flatMap((group) => group.items).filter((item) => matches(item.label)) })),
  ].filter((block) => block.items.length > 0);
  const account = [
    { href: "/settings", label: "Ajustes", icon: Settings01Icon },
    { href: "/profile", label: "Perfil", icon: User02Icon },
  ].filter((item) => matches(item.label));

  return (
    <div className="fixed inset-0 z-[70] flex items-end bg-brand-obsidian/35 lg:hidden" style={keyboard ? { top: keyboard.top, height: keyboard.height, bottom: "auto" } : undefined} onClick={close}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label="Menú"
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
        style={keyboard ? { maxHeight: keyboard.height, paddingBottom: "1rem" } : undefined}
        className="crm-sheet-up max-h-[90dvh] outline-none w-full overflow-y-auto rounded-t-2xl border border-b-0 border-line bg-surface-elevated pb-[calc(1rem+env(safe-area-inset-bottom))]"
      >
        <div className="sticky top-0 z-10 flex flex-col gap-2 bg-surface-elevated px-4 pb-2 pt-5">
          <span aria-hidden="true" className="absolute left-1/2 top-2 h-1 w-10 -translate-x-1/2 rounded-full bg-line" />
          <div className="flex items-center gap-2">
            {editing ? (
              <h2 className="min-w-0 flex-1 text-base font-semibold text-text-primary">Tu barra inferior</h2>
            ) : (
              <label className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-full border border-line bg-surface-sidebar px-3 focus-within:ring-2 focus-within:ring-focus">
                <HugeiconsIcon icon={Search01Icon} size={16} aria-hidden="true" className="shrink-0 text-text-secondary" />
                <span className="sr-only">Buscar sección</span>
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Buscar sección"
                  className="min-w-0 flex-1 bg-transparent text-base text-text-primary outline-none placeholder:text-text-secondary"
                />
              </label>
            )}
            <button type="button" onClick={close} aria-label="Cerrar menú" className="flex size-11 shrink-0 items-center justify-center rounded-full text-text-secondary hover:bg-nav-hover">
              <HugeiconsIcon icon={Cancel01Icon} size={18} aria-hidden="true" />
            </button>
          </div>
          {editing && (
            <p className="flex items-center justify-between gap-3 text-sm text-text-secondary">
              <span>Inicio y Más son fijos. Elige hasta {MAX_CUSTOM_TABS} ({selected.length} de {MAX_CUSTOM_TABS}).</span>
              <button type="button" onClick={reset} className="min-h-11 shrink-0 px-2 text-sm font-semibold text-action-ink hover:underline">
                Restablecer
              </button>
            </p>
          )}
        </div>
        <div className="flex flex-col gap-2 px-2 pb-2">
          {blocks.map((block) => (
            <section key={block.key} aria-label={block.label}>
              <h3 className="px-2 pb-0.5 text-xs font-medium text-text-secondary">{block.label}</h3>
              <div className="grid grid-cols-2 gap-x-1">
                {block.items.map((item) => row(item.href, item.label, iconFor(item.href), item.href === active, item.href !== "/"))}
              </div>
            </section>
          ))}
          {!editing && account.length > 0 && (
            <section aria-label="Cuenta">
              <h3 className="px-2 pb-0.5 text-xs font-medium text-text-secondary">Cuenta</h3>
              <div className="grid grid-cols-2 gap-x-1">{account.map((item) => row(item.href, item.label, item.icon, item.href === active))}</div>
            </section>
          )}
          {blocks.length === 0 && account.length === 0 && (
            <p className="px-2 py-6 text-center text-sm text-text-secondary">Ninguna sección se llama «{query.trim()}».</p>
          )}
          {!editing && !needle && (
            <div className="border-t border-line pt-2">
              <OrgSwitchList />
            </div>
          )}
          <button
            type="button"
            onClick={() => { setEditing((value) => !value); setQuery(""); }}
            className="mx-2 mt-1 inline-flex min-h-11 items-center justify-center rounded-full border border-line px-4 text-sm font-medium text-text-primary hover:bg-nav-hover"
          >
            {editing ? "Listo" : "Personalizar barra inferior"}
          </button>
        </div>
      </div>
    </div>
  );
}

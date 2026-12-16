/** Shared CRM UI class strings — Noxy product design system */

// @ts-expect-error Node's native TypeScript runner requires an explicit extension.
import { buttonClass } from "../components/ui/button-class.ts";

export const pageMain = "flex-1 min-h-0 overflow-x-hidden overflow-y-auto bg-surface-app";
export const pageMainFlex = "flex-1 min-h-0 overflow-hidden flex flex-col bg-surface-app";

export const card = "bg-surface-elevated rounded-surface border border-border-subtle p-5";
export const cardInteractive = "bg-surface-elevated rounded-surface border border-border-subtle p-5 transition-colors duration-200 hover:bg-nav-hover";

export const input =
  "w-full min-h-11 px-3 py-2.5 rounded-control border border-border-subtle bg-surface-elevated text-text-primary text-sm outline-none focus:border-focus focus:ring-2 focus:ring-focus/15 transition-colors duration-200";

export const inputCompact =
  "w-full min-h-10 px-3 py-2 rounded-control border border-border-subtle bg-surface-elevated text-text-primary text-sm outline-none focus:border-focus focus:ring-2 focus:ring-focus/15 transition-colors duration-200";

/** Botón primario como clases (para enlaces con aspecto de botón). En botones usa `<Button>` de `@/src/components/ui`. */
export const btnPrimary = buttonClass({ variant: "primary" });

export const btnGhost =
  "inline-flex min-h-11 items-center justify-center bg-surface-sidebar text-text-primary rounded-control px-3 py-2 text-sm font-medium hover:bg-nav-hover transition-colors duration-200";

export const btnGhostActive = "inline-flex min-h-11 items-center justify-center bg-nav-active text-action-ink rounded-control px-3 py-2 text-sm font-semibold";

export const sectionLabel =
  "text-xs font-semibold text-text-secondary";

export const tableRow = "border-b border-border-subtle last:border-0";

export const modalOverlay = "fixed inset-0 z-[100] flex items-center justify-center bg-black/20 p-4";

export const modalPanel = "bg-surface-elevated rounded-surface w-full overflow-hidden flex flex-col shadow-overlay";

export const dropdownPanel = "crm-floating-menu absolute z-50 bg-surface-elevated rounded-surface border border-border-subtle py-1 overflow-hidden";

export const searchInput =
  "relative flex items-center w-full min-h-10 rounded-control border border-border-subtle bg-surface-elevated px-3 focus-within:border-focus focus-within:ring-2 focus-within:ring-focus/15 transition-colors duration-200";

export const iconPrimary = "#0B0B18";
export const iconSecondary = "#6B7184";

/** Selector en línea (barras de filtros): mismo campo, ancho según su contenido. */
export const selectInline = input.replace("w-full", "w-auto");

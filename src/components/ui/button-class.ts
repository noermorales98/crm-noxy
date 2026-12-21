import { cn } from "./cn.ts";

export type ButtonVariant = "primary" | "secondary";
export type ButtonSize = "md" | "sm";

/**
 * Clases del botón del CRM (DESIGN.md · Components › Buttons). Única fuente: la usan `<Button>`,
 * `btnPrimary` de `src/lib/crm-ui.ts` y los enlaces con aspecto de botón.
 * - Forma: radio `control` (10px); 44px de alto en móvil y 40px en escritorio.
 * - Primario: acción del tema, hover con la variante secundaria del tema. Secundario: Lavanda con Obsidiana.
 * - Foco: el anillo global de `:focus-visible` (2px, offset 2px). Pulsación: `crm-press` (baja 1px).
 * `className` es solo para colocación (ancho, flex, márgenes); no repite color, alto ni radio.
 * Para ocultar por tamaño usa `max-lg:hidden` (no `hidden lg:inline-flex`): `cn` solo concatena y el
 * `inline-flex` de la base ganaría a `hidden`.
 */
const BASE =
  "crm-press inline-flex min-h-11 lg:min-h-10 shrink-0 items-center justify-center gap-2 rounded-control font-semibold transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-50";

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-action-primary text-action-primary-foreground hover:bg-action-secondary disabled:hover:bg-action-primary",
  // `crm-btn-secondary`: en oscuro el relleno pasa a un velo claro (crm-framed.css), porque las superficies oscuras del tema son casi iguales.
  secondary: "crm-btn-secondary bg-surface-sidebar text-text-primary hover:bg-nav-hover disabled:hover:bg-surface-sidebar",
};

const SIZES: Record<ButtonSize, string> = {
  md: "px-4 py-2 text-sm",
  sm: "px-3 py-1.5 text-xs",
};

export function buttonClass({
  variant = "primary",
  size = "md",
  className,
}: { variant?: ButtonVariant; size?: ButtonSize; className?: string } = {}): string {
  return cn(BASE, VARIANTS[variant], SIZES[size], className);
}

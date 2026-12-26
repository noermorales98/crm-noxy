import { cn } from "./cn.ts";

export type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "link" | "danger";
export type ButtonSize = "md" | "sm" | "xs";

/**
 * Clases del botón del CRM (DESIGN.md · Components › Buttons). Única fuente: la usan `<Button>`,
 * `btnPrimary` de `src/lib/crm-ui.ts` y los enlaces con aspecto de botón.
 * - Forma: radio `control` (10px); 44px de alto en móvil y 40px en escritorio.
 * - Primario: acción del tema, hover con la variante secundaria del tema. Secundario: Lavanda con Obsidiana.
 * - Contorno: blanco con borde y tinta de acción (la acción afirmativa de una fila). Discreto: solo texto gris
 *   («Descartar»). Enlace: texto con la tinta de acción («Agregar las N tareas», «Abrir todas»).
 * - Peligro: relleno rojo, solo para confirmar algo que no se puede deshacer.
 * - Tamaño `xs`: 32px en escritorio (filas densas). Los botones de solo icono usan `iconButtonClass`.
 * - Foco: el anillo global de `:focus-visible` (2px, offset 2px). Pulsación: `crm-press` (baja 1px).
 * `className` es solo para colocación (ancho, flex, márgenes); no repite color, alto ni radio.
 * Para ocultar por tamaño usa `max-lg:hidden` (no `hidden lg:inline-flex`): `cn` solo concatena y el
 * `inline-flex` de la base ganaría a `hidden`.
 */
const BASE =
  "crm-press inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-control transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-50";

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-action-primary text-action-primary-foreground font-semibold hover:bg-action-secondary disabled:hover:bg-action-primary",
  // `crm-btn-secondary`: en oscuro el relleno pasa a un velo claro (crm-framed.css), porque las superficies oscuras del tema son casi iguales.
  secondary: "crm-btn-secondary bg-surface-sidebar font-semibold text-text-primary hover:bg-nav-hover disabled:hover:bg-surface-sidebar",
  // `crm-btn-outline`: en oscuro el borde se aclara (crm-framed.css); el del tema casi no se ve sobre la tarjeta.
  outline: "crm-btn-outline border border-line bg-surface-elevated font-semibold text-action-ink hover:bg-nav-hover disabled:hover:bg-surface-elevated",
  ghost: "font-medium text-text-secondary hover:bg-nav-hover hover:text-text-primary",
  // `crm-btn-link`: en el detalle de cita lleva subrayado (crm-framed.css), porque con temas neutros la tinta es casi el texto.
  link: "crm-btn-link font-semibold text-action-ink hover:bg-nav-hover",
  // La tinta es la superficie: blanca en claro y oscura en oscuro, donde el rojo del tema es claro.
  danger: "bg-danger font-semibold text-surface-elevated hover:brightness-90 disabled:hover:brightness-100",
};

const SIZES: Record<ButtonSize, string> = {
  md: "px-4 py-2 text-sm lg:min-h-10",
  sm: "px-3 py-1.5 text-xs lg:min-h-10",
  xs: "px-2.5 text-xs lg:min-h-8",
};

export function buttonClass({
  variant = "primary",
  size = "md",
  className,
}: { variant?: ButtonVariant; size?: ButtonSize; className?: string } = {}): string {
  return cn(BASE, VARIANTS[variant], SIZES[size], className);
}

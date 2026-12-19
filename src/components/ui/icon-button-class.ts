import { cn } from "./cn.ts";

/**
 * Capa de un diálogo o panel modal: fija, a pantalla completa y por encima de las barras móviles (z-55).
 * El menú «Más» va por encima (z-70). Única fuente para DetailDialog y WidgetPicker.
 */
export const dialogLayerClass = "fixed inset-0 z-[60]";

export type IconButtonVariant = "outlined" | "plain" | "ghost";

const BASE = "flex shrink-0 items-center justify-center text-text-secondary aria-disabled:opacity-40";

const VARIANTS: Record<IconButtonVariant, string> = {
  // Sobre una tarjeta: 32 px, con borde (Subir, Bajar, Quitar, asa).
  outlined:
    "size-8 rounded-[8px] border border-line bg-surface-elevated hover:text-text-primary aria-disabled:hover:text-text-secondary",
  // Sin borde ni fondo, 32 px (asa dentro de una pestaña).
  plain: "size-8 rounded-[8px] hover:text-text-primary",
  // Redondo; 44 px en móvil por la regla táctil y 28 px en escritorio (acciones dentro de una pestaña).
  ghost:
    "size-11 rounded-full hover:bg-nav-hover hover:text-text-primary aria-disabled:hover:bg-transparent aria-disabled:hover:text-text-secondary lg:size-7",
};

const TONES = {
  danger: "hover:border-danger/40 hover:!bg-danger-soft hover:!text-danger",
} as const;

/**
 * Clases de un botón de solo icono (el nombre accesible va en `aria-label`). El foco es el anillo global de
 * `:focus-visible`: no se anula. `className` es solo para colocación (por ejemplo `max-sm:hidden`).
 */
export function iconButtonClass({
  variant,
  tone,
  className,
}: {
  variant: IconButtonVariant;
  tone?: keyof typeof TONES;
  className?: string;
}): string {
  return cn(BASE, VARIANTS[variant], tone && TONES[tone], className);
}

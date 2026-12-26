import Link from "next/link";
import type { ReactNode } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import type { BlockIcon } from "./Block";
import { Chip } from "./Chip";
import { cn } from "./cn";
import { statLayout } from "@/src/lib/stat-layout";

export type StatItem = {
  /** Decorativo, junto a la etiqueta. */
  icon?: BlockIcon;
  label: string;
  value: ReactNode;
  delta?: string;
  tone?: "up" | "down";
  /** Aviso urgente junto a la cifra (Lima). */
  flag?: string;
  /** La cifra se lee como peligro (texto `text-danger`); va siempre junto a `flag` para no depender solo del color. */
  alert?: boolean;
  /** Si hay destino, la celda entera es un enlace con nombre «<etiqueta>: <valor>». */
  href?: string;
};

type StatStripProps = { items: StatItem[] };

/** Multimoneda («USD 1 · MXN 2»): cada parte en su propia línea; el valor nunca se recorta. */
function renderValue(value: ReactNode): ReactNode {
  if (typeof value !== "string" || !value.includes(" · ")) return value;
  return value.split(" · ").map((part, i) => (
    <span key={i} className="block">
      {part}
    </span>
  ));
}

/** Nombre accesible del enlace de la celda: «etiqueta: valor»; si el valor no es texto, solo la etiqueta. */
function linkName(label: string, value: ReactNode): string {
  const text = typeof value === "string" || typeof value === "number" ? String(value) : "";
  return text ? `${label}: ${text}` : label;
}

// Literales completos para que Tailwind los vea.
const LG_COLS: Record<number, string> = { 1: "lg:grid-cols-1", 2: "lg:grid-cols-2", 3: "lg:grid-cols-3", 4: "lg:grid-cols-4", 5: "lg:grid-cols-5" };
const BASE_SPAN: Record<number, string> = { 1: "", 2: "col-span-2" };
// `lg:col-span-1` es explícito: sin él, el `col-span-2` de móvil se heredaría en escritorio y rompería la fila.
const LG_SPAN: Record<number, string> = { 1: "lg:col-span-1", 2: "lg:col-span-2", 3: "lg:col-span-3", 4: "lg:col-span-4", 5: "lg:col-span-5" };

/** Clases de la rejilla de la franja (divisores de 1 px). La comparte la edición de Inicio para que editar se vea como leer. */
export function statGridClass(lgCols: number): string {
  return cn("grid grid-cols-2 gap-px overflow-hidden rounded-surface border border-line bg-line", LG_COLS[lgCols]);
}

/** Cuántas columnas ocupa una celda en móvil y en escritorio (statLayout). */
export function statSpanClass(baseSpan: number, lgSpan: number): string {
  return cn(BASE_SPAN[baseSpan], LG_SPAN[lgSpan]);
}

/** Una celda de la franja. Sin `className` de reparto: quien la coloca (lectura o edición) decide su ancho. */
export function StatCell({ item, className, plain }: { item: StatItem; className?: string; plain?: boolean }) {
  const { icon, label, value, delta, tone, flag, alert, href } = item;
  return (
    <div
      className={cn(
        "relative min-w-0 bg-surface-elevated px-3.5 py-3 sm:px-5 sm:py-4",
        className,
        !plain && href && "hover:bg-nav-hover has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-inset has-[a:focus-visible]:ring-focus",
      )}
    >
      {/* Con enlace, el enlace ya se llama «etiqueta: valor»: el dt se oculta para que no se lea dos veces. */}
      <dt aria-hidden={href ? true : undefined} className="flex items-start gap-1.5 text-xs font-semibold text-text-secondary">
        {icon && <HugeiconsIcon icon={icon} size={16} aria-hidden="true" className="shrink-0" />}
        <span className="min-w-0">{label}</span>
      </dt>
      <dd className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-2xl font-semibold leading-tight tracking-[-0.02em] tabular-nums text-text-primary">
        <span className={cn("min-w-0 break-words", alert && "text-danger")}>
          {href ? (
            // El enlace cubre toda la celda (after:inset-0); el nombre accesible es «<etiqueta>: <valor>», una sola vez.
            <Link href={href} aria-label={linkName(label, value)} data-focus-on-parent className="after:absolute after:inset-0">
              {renderValue(value)}
            </Link>
          ) : (
            renderValue(value)
          )}
        </span>
        {delta && (
          <span
            className={cn(
              "text-xs font-semibold tracking-normal",
              tone === "down" ? "text-danger" : tone === "up" ? "text-success" : "text-text-secondary",
            )}
          >
            {delta}
          </span>
        )}
        {flag && <Chip tone="hot">{flag}</Chip>}
      </dd>
    </div>
  );
}

export function StatStrip({ items }: StatStripProps) {
  if (items.length === 0) return null;
  const { lgCols, baseSpans, lgSpans } = statLayout(items.length);
  return (
    // Divisores: la rejilla es de color de línea y cada celda de color de tarjeta, separadas 1px (gap-px). Así la línea es continua
    // aunque las celdas tengan alturas distintas, y la última celda se estira (statLayout) para no dejar huecos.
    <dl className={statGridClass(lgCols)}>
      {items.map((item, index) => (
        <StatCell key={`${index}-${item.label}`} item={item} className={statSpanClass(baseSpans[index], lgSpans[index])} />
      ))}
    </dl>
  );
}

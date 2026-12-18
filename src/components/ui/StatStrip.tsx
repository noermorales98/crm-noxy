import Link from "next/link";
import type { ReactNode } from "react";
import { Chip } from "./Chip";
import { cn } from "./cn";

export type StatItem = {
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

export function StatStrip({ items }: StatStripProps) {
  return (
    <dl className="grid grid-cols-2 overflow-hidden rounded-surface border border-line bg-surface-elevated lg:grid-cols-4">
      {items.map(({ label, value, delta, tone, flag, alert, href }, index) => (
        <div
          key={`${index}-${label}`}
          className={cn(
            "relative min-w-0 border-line px-3.5 py-3 sm:px-5 sm:py-4",
            // Rejilla de 2 columnas (< lg) y de 4 (lg): divisores entre celdas para cualquier número de cifras.
            index % 2 === 1 && "border-l",
            index >= 2 && "border-t",
            index % 4 === 0 ? "lg:border-l-0" : "lg:border-l",
            index < 4 && "lg:border-t-0",
            href && "hover:bg-nav-hover has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-inset has-[a:focus-visible]:ring-focus",
          )}
        >
          <dt className="text-xs font-semibold text-text-secondary">{label}</dt>
          <dd className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xl font-semibold leading-tight tracking-[-0.02em] tabular-nums text-text-primary sm:text-2xl lg:text-[28px]">
            <span className={cn("min-w-0 break-words", alert && "text-danger")}>
              {href ? (
                // El enlace cubre toda la celda (after:inset-0); el nombre accesible es «<etiqueta>: <valor>».
                <Link href={href} className="outline-none after:absolute after:inset-0">
                  <span className="sr-only">{label}: </span>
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
      ))}
    </dl>
  );
}

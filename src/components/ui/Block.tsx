"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "./cn";

/** `context` se suma al nombre accesible sin verse («Ver todo» + «de Pagos recientes»): evita enlaces que suenan iguales. */
type BlockAction = { label: string; href?: string; onClick?: () => void; context?: string };

type BlockProps = {
  title: string;
  action?: BlockAction | BlockAction[];
  children: ReactNode;
  className?: string;
};

export function Block({ title, action, children, className }: BlockProps) {
  return (
    <section className={cn("min-w-0 rounded-surface border border-line bg-surface-elevated", className)}>
      <header className="flex min-h-12 items-center gap-3 border-b border-line px-3.5 sm:min-h-14 sm:px-5">
        <h2 className="min-w-0 flex-1 break-words py-2 text-base font-semibold text-text-primary">{title}</h2>
        {(Array.isArray(action) ? action : action ? [action] : []).map((item) =>
          item.href ? (
            <Link
              key={item.label}
              href={item.href}
              className="-mr-2 inline-flex min-h-11 lg:min-h-10 items-center rounded-control px-2 text-sm font-semibold text-action-ink hover:underline"
            >
              {item.label}
              {item.context && <span className="sr-only"> {item.context}</span>}
            </Link>
          ) : (
            <button
              key={item.label}
              type="button"
              onClick={item.onClick}
              className="-mr-2 inline-flex min-h-11 lg:min-h-10 items-center rounded-control px-2 text-sm font-semibold text-action-ink hover:underline"
            >
              {item.label}
              {item.context && <span className="sr-only"> {item.context}</span>}
            </button>
          ),
        )}
      </header>
      {children}
    </section>
  );
}

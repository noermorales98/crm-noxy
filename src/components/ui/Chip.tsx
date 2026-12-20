import type { ReactNode } from "react";
import { cn } from "./cn";

// DESIGN.md · Chips: Lavanda para neutral, resalte (--highlight) para énfasis, siempre con Obsidiana: lima en tema claro y el verde de pipeline en oscuro.
const TONES = {
  neutral: "border border-line text-text-secondary-strong",
  hot: "bg-highlight text-brand-obsidian",
  late: "bg-danger-soft text-danger",
  done: "bg-success-soft text-success",
  warn: "bg-warning-soft text-warning",
  info: "bg-tone-blue-soft text-tone-blue",
} as const;

export type ChipTone = keyof typeof TONES;

type ChipProps = {
  tone?: ChipTone;
  /** El texto es obligatorio: el estado nunca depende solo del color. */
  children: ReactNode;
};

export function Chip({ tone = "neutral", children }: ChipProps) {
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center whitespace-nowrap rounded-full px-2.5 text-xs font-semibold",
        TONES[tone],
      )}
    >
      {children}
    </span>
  );
}

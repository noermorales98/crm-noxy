"use client";

import { cloneElement, useId, type ReactElement } from "react";
import { cn } from "@/src/components/ui";

type Control = ReactElement<{ id?: string; "aria-invalid"?: boolean; "aria-describedby"?: string }>;

/** Etiqueta, campo y su error o ayuda, enlazados para el lector de pantalla. */
export function Field({ label, error, hint, className, children }: { label: string; error?: string; hint?: string; className?: string; children: Control }) {
  const id = useId();
  const note = error || hint;
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", className)}>
      <label htmlFor={id} className="text-sm font-medium text-text-primary">{label}</label>
      {cloneElement(children, { id, "aria-invalid": error ? true : undefined, "aria-describedby": note ? `${id}-note` : undefined })}
      {note && <p id={`${id}-note`} className={cn("text-xs", error ? "text-danger" : "text-text-secondary")}>{note}</p>}
    </div>
  );
}

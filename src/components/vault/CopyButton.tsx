"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/src/components/ui";

/** Copia sin mostrar el valor y dice si funcionó, a la vista y al lector de pantalla. */
export default function CopyButton({ value, what, entryLabel }: { value: string; what: "contraseña" | "usuario"; entryLabel: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function copy() {
    window.clearTimeout(timer.current);
    let next: "copied" | "failed" = "copied";
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      next = "failed";
    }
    setState(next);
    timer.current = window.setTimeout(() => setState("idle"), next === "copied" ? 2000 : 6000);
  }

  const done = what === "contraseña" ? "Contraseña copiada" : "Usuario copiado";
  const failed = what === "contraseña" ? "No se pudo copiar. Muéstrala y cópiala a mano." : "No se pudo copiar. Selecciónalo y cópialo a mano.";
  return (
    <>
      <Button variant="secondary" size="xs" onClick={copy} aria-label={`Copiar ${what} de ${entryLabel}`}>
        {state === "copied" ? "¡Copiado!" : "Copiar"}
      </Button>
      <span role="status" className={state === "failed" ? "basis-full rounded-control bg-danger-soft px-3 py-2 text-xs text-danger" : "sr-only"}>
        {state === "copied" ? done : state === "failed" ? failed : ""}
      </span>
    </>
  );
}

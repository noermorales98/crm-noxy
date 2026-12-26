"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useHeader } from "@/src/context/HeaderContext";

const SECTION_LABELS: Record<string, string> = { tareas: "Tareas", docs: "Docs", registros: "Registrados", correo: "Correo", actividad: "Historial" };

/** Título de la pestaña y botón de volver de la ficha de proyecto. */
export function ProjectHeaderSetter({ projectName }: { projectName: string }) {
  const { setConfig, resetState } = useHeader();
  const pathname = usePathname();

  useEffect(() => {
    resetState();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const section = SECTION_LABELS[pathname?.split("/")[3] ?? ""];
    setConfig({ title: section ? `${projectName} · ${section}` : projectName, backHref: "/projects", pageHeader: true });
    return () => setConfig({});
  }, [projectName, pathname, setConfig]);

  return null;
}

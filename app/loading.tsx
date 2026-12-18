"use client";

import { usePathname } from "next/navigation";
import { isPublicRoute } from "@/src/components/AppShell";
import { useThemeBoot } from "@/src/context/CrmThemeContext";
import { Skeleton } from "@/src/components/ui";

function ContentSkeleton() {
  return (
    <main data-route-skeleton className="flex min-h-0 flex-1 flex-col gap-5 overflow-hidden bg-surface-app px-4 py-5 sm:px-6 sm:py-6">
      <Skeleton shape="stats" label="Cargando la pantalla" />
      <Skeleton shape="rows" count={6} />
    </main>
  );
}

/**
 * Mientras el servidor prepara una pantalla. En las pantallas del CRM (Inicio incluido) el marco y la barra lateral ya vienen
 * de AppShell y solo el contenido espera; aparece con un pequeño retraso para no destellar si la pantalla carga rápido.
 * En pantallas públicas (login, formularios, landing) no se muestra nada.
 */
export default function Loading() {
  const pathname = usePathname() ?? "";
  const signedIn = useThemeBoot().org !== null;
  if (!signedIn) return null;
  if (pathname !== "/" && isPublicRoute(pathname)) return null;
  return <ContentSkeleton />;
}

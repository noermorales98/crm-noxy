"use client";

import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import DashboardShell from "@/src/components/DashboardShell";
import { CrmThemeProvider } from "@/src/context/CrmThemeContext";

const PUBLIC_PREFIXES = ["/login", "/book/", "/form/", "/schedule/", "/docs/", "/cotizar/", "/calendario/", "/proyecto/"];

export function isPublicRoute(pathname: string): boolean {
  // Isolated local sample data; this route never reads authenticated CRM data.
  if (pathname === "/design-preview") return true;
  // `/` sin sesión es la landing (sin chrome). Con sesión, AppShell la envuelve en el marco común (ver abajo).
  if (pathname === "/") return true;
  // Redirect legacy; la landing vive en `/`.
  if (pathname === "/demo") return true;
  if (pathname === "/login") return true;
  // Páginas legales del Social Hub: sin el chrome del panel.
  if (pathname === "/privacidad" || pathname === "/terminos" || pathname === "/eliminacion-de-datos") return true;
  if (pathname === "/mcp/approve" || pathname.startsWith("/mcp/approve/")) return true;
  return PUBLIC_PREFIXES.some((prefix) => prefix.endsWith("/") && pathname.startsWith(prefix));
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { data: session } = useSession();
  // Inicio con sesión usa el MISMO marco que el resto: al entrar o salir de Inicio el marco (sidebar incluida) no se
  // desmonta, así la pantalla no parpadea ni la sidebar pierde su estado (petición de la dueña, 2026-12-18).
  const dashboardHome = pathname === "/" && !!session?.user && !!session.currentOrganizationId;

  if (isPublicRoute(pathname) && !dashboardHome) {
    return <>{children}</>;
  }

  return (
    <CrmThemeProvider>
      <DashboardShell>{children}</DashboardShell>
    </CrmThemeProvider>
  );
}

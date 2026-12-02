"use client";

import { usePathname } from "next/navigation";
import DashboardShell from "@/src/components/DashboardShell";
import { CrmThemeProvider } from "@/src/context/CrmThemeContext";

const PUBLIC_PREFIXES = ["/login", "/book/", "/form/", "/schedule/", "/docs/", "/cotizar/", "/calendario/", "/proyecto/"];

export function isPublicRoute(pathname: string): boolean {
  // Isolated local sample data; this route never reads authenticated CRM data.
  if (pathname === "/design-preview") return true;
  // `/` trae su propio shell en el panel (HomeDashboardShell); la landing no usa chrome.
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

  if (isPublicRoute(pathname)) {
    return <>{children}</>;
  }

  return (
    <CrmThemeProvider>
      <DashboardShell>{children}</DashboardShell>
    </CrmThemeProvider>
  );
}

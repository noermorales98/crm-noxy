"use client";

import { useEffect } from "react";
import { useSession } from "next-auth/react";
import { usePathname, useRouter } from "next/navigation";
import {
  canManageTeam,
  firstAllowedPath,
  hasPermission,
  resolveRouteAccess,
  type ModulePermissions,
  type RoleName,
} from "@/src/lib/permissions";

export default function PermissionGate({ children }: { children: React.ReactNode }) {
  const { data: session, status } = useSession();
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  const role = session?.role as RoleName | undefined;
  const permissions = session?.permissions as ModulePermissions | undefined;
  const access = resolveRouteAccess(pathname);
  const allowed = !(
    (access.kind === "team" && !canManageTeam(role)) ||
    (access.kind === "module" && !hasPermission(role, permissions, access.module))
  );

  useEffect(() => {
    if (status === "loading" || allowed) return;
    router.replace(firstAllowedPath(role, permissions));
  }, [allowed, status, role, permissions, router]);

  if (status === "loading" || !allowed) return null;
  return <>{children}</>;
}

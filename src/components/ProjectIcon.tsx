import { HugeiconsIcon } from "@hugeicons/react";
import { AnalyticsUpIcon, DashboardSquare02Icon, FolderIcon, GitBranchIcon, Megaphone01Icon, ZapIcon } from "@hugeicons/core-free-icons";

/** Iconos que se guardan en un proyecto (`icon`), con el nombre que ve la persona. */
export const PROJECT_ICONS = [
  { id: "folder", label: "Carpeta", icon: FolderIcon },
  { id: "layout-dashboard", label: "Tablero", icon: DashboardSquare02Icon },
  { id: "zap", label: "Rayo", icon: ZapIcon },
  { id: "trending-up", label: "Crecimiento", icon: AnalyticsUpIcon },
  { id: "git-branch", label: "Proceso", icon: GitBranchIcon },
  { id: "megaphone", label: "Campaña", icon: Megaphone01Icon },
];

export default function ProjectIcon({ icon, size = 20 }: { icon: string | null; size?: number }) {
  return <HugeiconsIcon icon={PROJECT_ICONS.find((option) => option.id === icon)?.icon ?? FolderIcon} size={size} aria-hidden="true" />;
}

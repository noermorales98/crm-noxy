import { EmptyState } from "@/src/components/ui";
import { projectSection } from "@/src/lib/project-ui";

/** Sección del proyecto que quien mira no puede abrir. */
export default function ProjectNoAccess({ module }: { module: string }) {
  return (
    <div className={projectSection}>
      <section className="rounded-surface border border-line bg-surface-elevated">
        <EmptyState title={`No tienes acceso a ${module}`} body="Pídeselo a quien administra la marca." />
      </section>
    </div>
  );
}

"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import { Delete01Icon, PencilEdit01Icon, Share08Icon } from "@hugeicons/core-free-icons";
import { useDeleteProject } from "@/src/components/DeleteProjectButton";
import ProjectDialog from "@/src/components/ProjectDialog";
import ProjectIcon from "@/src/components/ProjectIcon";
import ProjectSharePanel from "@/src/components/ProjectSharePanel";
import { ActionMenu, Button, PageHeader } from "@/src/components/ui";
import type { ProjectAccess, ProjectInfo } from "@/src/lib/project-ui";

type ProjectWorkspaceHeaderProps = {
  project: ProjectInfo;
  counts: { tasks: number; docs: number; submissions: number };
  can: ProjectAccess;
};

// 44 px para el dedo sin separar la línea de contexto del título.
const CONTEXT_LINK = "-my-3 inline-flex min-h-11 items-center font-medium text-text-secondary-strong hover:text-text-primary hover:underline sm:my-0 sm:min-h-0";

export default function ProjectWorkspaceHeader({ project, counts, can }: ProjectWorkspaceHeaderProps) {
  const pathname = usePathname();
  const router = useRouter();
  const deleteProject = useDeleteProject();
  const [open, setOpen] = useState<"edit" | "share" | null>(null);
  const tabsRef = useRef<HTMLElement>(null);
  const base = `/projects/${project.id}`;

  const tabs = [
    { href: base, label: "Resumen", count: 0 },
    { href: `${base}/tareas`, label: "Tareas", count: counts.tasks },
    ...(can.kb ? [{ href: `${base}/docs`, label: "Docs", count: counts.docs }] : []),
    { href: `${base}/registros`, label: "Registrados", count: counts.submissions },
    ...(can.mail && project.mailAccount ? [{ href: `${base}/correo`, label: "Correo", count: 0 }] : []),
    { href: `${base}/actividad`, label: "Historial", count: 0 },
  ];

  // En el teléfono la fila se desliza: la pestaña abierta se acerca al centro.
  useEffect(() => {
    const row = tabsRef.current;
    const selected = row?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!row || !selected || row.scrollWidth <= row.clientWidth) return;
    row.scrollLeft = selected.offsetLeft - row.offsetLeft - (row.clientWidth - selected.offsetWidth) / 2;
  }, [pathname]);

  const { client, company, contact } = project;
  const forWhom = [
    client && { key: "client", name: client.name, href: `/pipeline/clientes/${client.id}` },
    // Un cliente suele llamarse como su empresa: no se repite.
    company && company.name !== client?.name && { key: "company", name: company.name, href: null },
    contact && { key: "contact", name: contact.name, href: `/contacts/${contact.id}` },
  ].filter((item) => !!item);

  async function remove() {
    if (await deleteProject(project.id, project.name)) router.push("/projects");
  }

  return (
    <div className="shrink-0 border-b border-line pt-4 sm:pt-5">
      {/* Mismo ancho y margen que `projectSection`: la cabecera y el contenido empiezan en la misma línea. */}
      <div className="mx-auto w-full max-w-5xl px-4 sm:px-6">
        <PageHeader
          fullSubtitleOnMobile
          title={project.name}
          leading={
            <span className="flex size-10 shrink-0 items-center justify-center rounded-control bg-nav-active text-[var(--nav-active-ink)] max-sm:hidden">
              <ProjectIcon icon={project.icon} />
            </span>
          }
          subtitle={
            forWhom.length > 0 ? (
              <span className="flex flex-wrap items-center gap-x-1.5">
                <span>Para</span>
                {forWhom.map((item, index) => (
                  <Fragment key={item.key}>
                    {index > 0 && <span aria-hidden="true">·</span>}
                    {item.href ? <Link href={item.href} className={CONTEXT_LINK}>{item.name}</Link> : <span>{item.name}</span>}
                  </Fragment>
                ))}
              </span>
            ) : undefined
          }
          actions={
            <>
              <Button variant="outline" onClick={() => setOpen("share")}>
                <HugeiconsIcon icon={Share08Icon} size={16} aria-hidden="true" />
                <span className="max-sm:sr-only">{project.isPublic ? "Compartido" : "Compartir"}</span>
              </Button>
              <ActionMenu
                portal
                label="Más acciones del proyecto"
                items={[
                  { key: "edit", label: "Editar proyecto", icon: PencilEdit01Icon, onSelect: () => setOpen("edit") },
                  { key: "delete", label: "Eliminar proyecto", icon: Delete01Icon, tone: "danger", onSelect: () => void remove() },
                ]}
              />
            </>
          }
        />

        <nav
          ref={tabsRef}
          aria-label="Secciones del proyecto"
          className="flex items-center gap-1 overflow-x-auto pb-3 [-ms-overflow-style:none] [scrollbar-width:none] max-sm:pr-8 max-sm:[mask-image:linear-gradient(to_right,#000_calc(100%-2rem),transparent)] [&::-webkit-scrollbar]:hidden"
        >
          {tabs.map((tab) => {
            const isActive = pathname === tab.href;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={isActive ? "page" : undefined}
                className={`flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus lg:min-h-10 ${
                  isActive
                    ? "border-line bg-nav-active font-semibold text-[var(--nav-active-ink)]"
                    : "border-transparent font-medium text-text-secondary-strong hover:bg-nav-hover hover:text-text-primary"
                }`}
              >
                {tab.label}
                {tab.count > 0 && <span className="text-xs font-semibold tabular-nums">{tab.count > 99 ? "99+" : tab.count}</span>}
              </Link>
            );
          })}
        </nav>
      </div>

      {open === "edit" && <ProjectDialog project={project} onClose={() => setOpen(null)} />}
      {open === "share" && <ProjectSharePanel projectId={project.id} onClose={() => setOpen(null)} />}
    </div>
  );
}

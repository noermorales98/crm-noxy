"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import PageIcon from "@/src/components/kb/PageIcon";
import ProjectDialog from "@/src/components/ProjectDialog";
import TaskDialog from "@/src/components/tasks/TaskDialog";
import TaskItem from "@/src/components/tasks/TaskItem";
import type { TaskRow } from "@/src/components/tasks/task-row";
import { useTaskList } from "@/src/components/tasks/useTaskList";
import { Block, Button, Chip, DataList, EmptyState, ErrorState, LocalDate, Skeleton, type ChipTone } from "@/src/components/ui";
import { useToast } from "@/src/context/ToastContext";
import { useNow } from "@/src/hooks/useNow";
import type { ProjectSubmission } from "@/src/lib/project-submission-types";
import { projectSection, type ProjectAccess, type ProjectActivityRow, type ProjectInfo } from "@/src/lib/project-ui";
import { groupTasksByDue } from "@/src/lib/task-list";

export type ProjectOverviewProps = {
  project: ProjectInfo;
  can: ProjectAccess;
  forms: { id: string; name: string; isActive: boolean }[];
  campaigns: { id: string; subject: string; status: string }[];
  docs: { id: string; title: string; emoji: string | null; isFolder: boolean }[];
  submissions: ProjectSubmission[];
  activity: Pick<ProjectActivityRow, "id" | "type" | "description" | "createdAt" | "createdBy">[];
};

/** Tareas a la vista en el resumen; el resto, en su pestaña. */
const NEXT_TASKS = 6;
/** Filas de cada grupo de materiales. */
const MATERIALS = 4;

const CAMPAIGN_STATUS: Record<string, { label: string; tone: ChipTone }> = {
  DRAFT: { label: "Borrador", tone: "neutral" },
  SENDING: { label: "Enviando", tone: "info" },
  COMPLETED: { label: "Enviada", tone: "done" },
};

const LINK = "inline-flex min-h-11 min-w-0 items-center gap-2 break-words font-medium text-text-primary hover:underline lg:min-h-8";
const ACTION = "inline-flex min-h-11 items-center text-sm font-semibold text-action-ink hover:underline lg:min-h-8";
const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Lo pendiente del proyecto, por urgencia: se completa y se edita sin salir del resumen. */
function NextTasks({ projectId }: { projectId: string }) {
  const router = useRouter();
  const now = useNow();
  const { addToast } = useToast();
  const { tasks, loading, loadError, retry, toggle, postpone, remove, upsert } = useTaskList({ projectId, onChange: () => router.refresh() });
  const [dialog, setDialog] = useState<{ task?: TaskRow } | null>(null);
  const pending = useMemo(() => groupTasksByDue(tasks.filter((task) => !task.isCompleted), now, zone()).flatMap((group) => group.items), [tasks, now]);
  const hidden = pending.length > NEXT_TASKS;

  function onSaved(saved: TaskRow) {
    const done = dialog?.task ? "Cambios guardados." : "Tarea creada.";
    upsert(saved);
    setDialog(null);
    addToast(saved.project?.id === projectId ? done : `${done} No es de este proyecto.`, "success");
  }

  return (
    <Block title="Qué sigue" action={{ label: "Nueva tarea", onClick: () => setDialog({}) }}>
      {loading ? (
        <Skeleton shape="rows" count={3} label="Cargando tareas" />
      ) : loadError && tasks.length === 0 ? (
        <ErrorState title={loadError} onRetry={retry} />
      ) : (
        <DataList
          label="Tareas pendientes"
          rows={pending.slice(0, NEXT_TASKS)}
          getKey={(task) => task.id}
          empty={
            <EmptyState
              title={tasks.length ? "Nada pendiente" : "Sin tareas todavía"}
              body={tasks.length ? "Todo lo de este proyecto está hecho." : "Apunta lo primero que haya que hacer para entregar este proyecto."}
              action={<Button onClick={() => setDialog({})}>Crear tarea</Button>}
            />
          }
          renderRow={(task) => <TaskItem compact hideProject task={task} now={now} onToggle={toggle} onEdit={(row) => setDialog({ task: row })} onPostpone={postpone} onRemove={remove} />}
        />
      )}
      {!loading && (hidden || tasks.length > pending.length) && (
        <div className="border-t border-line px-3.5 sm:px-5">
          <Link href={`/projects/${projectId}/tareas`} className={`${ACTION} lg:min-h-10`}>
            {hidden ? `Ver las ${pending.length} pendientes` : "Ver también las completadas"}
          </Link>
        </div>
      )}
      {dialog && <TaskDialog task={dialog.task ?? null} projectId={projectId} onClose={() => setDialog(null)} onSaved={onSaved} />}
    </Block>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-11 min-w-0 items-center gap-3 lg:min-h-8">
      <dt className="w-20 shrink-0 text-text-secondary">{label}</dt>
      <dd className="min-w-0 flex-1 break-words text-text-primary">{children}</dd>
    </div>
  );
}

function ProjectFacts({ project, can }: { project: ProjectInfo; can: ProjectAccess }) {
  const [editing, setEditing] = useState(false);
  const { client, company, contact, mailAccount, deal } = project;
  const linked = client || company || contact || mailAccount || deal;
  return (
    <Block title="Datos del proyecto" action={{ label: "Editar", context: "los datos del proyecto", onClick: () => setEditing(true) }}>
      {!project.description && !linked ? (
        <EmptyState title="Sin descripción ni vínculos" body="Di qué se entrega y para quién es: cliente, empresa o contacto." />
      ) : (
        <div className="flex flex-col gap-2 px-3.5 py-3 text-sm sm:px-5">
          {project.description && <p className="whitespace-pre-line break-words text-text-secondary-strong">{project.description}</p>}
          {linked && (
            <dl className="flex flex-col">
              {client && (
                <Fact label="Cliente">
                  <span className="flex flex-wrap items-center gap-x-3">
                    <Link href={`/pipeline/clientes/${client.id}`} className={LINK}>{client.name}</Link>
                    {can.vault && <Link href={`/boveda/${client.id}`} className={ACTION}>Ver bóveda</Link>}
                  </span>
                </Fact>
              )}
              {company && <Fact label="Empresa">{company.name}</Fact>}
              {contact && <Fact label="Contacto"><Link href={`/contacts/${contact.id}`} className={LINK}>{contact.name}</Link></Fact>}
              {mailAccount && <Fact label="Correo">{can.mail ? <Link href={`/projects/${project.id}/correo`} className={LINK}>{mailAccount.name}</Link> : mailAccount.name}</Fact>}
              {deal && <Fact label="Deal"><Link href={`/pipeline/${deal.id}`} className={LINK}>{deal.name}</Link></Fact>}
            </dl>
          )}
        </div>
      )}
      {editing && <ProjectDialog project={project} onClose={() => setEditing(false)} />}
    </Block>
  );
}

/** Un grupo de materiales: título, pocas filas y adónde ir por el resto. Vacío ocupa una línea. */
function MaterialGroup({ title, count, empty, more, children }: { title: string; count: number; empty: string; more: { href: string; label: string }; children: ReactNode }) {
  return (
    <div className="px-3.5 py-2 text-sm sm:px-5">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-semibold text-text-primary">
          {title}
          {count > 0 && <span className="ml-1.5 text-xs font-normal tabular-nums text-text-secondary">{count}</span>}
        </h3>
        <Link href={more.href} className={ACTION}>
          {more.label}
          <span className="sr-only"> · {title}</span>
        </Link>
      </div>
      {count === 0 ? <p className="pb-1 text-text-secondary">{empty}</p> : <ul>{children}</ul>}
    </div>
  );
}

export default function ProjectOverview({ project, can, forms, campaigns, docs, submissions, activity }: ProjectOverviewProps) {
  const base = `/projects/${project.id}`;
  return (
    <div className={`${projectSection} lg:grid lg:grid-cols-3 lg:items-start`}>
      <div className="flex min-w-0 flex-col gap-4 lg:col-span-2">
        <NextTasks projectId={project.id} />

        {forms.length > 0 && (
          <Block title="Registrados recientes" action={submissions.length > 0 ? { label: "Ver todos", context: "los registrados", href: `${base}/registros` } : undefined}>
            <DataList
              label="Registrados recientes"
              rows={submissions}
              getKey={(person) => person.id}
              empty={<EmptyState title="Sin registros todavía" body="Quien llene un formulario de este proyecto saldrá aquí." />}
              renderRow={(person) => {
                const name = `${person.firstName} ${person.lastName ?? ""}`.trim();
                return (
                  <>
                    <div className="min-w-0 flex-1 text-sm">
                      {person.href ? <Link href={person.href} className={LINK}>{name}</Link> : <span className="font-medium">{name}</span>}
                      {person.sourceForm && <span className="block truncate text-xs text-text-secondary">{person.sourceForm.name}</span>}
                    </div>
                    <span className="shrink-0 text-xs text-text-secondary"><LocalDate iso={person.createdAt} /></span>
                  </>
                );
              }}
            />
          </Block>
        )}

        <Block title="Historial reciente" action={{ label: "Ver todo", context: "el historial", href: `${base}/actividad` }}>
          <DataList
            label="Historial reciente"
            rows={activity}
            getKey={(row) => row.id}
            empty={<EmptyState title="Sin historial todavía" body="Aquí quedan tus notas y los cambios importantes del proyecto." />}
            renderRow={(row) => (
              <div className="min-w-0 flex-1 py-1 text-sm">
                <p className="line-clamp-2 break-words text-text-primary">{row.description}</p>
                <p className="mt-0.5 text-xs text-text-secondary">
                  <LocalDate iso={row.createdAt} />
                  {row.createdBy?.name && ` · ${row.createdBy.name}`}
                </p>
              </div>
            )}
          />
        </Block>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <ProjectFacts project={project} can={can} />

        <Block title="Materiales">
          <div className="divide-y divide-line">
            {can.kb && (
              <MaterialGroup title="Docs" count={docs.length} empty="Guiones, propuestas y carpetas del proyecto." more={{ href: `${base}/docs`, label: docs.length ? "Ver todos" : "Vincular" }}>
                {docs.slice(0, MATERIALS).map((doc) => (
                  <li key={doc.id}>
                    <Link href={`/kb/${doc.id}`} className={`${LINK} max-w-full`}>
                      <PageIcon emoji={doc.emoji} isFolder={doc.isFolder} size={16} />
                      <span className="truncate">{doc.title}</span>
                    </Link>
                  </li>
                ))}
              </MaterialGroup>
            )}
            <MaterialGroup title="Formularios" count={forms.length} empty="El proyecto se elige al editar un formulario." more={{ href: "/forms", label: "Ir a Formularios" }}>
              {forms.slice(0, MATERIALS).map((form) => (
                <li key={form.id} className="flex min-w-0 items-center justify-between gap-2">
                  <Link href={`/forms/${form.id}`} className={LINK}><span className="truncate">{form.name}</span></Link>
                  {!form.isActive && <Chip>Inactivo</Chip>}
                </li>
              ))}
            </MaterialGroup>
            {can.mail && (
              <MaterialGroup title="Campañas" count={campaigns.length} empty="El proyecto se elige en cada campaña." more={{ href: "/campaigns", label: "Ir a Campañas" }}>
                {campaigns.slice(0, MATERIALS).map((campaign) => {
                  const status = CAMPAIGN_STATUS[campaign.status];
                  return (
                    <li key={campaign.id} className="flex min-h-9 min-w-0 items-center justify-between gap-2">
                      <span className="truncate text-text-primary">{campaign.subject || "Sin asunto"}</span>
                      {status && <Chip tone={status.tone}>{status.label}</Chip>}
                    </li>
                  );
                })}
              </MaterialGroup>
            )}
          </div>
        </Block>
      </div>
    </div>
  );
}

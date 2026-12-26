"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon, Calendar03Icon, Copy01Icon, Delete01Icon, LinkSquare01Icon, PauseIcon, PencilEdit01Icon, PlayIcon } from "@hugeicons/core-free-icons";
import { ActionMenu, Button, Chip, DataList, EmptyState, Enter, ErrorState, PageHeader, Skeleton, buttonClass } from "@/src/components/ui";
import { ShortLabel } from "@/src/components/ui/ShortLabel";
import { AppointmentTypeDialog } from "@/src/components/scheduling/AppointmentTypeDialog";
import type { AppointmentTypeRow, MailCompany, Schedule } from "@/src/components/scheduling/types";
import { useToast } from "@/src/context/ToastContext";
import { useConfirm } from "@/src/context/ConfirmContext";
import { useHeader } from "@/src/context/HeaderContext";
import { plural, vaultRequest } from "@/src/lib/vault-ui";

type Editing = { type: AppointmentTypeRow | null; duplicate?: boolean };

export default function AppointmentTypesPage() {
  const { addToast } = useToast();
  const { confirm } = useConfirm();
  const { setConfig, resetState, sortField, sortOrder } = useHeader();
  const [types, setTypes] = useState<AppointmentTypeRow[] | null>(null);
  const [schedules, setSchedules] = useState<Schedule[] | null>(null);
  const [companies, setCompanies] = useState<MailCompany[]>([]);
  /** Qué no cargó: los tipos impiden ver la lista; los horarios, crear y editar. */
  const [failed, setFailed] = useState<{ types: boolean; schedules: boolean }>({ types: false, schedules: false });
  const [editing, setEditing] = useState<Editing | null>(null);

  const load = useCallback(async () => {
    setFailed({ types: false, schedules: false });
    const [typeRes, scheduleRes, companyRes] = await Promise.all([
      vaultRequest<AppointmentTypeRow[]>("cargar los tipos de cita", "/api/appointment-types"),
      vaultRequest<Schedule[]>("cargar los horarios", "/api/availability"),
      vaultRequest<MailCompany[] | { companies?: MailCompany[] }>("cargar las empresas", "/api/companies"),
    ]);
    if (typeRes.ok) setTypes(typeRes.data);
    if (scheduleRes.ok) setSchedules(scheduleRes.data);
    if (companyRes.ok) setCompanies(Array.isArray(companyRes.data) ? companyRes.data : (companyRes.data.companies ?? []));
    setFailed({ types: !typeRes.ok, schedules: !scheduleRes.ok });
  }, []);

  useEffect(() => {
    resetState();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- primera carga
    void load();
  }, [resetState, load]);

  useEffect(() => {
    setConfig({
      title: "Tipos de cita",
      titleBadge: types?.length,
      sortOptions: [
        { label: "Nombre", value: "name" },
        { label: "Duración", value: "duration" },
        { label: "Citas", value: "appointments" },
      ],
      pageHeader: true,
    });
    return () => setConfig({});
  }, [setConfig, types?.length]);

  const shown = useMemo(() => {
    const value = (type: AppointmentTypeRow) => (sortField === "duration" ? type.duration : type._count?.appointments ?? 0);
    const rows = [...(types ?? [])];
    if (sortField) rows.sort((a, b) => (sortField === "name" ? a.name.localeCompare(b.name, "es") : value(a) - value(b)) * (sortOrder === "asc" ? 1 : -1));
    return rows;
  }, [types, sortField, sortOrder]);

  const copyLink = async (slug: string) => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/schedule/${slug}`);
      addToast("Enlace copiado", "success");
    } catch {
      addToast(`No se pudo copiar. El enlace es /schedule/${slug}`, "error");
    }
  };

  const setActive = async (type: AppointmentTypeRow, isActive: boolean) => {
    const paint = (value: boolean) => setTypes((prev) => prev?.map((item) => (item.id === type.id ? { ...item, isActive: value } : item)) ?? prev);
    paint(isActive);
    const result = await vaultRequest(isActive ? "activar el tipo" : "pausar el tipo", `/api/appointment-types/${type.id}`, "PUT", { isActive });
    if (result.ok) addToast(isActive ? `«${type.name}» vuelve a recibir reservas` : `«${type.name}» está en pausa: su enlace no abre`, "success");
    else {
      paint(!isActive);
      addToast(result.error, "error");
    }
  };

  const remove = async (type: AppointmentTypeRow) => {
    const appointments = type._count?.appointments ?? 0;
    if (appointments > 0) {
      // Borrarlo se llevaría sus citas: se ofrece lo que de verdad se busca, dejar de recibir reservas.
      if (!type.isActive) return addToast(`No se puede eliminar: tiene ${plural(appointments, "cita", "citas")}. Ya está en pausa.`, "info");
      const pause = await confirm({
        title: `«${type.name}» tiene ${plural(appointments, "cita", "citas")}`,
        description: "Si lo eliminaras, sus citas se borrarían con él. En pausa deja de recibir reservas y conserva el historial.",
        confirmText: "Poner en pausa",
        variant: "warning",
      });
      if (pause) await setActive(type, false);
      return;
    }
    const forms = type._count?.forms ?? 0;
    const ok = await confirm({
      title: `¿Eliminar «${type.name}»?`,
      description: `Su enlace dejará de abrir.${forms > 0 ? ` ${plural(forms, "formulario dejará", "formularios dejarán")} de ofrecer esta cita.` : ""}`,
      confirmText: "Eliminar",
      variant: "danger",
    });
    if (!ok) return;
    const result = await vaultRequest("eliminar el tipo de cita", `/api/appointment-types/${type.id}`, "DELETE");
    addToast(result.ok ? `«${type.name}» eliminado` : result.error, result.ok ? "success" : "error");
    void load();
  };

  const ready = Boolean(schedules);
  const open = (next: Editing) => (ready ? setEditing(next) : addToast("Los horarios aún no cargan. Espera un momento.", "info"));

  const renderType = (type: AppointmentTypeRow) => {
    const appointments = type._count?.appointments ?? 0;
    const facts = [`${type.duration} min`, type.schedule?.name, appointments > 0 ? plural(appointments, "cita", "citas") : null, (type._count?.forms ?? 0) > 0 ? "En formulario" : null].filter(Boolean);
    return (
      <>
        <button
          type="button"
          onClick={() => open({ type })}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-control text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action-ink"
        >
          {/* Color del tipo de cita: dato que guarda el usuario. */}
          <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: type.color }} aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <span className="truncate text-sm font-semibold text-text-primary">{type.name}</span>
              {!type.isActive && <Chip tone="warn">En pausa</Chip>}
            </span>
            <span className="block truncate text-xs text-text-secondary">{facts.join(" · ")}</span>
          </span>
        </button>
        {type.isActive && (
          <Button type="button" variant="outline" size="sm" onClick={() => copyLink(type.slug)} aria-label={`Copiar enlace de ${type.name}`} className="max-sm:px-3">
            <HugeiconsIcon icon={Copy01Icon} size={16} aria-hidden="true" />
            <span className="max-sm:hidden">Copiar enlace</span>
          </Button>
        )}
        <ActionMenu
          label={`Acciones de ${type.name}`}
          portal
          items={[
            { key: "edit", label: "Editar", icon: PencilEdit01Icon, onSelect: () => open({ type }) },
            ...(type.isActive ? [{ key: "view", label: "Ver su página", icon: LinkSquare01Icon, onSelect: () => void window.open(`/schedule/${type.slug}`, "_blank", "noopener") }] : []),
            { key: "duplicate", label: "Duplicar", icon: Add01Icon, onSelect: () => open({ type, duplicate: true }) },
            type.isActive
              ? { key: "pause", label: "Poner en pausa", icon: PauseIcon, onSelect: () => void setActive(type, false) }
              : { key: "resume", label: "Activar", icon: PlayIcon, onSelect: () => void setActive(type, true) },
            { key: "delete", label: "Eliminar", icon: Delete01Icon, tone: "danger", onSelect: () => void remove(type) },
          ]}
        />
      </>
    );
  };

  const noSchedule = schedules?.length === 0;
  return (
    <main className="crm-mobile-bottom-clearance min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-4 py-5 sm:px-6 sm:py-6">
      <Enter index={0}>
        <PageHeader
          title="Tipos de cita"
          subtitle="Cada tipo tiene su enlace para que te reserven."
          actions={
            <>
              <Link href="/availability" className={buttonClass({ variant: "outline", className: "max-sm:px-3" })}>
                <HugeiconsIcon icon={Calendar03Icon} size={16} aria-hidden="true" />
                <span className="max-sm:sr-only">Disponibilidad</span>
              </Link>
              {!noSchedule && (
                <Button type="button" onClick={() => open({ type: null })} disabled={!ready}>
                  <HugeiconsIcon icon={Add01Icon} size={16} aria-hidden="true" />
                  <ShortLabel verb="Nuevo" noun="tipo" />
                </Button>
              )}
            </>
          }
        />
      </Enter>

      {failed.schedules && !failed.types && !schedules && (
        <p role="alert" className="mb-3 flex flex-wrap items-center gap-x-3 rounded-surface bg-warning-soft px-4 py-2 text-sm text-warning">
          No cargaron los horarios. Sin ellos no puedes crear ni editar tipos.
          <Button type="button" variant="link" size="xs" onClick={load}>Reintentar</Button>
        </p>
      )}

      <Enter index={1}>
        <section className="overflow-hidden rounded-surface border border-line bg-surface-elevated">
          {types ? (
            <DataList
              label="Tipos de cita"
              rows={shown}
              getKey={(type) => type.id}
              renderRow={renderType}
              empty={
                noSchedule ? (
                  <EmptyState title="Primero, tu horario" body="Di qué días y horas atiendes. Después podrás crear el tipo de cita." action={<Link href="/availability" className={buttonClass()}>Crear horario</Link>} />
                ) : (
                  <EmptyState title="Sin tipos de cita" body="Crea uno y comparte su enlace para que te reserven." action={<Button type="button" onClick={() => open({ type: null })} disabled={!ready}>Crear tipo de cita</Button>} />
                )
              }
            />
          ) : failed.types ? (
            <ErrorState title="No se pudieron cargar los tipos de cita" onRetry={load} />
          ) : (
            <Skeleton shape="rows" count={4} label="Cargando tipos de cita" />
          )}
        </section>
      </Enter>

      {editing && schedules && (
        <AppointmentTypeDialog
          type={editing.type}
          duplicate={editing.duplicate}
          schedules={schedules}
          companies={companies}
          onClose={() => setEditing(null)}
          onSaved={({ slug, created }) => {
            setEditing(null);
            if (created) addToast("Tipo de cita creado", "success", { label: "Copiar enlace", onClick: () => void copyLink(slug) });
            else addToast("Cambios guardados", "success");
            void load();
          }}
        />
      )}
    </main>
  );
}

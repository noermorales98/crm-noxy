"use client";

import { useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { HugeiconsIcon } from "@hugeicons/react";
import { CheckmarkCircle01Icon, PencilEdit01Icon, Add01Icon } from "@hugeicons/core-free-icons";
import { useHeader } from "@/src/context/HeaderContext";
import { userAvatarSrc } from "@/src/lib/user-sexo";
import { greetingFor } from "@/src/lib/dashboard-greeting";
import { Button, Enter, PageHeader } from "@/src/components/ui";
import { DashboardGrid } from "@/src/components/dashboard/DashboardGrid";
import { TodayStrip } from "@/src/components/dashboard/TodayStrip";
import { WidgetPicker } from "@/src/components/dashboard/WidgetPicker";
import { DashboardTabsTable } from "@/src/components/DashboardWidgets";
import type { DashboardData } from "@/src/lib/dashboardData";
import type { TodayModel } from "@/src/lib/today";

interface DashboardCustomizerProps {
  initialWidgets: string[];
  initialTabs: string[];
  data: DashboardData;
  today: TodayModel | null;
}

type SaveStatus = "idle" | "saving" | "saved" | "error";

export function DashboardCustomizer({ initialWidgets, initialTabs, data: initialData, today }: DashboardCustomizerProps) {
  // Al agregar un widget nuevo se piden sus datos; aquí se guardan para que salga con información sin recargar.
  const [data, setData] = useState(initialData);
  useEffect(() => setData(initialData), [initialData]);
  const [widgets, setWidgets] = useState(initialWidgets);
  const [tabs, setTabs] = useState(initialTabs);
  const [editMode, setEditMode] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");

  const { data: session } = useSession();
  const { setConfig, resetState } = useHeader();
  const name = session?.user?.name ?? "";
  const sexo = session?.user?.sexo ?? null;
  // El saludo depende de la hora de la persona: se calcula tras montar para no desajustar la hidratación.
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
  }, []);
  const greeting = now
    ? greetingFor({
        now,
        name,
        sexo,
        // El titular no depende del estado del trabajo: «Hoy» lo cuenta; aquí solo se usa el saludo y la fecha.
        overdueTasks: 0,
        pendingToday: 0,
        totalPending: 0,
        nextAppointment: null,
      })
    : null;

  // La barra superior solo muestra el nombre en móvil: el h1 lo pone el PageHeader.
  useEffect(() => {
    resetState();
    setConfig({ pageHeader: true, title: "Inicio" });
    return () => setConfig({});
  }, [resetState, setConfig]);
  // Se guarda solo desde las acciones de la persona (añadir, quitar, reordenar), nunca al montar:
  // así abrir Inicio no reescribe la preferencia. Las refs llevan el último valor entre clics seguidos.
  const saveTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const widgetsRef = useRef(initialWidgets);
  const tabsRef = useRef(initialTabs);
  useEffect(() => () => {
    if (saveTimeout.current) clearTimeout(saveTimeout.current);
  }, []);

  function commit(nextWidgets: string[], nextTabs: string[]) {
    widgetsRef.current = nextWidgets;
    tabsRef.current = nextTabs;
    setWidgets(nextWidgets);
    setTabs(nextTabs);
    setSaveStatus("saving");
    if (saveTimeout.current) clearTimeout(saveTimeout.current);
    saveTimeout.current = setTimeout(async () => {
      try {
        const res = await fetch("/api/dashboard-preferences", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ widgets: widgetsRef.current, tabs: tabsRef.current }),
        });
        if (!res.ok) throw new Error("save failed");
        setSaveStatus("saved");
        setTimeout(() => setSaveStatus((s) => (s === "saved" ? "idle" : s)), 2000);
      } catch {
        setSaveStatus("error");
      }
    }, 500);
  }

  function handleMergeData(partial: DashboardData) {
    setData((prev) => ({ ...prev, ...partial }));
  }
  function handleAddWidget(id: string) {
    commit([...widgetsRef.current, id], tabsRef.current);
  }
  function handleRemoveWidget(id: string) {
    commit(widgetsRef.current.filter((w) => w !== id), tabsRef.current);
  }
  function handleReorderWidgets(next: string[]) {
    commit(next, tabsRef.current);
  }
  function handleAddTab(id: string) {
    commit(widgetsRef.current, [...tabsRef.current, id]);
  }
  function handleRemoveTab(id: string) {
    commit(widgetsRef.current, tabsRef.current.filter((t) => t !== id));
  }
  function handleReorderTabs(next: string[]) {
    commit(widgetsRef.current, next);
  }

  function handleToggleEditMode() {
    const next = !editMode;
    setEditMode(next);
    setPickerOpen(next);
  }

  return (
    <div className="flex flex-col gap-3 lg:gap-5">
      <Enter index={0}>
        <PageHeader
          fullSubtitleOnMobile
          title={greeting?.headline ?? "Inicio"}
          denseOnMobile
          leading={
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={userAvatarSrc(sexo)}
              alt=""
              width={56}
              height={56}
              className="size-12 shrink-0 rounded-full border border-line bg-surface-elevated object-cover sm:size-14"
            />
          }
          subtitle={
            <span className="block min-h-[1.25em]">
              <span className="block text-xs font-medium text-text-secondary">{greeting?.kicker ?? ""}</span>
            </span>
          }
          actions={
            <button
              type="button"
              onClick={handleToggleEditMode}
              aria-pressed={editMode}
              className="crm-press inline-flex min-h-11 items-center justify-center gap-2 rounded-control border border-line bg-surface-elevated px-4 text-sm font-semibold text-text-primary hover:bg-surface-sidebar lg:min-h-10"
            >
              <HugeiconsIcon icon={editMode ? CheckmarkCircle01Icon : PencilEdit01Icon} size={16} />
              {editMode ? "Listo" : "Personalizar"}
            </button>
          }
        />
      </Enter>
      {/* Fila de edición: el botón de agregar vive en el flujo (no fijo), así ni la burbuja del asistente ni la barra inferior lo tapan.
          Sigue montado con el panel abierto (queda debajo): es el control al que vuelve el foco al cerrarlo. */}
      {editMode && (
        <div className="-mt-1 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <Button type="button" onClick={() => setPickerOpen(true)}>
            <HugeiconsIcon icon={Add01Icon} size={16} />
            Agregar widgets o pestañas
          </Button>
          <p role="status" aria-live="polite" className="text-xs text-text-secondary">
            {saveStatus === "saving" && "Guardando…"}
            {saveStatus === "saved" && "Guardado"}
            {saveStatus === "error" && "Error al guardar, intenta de nuevo"}
          </p>
        </div>
      )}
      <Enter index={1}>
        <TodayStrip model={today} />
      </Enter>
      <Enter index={2}>
        <DashboardGrid
          widgetIds={widgets}
          data={data}
          editMode={editMode}
          onReorder={handleReorderWidgets}
          onRemove={handleRemoveWidget}
        />
      </Enter>
      <Enter index={3}>
        <DashboardTabsTable tabIds={tabs} data={data} editMode={editMode} onReorder={handleReorderTabs} onRemove={handleRemoveTab} />
      </Enter>
      {editMode && pickerOpen && (
        <WidgetPicker
          activeWidgetIds={widgets}
          activeTabIds={tabs}
          data={data}
          onData={handleMergeData}
          onAddWidget={handleAddWidget}
          onAddTab={handleAddTab}
          onClose={() => setPickerOpen(false)}
        />
      )}
    </div>
  );
}

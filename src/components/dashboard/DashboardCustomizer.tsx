"use client";

import { useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { HugeiconsIcon } from "@hugeicons/react";
import { CheckmarkCircle01Icon, PencilEdit01Icon, Add01Icon } from "@hugeicons/core-free-icons";
import { useHeader } from "@/src/context/HeaderContext";
import { userAvatarSrc } from "@/src/lib/user-sexo";
import { userAvatarById } from "@/src/lib/user-avatar";
import { UserAvatar } from "@/src/components/ui/UserAvatar";
import { greetingFor } from "@/src/lib/dashboard-greeting";
import { restoreAt } from "@/src/lib/dashboard-layout";
import { WIDGET_MAP } from "@/src/lib/dashboardWidgets";
import { TAB_MAP } from "@/src/lib/dashboardTabs";
import { Button, cn, Enter, PageHeader } from "@/src/components/ui";
import { DashboardGrid } from "@/src/components/dashboard/DashboardGrid";
import { TodayStrip } from "@/src/components/dashboard/TodayStrip";
import { WidgetPicker } from "@/src/components/dashboard/WidgetPicker";
import { DashboardTabsTable } from "@/src/components/DashboardWidgets";
import type { DashboardData } from "@/src/lib/dashboardData";
import type { TodayModel } from "@/src/lib/today";
import type { DashboardViewDTO } from "@/src/lib/dashboard-views";

interface DashboardCustomizerProps {
  initialWidgets: string[];
  initialTabs: string[];
  data: DashboardData;
  today: TodayModel | null;
  /** Zona horaria de la organización (IANA) para el saludo; sin ella, America/Cancun. */
  timeZone?: string;
  /** Vistas de Inicio; `null` = lectura caída (selector oculto). Aún no se usa: lo conecta otra tarea. */
  views?: DashboardViewDTO[] | null;
  /** Id de la vista abierta. */
  activeViewId?: string;
}

type SaveStatus = "idle" | "saving" | "saved" | "error";
/** Lo último que se quitó, para ofrecer «Deshacer» y reponerlo en su puesto. */
type Removed = { kind: "widget" | "tab"; id: string; index: number; label: string };
const UNDO_MS = 8_000;

/** Baja en reposo los módulos de edición (y su librería de arrastre): salen del camino crítico y «Personalizar» no espera la red. */
function preloadEditModules() {
  void import("@/src/components/dashboard/DashboardGridEdit").catch(() => {});
  void import("@/src/components/dashboard/DashboardTabsEdit").catch(() => {});
}

export function DashboardCustomizer({ initialWidgets, initialTabs, data: initialData, today, timeZone }: DashboardCustomizerProps) {
  // Al agregar un widget nuevo se piden sus datos; aquí se guardan para que salga con información sin recargar.
  const [data, setData] = useState(initialData);
  // Si el servidor manda datos nuevos (router.refresh), se toman durante el render: sin un segundo pintado con el dato viejo.
  const [prevInitialData, setPrevInitialData] = useState(initialData);
  if (prevInitialData !== initialData) {
    setPrevInitialData(initialData);
    setData(initialData);
  }
  const [widgets, setWidgets] = useState(initialWidgets);
  const [tabs, setTabs] = useState(initialTabs);
  const [editMode, setEditMode] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  useEffect(() => {
    const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 1500));
    idle(preloadEditModules);
  }, []);

  const { data: session } = useSession();
  const { setConfig, resetState } = useHeader();
  const name = session?.user?.name ?? "";
  const sexo = session?.user?.sexo ?? null;
  const avatar = session?.user?.avatar ?? null;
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
        timeZone,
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
  // Hay un guardado esperando (los 500 ms de antes de enviar).
  const pendingSave = useRef(false);
  const [removed, setRemoved] = useState<Removed | null>(null);
  const removedTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Cada envío lleva un número: la respuesta de uno viejo no pisa el estado de uno más nuevo.
  const saveSeq = useRef(0);
  async function save(keepalive = false) {
    pendingSave.current = false;
    const seq = ++saveSeq.current;
    setSaveStatus("saving");
    try {
      const res = await fetch("/api/dashboard-preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ widgets: widgetsRef.current, tabs: tabsRef.current }),
        keepalive,
      });
      if (!res.ok) throw new Error("save failed");
      if (seq !== saveSeq.current) return;
      setSaveStatus("saved");
      setTimeout(() => setSaveStatus((s) => (s === "saved" ? "idle" : s)), 2000);
    } catch {
      if (seq === saveSeq.current) setSaveStatus("error");
    }
  }
  const saveRef = useRef(save);
  saveRef.current = save;

  // Al salir de Inicio con un guardado pendiente se envía ya (keepalive), en vez de descartarlo.
  useEffect(
    () => () => {
      if (saveTimeout.current) clearTimeout(saveTimeout.current);
      if (removedTimeout.current) clearTimeout(removedTimeout.current);
      if (pendingSave.current) void saveRef.current(true);
    },
    [],
  );

  function commit(nextWidgets: string[], nextTabs: string[]) {
    widgetsRef.current = nextWidgets;
    tabsRef.current = nextTabs;
    setWidgets(nextWidgets);
    setTabs(nextTabs);
    setSaveStatus("saving");
    pendingSave.current = true;
    if (saveTimeout.current) clearTimeout(saveTimeout.current);
    saveTimeout.current = setTimeout(() => void save(), 500);
  }

  function handleMergeData(partial: DashboardData) {
    setData((prev) => ({ ...prev, ...partial }));
  }
  function handleAddWidget(id: string) {
    commit([...widgetsRef.current, id], tabsRef.current);
  }
  function offerUndo(next: Removed) {
    setRemoved(next);
    if (removedTimeout.current) clearTimeout(removedTimeout.current);
    removedTimeout.current = setTimeout(() => setRemoved(null), UNDO_MS);
  }
  function handleRemoveWidget(id: string) {
    const index = widgetsRef.current.indexOf(id);
    if (index < 0) return;
    offerUndo({ kind: "widget", id, index, label: WIDGET_MAP[id]?.label ?? "Widget" });
    commit(widgetsRef.current.filter((w) => w !== id), tabsRef.current);
  }
  function handleReorderWidgets(next: string[]) {
    commit(next, tabsRef.current);
  }
  function handleAddTab(id: string) {
    commit(widgetsRef.current, [...tabsRef.current, id]);
  }
  function handleRemoveTab(id: string) {
    const index = tabsRef.current.indexOf(id);
    if (index < 0) return;
    offerUndo({ kind: "tab", id, index, label: TAB_MAP[id]?.label ?? "Pestaña" });
    commit(widgetsRef.current, tabsRef.current.filter((t) => t !== id));
  }
  function undoRemove() {
    if (!removed) return;
    if (removed.kind === "widget") commit(restoreAt(widgetsRef.current, removed.id, removed.index), tabsRef.current);
    else commit(widgetsRef.current, restoreAt(tabsRef.current, removed.id, removed.index));
    if (removedTimeout.current) clearTimeout(removedTimeout.current);
    setRemoved(null);
    keepFocus();
  }
  // El botón pulsado (Deshacer, Reintentar) desaparece: el foco pasa a la zona de estado para no caer al cuerpo de la página.
  const statusRef = useRef<HTMLDivElement>(null);
  function keepFocus() {
    requestAnimationFrame(() => statusRef.current?.focus());
  }
  function handleReorderTabs(next: string[]) {
    commit(widgetsRef.current, next);
  }

  function handleToggleEditMode() {
    const next = !editMode;
    if (!next) {
      // Al salir de edición el aviso de Deshacer ya no tiene contexto.
      if (removedTimeout.current) clearTimeout(removedTimeout.current);
      setRemoved(null);
    }
    setEditMode(next);
    setPickerOpen(next);
  }

  return (
    <div className="flex flex-col gap-3 pb-24 lg:gap-5">
      <Enter index={0}>
        <PageHeader
          fullSubtitleOnMobile
          title={greeting?.headline ?? "Inicio"}
          denseOnMobile
          leading={
            avatar && userAvatarById(avatar) ? (
              <UserAvatar id={avatar} className="size-12 border border-line sm:size-14" />
            ) : (
              // Sin avatar elegido (o con un id que ya no existe): la figura por sexo de siempre.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={userAvatarSrc(sexo)}
                alt=""
                width={56}
                height={56}
                className="size-12 shrink-0 rounded-full border border-line bg-surface-elevated object-cover sm:size-14"
              />
            )
          }
          subtitle={
            <span className="block min-h-[1.25em]">
              <span className="block text-xs font-medium text-text-secondary">{greeting?.kicker ?? ""}</span>
            </span>
          }
          actions={
            // En móvil «Personalizar» es un botón de icono (44 px) para no quitarle ancho al saludo; el texto queda para lectores.
            // «Listo» conserva su texto: es la salida del modo edición y un icono suelto sería ambiguo.
            <Button variant="secondary" className={cn(!editMode && "max-sm:w-11 max-sm:px-0")} onClick={handleToggleEditMode} aria-pressed={editMode}>
              <HugeiconsIcon icon={editMode ? CheckmarkCircle01Icon : PencilEdit01Icon} size={16} />
              <span className={cn(!editMode && "max-sm:sr-only")}>{editMode ? "Listo" : "Personalizar"}</span>
            </Button>
          }
        />
      </Enter>
      {/* Fila de edición: el botón de agregar vive en el flujo (no fijo), así ni la burbuja del asistente ni la barra inferior lo tapan.
          Sigue montado con el panel abierto (queda debajo): es el control al que vuelve el foco al cerrarlo. */}
      {/* Región viva siempre montada: una región insertada ya con texto no se anuncia. Error y «Quitaste» tienen prioridad. */}
      <p role="status" aria-live="polite" className="sr-only">
        {saveStatus === "error" ? "No se guardó tu cambio" : removed ? `Quitaste ${removed.label}` : saveStatus === "saved" ? "Guardado" : ""}
      </p>
      {(editMode || saveStatus === "error") && (
        <div className="-mt-1 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          {editMode ? (
            <Button type="button" onClick={() => setPickerOpen(true)}>
              <HugeiconsIcon icon={Add01Icon} size={16} />
              Agregar widgets o pestañas
            </Button>
          ) : (
            <span />
          )}
          <div ref={statusRef} tabIndex={-1} className="flex flex-wrap items-center gap-2 text-sm outline-none">
            {removed && (
              <>
                <span className="text-text-secondary">Quitaste «{removed.label}»</span>
                <Button type="button" variant="secondary" size="sm" onClick={undoRemove}>
                  Deshacer
                </Button>
              </>
            )}
            {saveStatus === "saving" && <span className="text-xs text-text-secondary">Guardando…</span>}
            {saveStatus === "saved" && <span className="text-xs text-text-secondary">Guardado</span>}
            {saveStatus === "error" && (
              <>
                <span className="font-semibold text-danger">No se guardó tu cambio</span>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    void save();
                    keepFocus();
                  }}
                >
                  Reintentar
                </Button>
              </>
            )}
          </div>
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

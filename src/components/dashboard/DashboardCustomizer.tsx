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
import { companionWidget, restoreAt } from "@/src/lib/dashboard-layout";
import { WIDGET_MAP } from "@/src/lib/dashboardWidgets";
import { TAB_MAP } from "@/src/lib/dashboardTabs";
import { Button, cn, Enter, PageHeader } from "@/src/components/ui";
import { DashboardGrid, DashboardWidget } from "@/src/components/dashboard/DashboardGrid";
import { TodayStrip } from "@/src/components/dashboard/TodayStrip";
import { WidgetPicker } from "@/src/components/dashboard/WidgetPicker";
import { DashboardViewSwitcher } from "@/src/components/dashboard/DashboardViewSwitcher";
import { ViewActionsMenu } from "@/src/components/dashboard/ViewActionsMenu";
import { DashboardTabsTable } from "@/src/components/DashboardWidgets";
import type { DashboardData } from "@/src/lib/dashboardData";
import type { TodayModel } from "@/src/lib/today";
import { pickActiveView, type DashboardViewDTO, type StartFrom } from "@/src/lib/dashboard-views";
import {
  applyViewResult,
  createViewsClient,
  loadDataKeys,
  missingDataKeys,
  type ViewOutcome,
  type ViewsState,
} from "@/src/lib/dashboard-views-client";
import {
  failureNotice,
  rememberView,
  resolveViewId,
  shouldApply,
  shouldRecordFailure,
  stateAfterCreate,
  stateAfterDelete,
  withLocalLayout,
  type FailedSave,
  type Layout,
} from "@/src/lib/dashboard-views-state";

interface DashboardCustomizerProps {
  initialWidgets: string[];
  initialTabs: string[];
  data: DashboardData;
  today: TodayModel | null;
  /** Zona horaria de la organización (IANA) para el saludo; sin ella, America/Cancun. */
  timeZone?: string;
  /** Vistas de Inicio; `null` = lectura caída (selector oculto y el guardado va al diseño antiguo). */
  views?: DashboardViewDTO[] | null;
  /** Id de la vista abierta. */
  activeViewId?: string;
}

type SaveStatus = "idle" | "saving" | "saved" | "error";
/** Lo último que se quitó, para ofrecer «Deshacer» y reponerlo en su puesto. */
type Removed = { kind: "widget" | "tab"; id: string; index: number; label: string };
const UNDO_MS = 8_000;
const REMEMBER_MS = 500;

const viewsClient = createViewsClient((input, init) => fetch(input, init));

/** Baja en reposo los módulos de edición (y su librería de arrastre): salen del camino crítico y «Personalizar» no espera la red. */
function preloadEditModules() {
  void import("@/src/components/dashboard/DashboardGridEdit").catch(() => {});
  void import("@/src/components/dashboard/DashboardTabsEdit").catch(() => {});
}

export function DashboardCustomizer({
  initialWidgets,
  initialTabs,
  data: initialData,
  today,
  timeZone,
  views: initialViews = null,
  activeViewId,
}: DashboardCustomizerProps) {
  // Al agregar un widget nuevo se piden sus datos; aquí se guardan para que salga con información sin recargar.
  const [data, setData] = useState(initialData);
  // Si el servidor manda datos nuevos (router.refresh), se toman durante el render: sin un segundo pintado con el dato viejo.
  const [prevInitialData, setPrevInitialData] = useState(initialData);
  if (prevInitialData !== initialData) {
    setPrevInitialData(initialData);
    setData(initialData);
  }
  const dataRef = useRef(data);
  useEffect(() => {
    dataRef.current = data;
  }, [data]);
  // Con vistas: lista y vista abierta; sin ellas (lectura caída) todo sigue por el guardado antiguo.
  const [viewsState, setViewsState] = useState<ViewsState | null>(() =>
    initialViews && initialViews.length > 0 ? { views: initialViews, activeId: pickActiveView(initialViews, activeViewId).id } : null,
  );
  const viewsRef = useRef(viewsState);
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
  // Lo mismo para las respuestas que traen la lista de vistas (guardar, crear, borrar…): una más vieja que la aplicada se ignora.
  const resSeq = useRef(0);
  const appliedSeq = useRef(0);
  const latestSaveViewId = useRef("");
  // Último guardado fallido: «Reintentar» reenvía ESE diseño a ESA vista, aunque la persona esté en otra.
  const failedRef = useRef<FailedSave | null>(null);
  const [failedSave, setFailedSaveState] = useState<FailedSave | null>(null);
  function setFailedSave(next: FailedSave | null) {
    failedRef.current = next;
    setFailedSaveState(next);
  }

  async function send(viewId: string | undefined, layout: Layout, keepalive = false) {
    const seq = ++saveSeq.current;
    latestSaveViewId.current = viewId ?? "";
    setSaveStatus("saving");
    try {
      if (viewsRef.current && viewId) {
        // El id y el diseño se fijan antes de esperar: cambiar de vista mientras tanto no mezcla diseños.
        const applySeq = ++resSeq.current;
        const outcome = await viewsClient.saveLayout(viewId, layout, keepalive);
        if ("error" in outcome) throw new Error(outcome.error);
        commitViews(applySeq, (current) => overlayLocal(applyViewResult(current, outcome)));
      } else {
        const res = await fetch("/api/dashboard-preferences?legacy=1", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(layout),
          keepalive,
        });
        if (!res.ok) throw new Error("save failed");
      }
      if (seq !== saveSeq.current) return;
      if (failedRef.current && failedRef.current.viewId === (viewId ?? "")) setFailedSave(null);
      // Un fallo de otra vista sigue pendiente: el aviso no se borra con el éxito de esta.
      setSaveStatus(failedRef.current ? "error" : "saved");
      setTimeout(() => setSaveStatus((s) => (s === "saved" ? "idle" : s)), 2000);
    } catch {
      const isLatest = seq === saveSeq.current;
      const record = shouldRecordFailure({ failedViewId: viewId ?? "", isLatest, latestViewId: latestSaveViewId.current });
      if (record) {
        setFailedSave({ viewId: viewId ?? "", layout });
        setSaveStatus("error");
      }
    }
  }
  async function save(keepalive = false) {
    pendingSave.current = false;
    await send(viewsRef.current?.activeId, { widgets: widgetsRef.current, tabs: tabsRef.current }, keepalive);
  }
  const saveRef = useRef(save);
  saveRef.current = save;

  function retrySave() {
    const failed = failedRef.current;
    if (!failed) {
      void save();
      return;
    }
    const retryId = (viewsRef.current && resolveViewId(viewsRef.current.views, failed.viewId)) || failed.viewId || undefined;
    void send(retryId, failed.layout);
  }

  // Recordar la vista elegida: antirrebote de 500 ms, gana la última.
  const rememberTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rememberId = useRef<string | null>(null);

  /** La vista en pantalla (y un guardado fallido) conservan lo que la persona editó, no lo que dice el servidor. */
  function overlayLocal(state: ViewsState): ViewsState {
    let next = withLocalLayout(state, state.activeId, { widgets: widgetsRef.current, tabs: tabsRef.current });
    const failed = failedRef.current;
    const failedId = failed && resolveViewId(next.views, failed.viewId);
    if (failed && failedId && failedId !== next.activeId) next = withLocalLayout(next, failedId, failed.layout);
    return next;
  }

  /** Aplica el estado nuevo solo si su respuesta no es más vieja que la última aplicada. */
  function commitViews(seq: number, build: (current: ViewsState) => ViewsState): ViewsState | null {
    const current = viewsRef.current;
    if (!current || !shouldApply(seq, appliedSeq.current)) return null;
    appliedSeq.current = seq;
    const next = build(current);
    viewsRef.current = next;
    setViewsState(next);
    return next;
  }

  // Al salir de Inicio con un guardado pendiente se envía ya (keepalive), en vez de descartarlo.
  useEffect(
    () => () => {
      if (saveTimeout.current) clearTimeout(saveTimeout.current);
      if (removedTimeout.current) clearTimeout(removedTimeout.current);
      if (rememberTimeout.current) clearTimeout(rememberTimeout.current);
      if (pendingSave.current) void saveRef.current(true);
      if (rememberId.current && viewsRef.current) void viewsClient.setActive(rememberId.current, true);
    },
    [],
  );

  /** Si hay un cambio esperando sus 500 ms, se envía ya (con el id de la vista de ahora). */
  async function flushPendingSave() {
    if (!pendingSave.current) return;
    if (saveTimeout.current) clearTimeout(saveTimeout.current);
    await save();
  }

  function scheduleRemember(id: string) {
    rememberId.current = id;
    if (rememberTimeout.current) clearTimeout(rememberTimeout.current);
    rememberTimeout.current = setTimeout(() => {
      const target = rememberId.current;
      rememberId.current = null;
      if (!target) return;
      const seq = ++resSeq.current;
      // Un fallo no se muestra: recordar la vista no es dato crítico; rememberView ya reintentó una vez.
      void rememberView((id) => viewsClient.setActive(id), target).then((outcome) => {
        if (!("error" in outcome)) commitViews(seq, (current) => overlayLocal(applyViewResult(current, outcome)));
      });
    }, REMEMBER_MS);
  }

  const dataSeq = useRef(0);
  // Claves cuya lectura falló en la última petición: los widgets que las usan dicen «No se pudo cargar» (F26).
  const [failedKeys, setFailedKeys] = useState<string[]>([]);
  const dataFailed = failedKeys.length > 0;
  /** Pide solo los datos que faltan, en tandas de 12; si alguna tanda falla se avisa y «Reintentar» pide solo lo que falta. */
  async function loadViewData(view: { widgets: string[]; tabs: string[] }) {
    const seq = ++dataSeq.current;
    const keys = missingDataKeys(view.widgets, dataRef.current, WIDGET_MAP, view.tabs, TAB_MAP);
    const { data: received, failedKeys: failed } = await loadDataKeys((url, init) => fetch(url, init), keys);
    if (Object.keys(received).length > 0) handleMergeData(received as DashboardData);
    // Solo la última petición decide el aviso: una vista anterior no lo enciende ni lo apaga.
    if (seq === dataSeq.current) setFailedKeys(failed);
  }

  /** Pone en pantalla el diseño de una vista; si se estaba editando, se sigue editando la nueva. */
  function showView(view: DashboardViewDTO) {
    widgetsRef.current = view.widgets;
    tabsRef.current = view.tabs;
    setWidgets(view.widgets);
    setTabs(view.tabs);
    if (removedTimeout.current) clearTimeout(removedTimeout.current);
    setRemoved(null);
    // La edición no se cierra al cambiar de vista (F16): «Editando «X»» dice cuál se está editando.
    setPickerOpen(false);
    void loadViewData(view);
  }

  function handleSelectView(id: string) {
    const current = viewsRef.current;
    const target = current?.views.find((v) => v.id === id);
    if (!current || !target || id === current.activeId) return;
    void flushPendingSave();
    const next = { ...current, activeId: id };
    viewsRef.current = next;
    setViewsState(next);
    showView(target);
    scheduleRemember(id);
  }

  async function handleCreateView(input: { name: string; from: StartFrom; copyOf?: string }) {
    await flushPendingSave();
    // Una copia sale de lo guardado: si el último guardado falló, copiaría un diseño distinto al que se ve.
    if (input.copyOf && failedRef.current) {
      return { error: "Los últimos cambios de esta vista no se guardaron. Pulsa «Reintentar» y copia de nuevo." };
    }
    const seq = ++resSeq.current;
    const outcome = await viewsClient.create(input);
    if ("error" in outcome) return outcome;
    // Se ABRE la vista recién creada: la persona la acaba de pedir y puede volver a la anterior con un clic.
    const next = commitViews(seq, (current) => stateAfterCreate(current, outcome, input.name));
    if (next) {
      showView(pickActiveView(next.views, next.activeId));
      scheduleRemember(next.activeId);
    }
    return outcome;
  }
  async function handleRenameView(id: string, name: string) {
    const seq = ++resSeq.current;
    const outcome = await viewsClient.rename(id, name);
    if (!("error" in outcome)) commitViews(seq, (current) => overlayLocal(applyViewResult(current, outcome)));
    return outcome;
  }
  async function handleRestoreView(id: string) {
    await flushPendingSave();
    const seq = ++resSeq.current;
    const outcome = await viewsClient.restore(id);
    if ("error" in outcome) return outcome;
    const next = commitViews(seq, (current) => applyViewResult(current, outcome));
    if (next) showView(pickActiveView(next.views, next.activeId));
    return outcome;
  }
  async function handleDeleteView(id: string) {
    // El diseño de la vista que se borra ya no importa: no se envía lo pendiente (y el estado «Guardando…» deja de ser cierto).
    const hadPending = pendingSave.current;
    if (saveTimeout.current) clearTimeout(saveTimeout.current);
    pendingSave.current = false;
    setSaveStatus((s) => (s === "saving" ? "idle" : s));
    const seq = ++resSeq.current;
    const outcome: ViewOutcome = await viewsClient.remove(id);
    // Si el borrado falla, lo pendiente sigue siendo de la vista que se queda: se vuelve a programar.
    if ("error" in outcome && hadPending) scheduleSave();
    if ("error" in outcome) return outcome;
    const next = commitViews(seq, (current) => stateAfterDelete(current, outcome, id));
    if (next) {
      showView(pickActiveView(next.views, next.activeId));
      scheduleRemember(next.activeId);
    }
    return outcome;
  }

  function scheduleSave() {
    setSaveStatus("saving");
    pendingSave.current = true;
    if (saveTimeout.current) clearTimeout(saveTimeout.current);
    saveTimeout.current = setTimeout(() => void save(), 500);
  }
  function commit(nextWidgets: string[], nextTabs: string[]) {
    widgetsRef.current = nextWidgets;
    tabsRef.current = nextTabs;
    setWidgets(nextWidgets);
    setTabs(nextTabs);
    // Cambiar de vista y volver muestra lo editado aunque el guardado siga en vuelo o haya fallado.
    const current = viewsRef.current;
    if (current) {
      const next = withLocalLayout(current, current.activeId, { widgets: nextWidgets, tabs: nextTabs });
      viewsRef.current = next;
      setViewsState(next);
    }
    scheduleSave();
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
    // El panel no se abre solo (F17): tapa lo que se va a editar; se abre con «Agregar widgets o pestañas».
    setPickerOpen(false);
  }

  // El botón que se pulsa cambia de sitio (encabezado → barra y vuelta): el foco lo sigue para no perderse en el body.
  const prevEditMode = useRef(editMode);
  useEffect(() => {
    if (prevEditMode.current === editMode) return;
    prevEditMode.current = editMode;
    document.getElementById(editMode ? "dashboard-listo" : "dashboard-personalizar")?.focus();
  }, [editMode]);

  const activeView = viewsState ? pickActiveView(viewsState.views, viewsState.activeId) : null;
  const companion = editMode ? null : companionWidget(widgets, WIDGET_MAP);
  const notice = failureNotice(failedSave, viewsState?.views ?? [], viewsState?.activeId ?? "");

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
            // «Listo» vive en la barra de edición (F15), que baja con la página: el encabezado solo ofrece entrar.
            // En móvil «Personalizar» es un botón de icono (44 px) para no quitarle ancho al saludo; el texto queda para lectores.
            !editMode && (
              <Button id="dashboard-personalizar" variant="secondary" className="max-sm:w-11 max-sm:px-0" onClick={handleToggleEditMode}>
                <HugeiconsIcon icon={PencilEdit01Icon} size={16} />
                <span className="max-sm:sr-only">Personalizar</span>
              </Button>
            )
          }
        />
      </Enter>
      {viewsState && (
        <Enter index={1}>
          <DashboardViewSwitcher
            views={viewsState.views}
            activeId={viewsState.activeId}
            onSelect={handleSelectView}
          />
        </Enter>
      )}
      {dataFailed && (
        <div role="status" className="-mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-secondary">
          <span>No se pudieron cargar algunos datos de esta vista</span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void loadViewData({ widgets: widgetsRef.current, tabs: tabsRef.current })}
          >
            Reintentar
          </Button>
        </div>
      )}
      {!viewsState && (
        <p role="status" className="-mt-1 text-xs text-text-secondary">
          Las vistas no están disponibles ahora; ves tu diseño de siempre.
        </p>
      )}
      {/* Fila de edición: el botón de agregar vive en el flujo (no fijo), así ni la burbuja del asistente ni la barra inferior lo tapan.
          Sigue montado con el panel abierto (queda debajo): es el control al que vuelve el foco al cerrarlo. */}
      {/* Región viva siempre montada: una región insertada ya con texto no se anuncia. Error y «Quitaste» tienen prioridad. */}
      <p role="status" aria-live="polite" className="sr-only">
        {saveStatus === "error" ? notice : removed ? `Quitaste ${removed.label}` : saveStatus === "saved" ? "Guardado" : ""}
      </p>
      {(editMode || saveStatus === "error") && (
        // Barra pegajosa (F15): «Listo» y el estado de guardado siguen a la vista aunque la página sea larga. Sin posición fija
        // para no competir con la burbuja del asistente ni con la barra inferior; z-30 la deja sobre los controles de las tarjetas (z-20).
        <div className="sticky top-2 z-30 -mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-surface border border-line bg-surface-elevated px-3 py-2 shadow-sm">
          {editMode && (
            <>
              <Button type="button" aria-label="Agregar widgets o pestañas" onClick={() => setPickerOpen(true)}>
                <HugeiconsIcon icon={Add01Icon} size={16} />
                <span className="max-sm:hidden">Agregar widgets o pestañas</span>
                <span className="sm:hidden">Agregar</span>
              </Button>
              {activeView && (
                <>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-text-secondary-strong max-sm:sr-only">Editando «{activeView.name}»</span>
                  <span className="max-sm:flex-1 sm:hidden" aria-hidden="true" />
                  {viewsState && (
                    <ViewActionsMenu
                      views={viewsState.views}
                      active={activeView}
                      onCreate={handleCreateView}
                      onRename={handleRenameView}
                      onRestore={handleRestoreView}
                      onDelete={handleDeleteView}
                    />
                  )}
                </>
              )}
              <Button id="dashboard-listo" variant="secondary" className="ml-auto" onClick={handleToggleEditMode}>
                <HugeiconsIcon icon={CheckmarkCircle01Icon} size={16} />
                Listo
              </Button>
            </>
          )}
          <div ref={statusRef} tabIndex={-1} className="flex w-full flex-wrap items-center gap-2 text-sm outline-none empty:hidden">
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
                <span className="font-semibold text-danger">{notice}</span>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    retrySave();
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
      {/* Mientras se edita, «Hoy» se oculta: empujaba lo editable a más de 500 px (F30). */}
      {!editMode && (
        <Enter index={2}>
          {/* Desde xl, «Hoy» ocupa dos tercios y el primer widget de la vista el resto; antes van apilados, con «Hoy» primero. */}
          <div className={companion ? "grid gap-3 sm:gap-4 xl:grid-cols-3" : undefined}>
            <div className="min-w-0 xl:col-span-2">
              <TodayStrip model={today} />
            </div>
            {/* Junto a «Hoy», las listas se quedan en cuatro filas (dos si llevan gráfico) para no dejarlo a medias; «Ver todo» lleva al resto. */}
            {companion && (
              <div className="min-w-0 xl:[&_ul>li:nth-child(n+5)]:hidden xl:[&_[data-chart]~ul>li:nth-child(n+3)]:hidden">
                <DashboardWidget id={companion} data={data} failedKeys={failedKeys} />
              </div>
            )}
          </div>
        </Enter>
      )}
      <Enter index={3}>
        <DashboardGrid
          widgetIds={widgets}
          data={data}
          editMode={editMode}
          onReorder={handleReorderWidgets}
          onRemove={handleRemoveWidget}
          failedKeys={failedKeys}
          companionId={companion}
        />
      </Enter>
      <Enter index={4}>
        <DashboardTabsTable
          tabIds={tabs}
          data={data}
          editMode={editMode}
          onReorder={handleReorderTabs}
          onRemove={handleRemoveTab}
          onAdd={() => setPickerOpen(true)}
          failedKeys={failedKeys}
        />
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

"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { AiChat02Icon, AnalyticsUpIcon, Calendar01Icon, Cancel01Icon, CheckmarkBadge01Icon, Download04Icon, PencilEdit02Icon, Pdf01Icon, Share08Icon, Table01Icon, Upload01Icon } from "@hugeicons/core-free-icons";
import { useHeader } from "@/src/context/HeaderContext";
import { EmptyState, ErrorState, PageHeader, Segmented, Skeleton, Switch, useDialog } from "@/src/components/ui";
import { input as inputCls } from "@/src/lib/crm-ui";
import { SocialInsights } from "@/src/components/social/SocialInsights";
import { ActionsMenu } from "@/src/components/videos/ActionsMenu";
import { AiCard } from "@/src/components/videos/AiCard";
import { PostPreview, type PreviewPost } from "@/src/components/videos/PostPreview";
import { ReportDialog } from "@/src/components/videos/ReportDialog";
import { useAi } from "@/src/hooks/useAi";
import { fallbackReport, statsForAi, type AiReport } from "@/src/lib/video-ai";
import { VideoOverview } from "@/src/components/videos/VideoOverview";
import { downloadCsv, VideoSheet } from "@/src/components/videos/VideoSheet";
import { totals, CLIENT_STORAGE_KEY, customRange, filterByClient, localDay, periodLabel, presetRange, restoreClient, socialQuery, splitRange, type ClientKey, type DashVideo, type PeriodDays, type PeriodKey } from "@/src/lib/video-dashboard";
import { demoVideos } from "@/src/lib/video-demo";
import { mediaTypeLabel } from "@/src/lib/social/ui-rules";

type StoredVideo = {
  id: string; title: string; platform: string; publishedAt: string | null;
  reach: number | null; views: number | null; engagementPct: number | null; hookType: string | null;
  hook: string | null; format: string | null; durationSeconds: number | null; aiTool: string | null;
  prompt: string | null; retention3s: number | null; shares: number | null; saves: number | null;
  comments: number | null; leadsGenerated: number | null; predictorScore: number | null; notes: string | null;
  contentClientId: string | null; contentItemId: string | null;
  /** Medido por el CRM (Estadísticas de redes): los números son en vivo. `auto` = lo creó la medición, no una persona. */
  likes?: number | null;
  social?: { metricId?: string; hasThumbnail?: boolean; caption?: string | null; permalink: string | null; network: string; mediaType?: string; measuredAt: string; auto: boolean } | null;
};
type ImportResult = { total?: number; valid?: number; sample?: Record<string, string>[]; created?: number; skipped?: number; error?: string; rows?: Record<string, unknown>[] };
type FormOptions = { clients: { id: string; name: string }[]; items: { id: string; title: string; date: string; type: string; clientId: string }[] };
type CalendarCandidate = { id: string; title: string; date: string; type: string; hook: string | null; client: { name: string } };

const DEFAULT_MAPPING = {
  title: "Título", platform: "Plataforma", publishedAt: "Fecha", reach: "Alcance",
  views: "Vistas", shares: "Compartidos", saves: "Guardados",
};
const PLATFORMS = ["TikTok", "Instagram", "Facebook", "YouTube", "Otra"];
const dateOf = (iso: string | null) => iso ? new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(iso)) : "-";
const shortDate = (iso: string | null) => iso ? new Intl.DateTimeFormat("es-MX", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" }).format(new Date(iso)) : "-";

/** Checkbox de fila pequeño y limpio (14 px): input real para accesibilidad, glifo de Hugeicons marcado. */
function RowCheckbox({ checked, onChange, label }: { checked: boolean; onChange: (checked: boolean) => void; label: string }) {
  return (
    <label className="flex size-7 cursor-pointer items-center justify-center" title={label}>
      <input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} aria-label={label} className="sr-only" />
      <span aria-hidden className={`flex size-3.5 items-center justify-center rounded-[3px] border transition-colors duration-150 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-focus ${checked ? "border-transparent bg-action-primary" : "border-line bg-surface-elevated hover:border-text-secondary"}`}>
        {checked && <HugeiconsIcon icon={CheckmarkBadge01Icon} size={10} className="text-white" />}
      </span>
    </label>
  );
}

async function fileToBase64(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(binary);
}

const fieldCls = "mt-1";
const labelCls = "block text-xs font-medium text-text-secondary";
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block"><span className={labelCls}>{label}</span><div className={fieldCls}>{children}</div></label>;
}

/** Barra flotante de selección: aparece al marcar filas y concentra las acciones de lote. */
function SelectionBar({ count, total, allSelected, onToggleAll, onClear, onDelete, deleting, confirmingDelete }: {
  count: number; total: number; allSelected: boolean;
  onToggleAll: (checked: boolean) => void; onClear: () => void; onDelete: () => void;
  deleting: boolean; confirmingDelete: boolean;
}) {
  return <div className="pointer-events-none fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 flex justify-center px-4 lg:bottom-6">
    <div role="toolbar" aria-label="Acciones de selección" className="pointer-events-auto flex items-center gap-1 rounded-full border border-line bg-surface-elevated py-1.5 pl-3 pr-1.5 shadow-[0_8px_24px_rgba(11,11,24,0.16)]">
      <label className="flex cursor-pointer items-center gap-2 pr-2 text-xs font-medium text-text-secondary">
        <RowCheckbox checked={allSelected} onChange={onToggleAll} label="Seleccionar todos" />
        <span className="tabular-nums">{count === total ? `${count} seleccionados` : `${count} de ${total}`}</span>
      </label>
      <span aria-hidden className="h-4 w-px bg-line" />
      {confirmingDelete ? (
        <button type="button" disabled={deleting} onClick={onDelete} className="crm-press min-h-8 rounded-full bg-danger px-3 text-xs font-semibold text-white transition-transform active:scale-[0.97] disabled:opacity-50">
          {deleting ? "Eliminando…" : `Confirmar (${count})`}
        </button>
      ) : (
        <button type="button" onClick={onDelete} className="crm-press min-h-8 rounded-full px-3 text-xs font-semibold text-danger transition-transform hover:bg-danger-soft active:scale-[0.97]">
          Eliminar
        </button>
      )}
      <button type="button" onClick={onClear} aria-label="Limpiar selección" title="Limpiar selección" className="flex size-8 items-center justify-center rounded-full text-text-secondary transition-colors hover:bg-surface-sidebar hover:text-text-primary">
        <HugeiconsIcon icon={Cancel01Icon} size={14} />
      </button>
    </div>
  </div>;
}

const EMPTY_FORM = {
  title: "", platform: "TikTok", publishedAt: "", reach: "", views: "", shares: "", saves: "",
  comments: "", retention3s: "", durationSeconds: "", hookType: "", format: "", aiTool: "",
  predictorScore: "", leadsGenerated: "", hook: "", prompt: "", notes: "", contentClientId: "", contentItemId: "",
};

export default function VideosPage() {
  const { setConfig } = useHeader();
  const [period, setPeriod] = useState<PeriodKey>("30");
  const [custom, setCustom] = useState(() => { const today = localDay(Date.now()); return { from: `${today.slice(0, 8)}01`, to: today }; });
  const [demo, setDemo] = useState(false);
  // Cliente elegido: se recuerda en este navegador (localStorage) y se restaura al volver, si el cliente sigue existiendo.
  const [clientKey, setClientKey] = useState<ClientKey>("all");
  const [clientRestored, setClientRestored] = useState(false);
  const [preview, setPreview] = useState<{ post: PreviewPost; averagePct: number | null; videoId: string | null } | null>(null);
  const [showReport, setShowReport] = useState(false);
  // Resumen e ideas de la IA: valen para el cliente, periodo y datos con que se pidieron (clave `for`).
  const [ai, setAi] = useState<{ for: string; report: AiReport | null; busy: boolean; error: string | null }>({ for: "", report: null, busy: false, error: null });
  const { setPageContext, ask } = useAi();
  const [tab, setTab] = useState<"resumen" | "hoja" | "redes">("resumen");
  // Fecha de referencia fija por carga: los periodos no se mueven mientras la persona mira la pantalla.
  const [now, setNow] = useState(() => Date.now());
  const [videos, setVideos] = useState<StoredVideo[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  // Diálogo de importación (CSV o PDF)
  const [showImport, setShowImport] = useState(false);
  const [csv, setCsv] = useState("");
  const [pdfBase64, setPdfBase64] = useState("");
  const [defaultPlatform, setDefaultPlatform] = useState("");
  const [fileName, setFileName] = useState("");
  const [mapping, setMapping] = useState(JSON.stringify(DEFAULT_MAPPING, null, 2));
  const [result, setResult] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const importRef = useRef<HTMLDivElement>(null);
  useDialog(importRef, showImport, () => setShowImport(false));

  // Diálogo de alta/edición manual
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<StoredVideo | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [options, setOptions] = useState<FormOptions>({ clients: [], items: [] });
  // Las marcas alimentan el formulario y el ranking de redes: se cargan al entrar, no solo al abrir el formulario.
  useEffect(() => {
    fetch("/api/videos/form-options").then(r => r.ok ? r.json() : null).then(data => { if (data) setOptions(data); }).catch(() => undefined).finally(() => setOptionsLoaded(true));
  }, []);
  const [saving, setSaving] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);
  useDialog(formRef, showForm, () => setShowForm(false));

  // Diálogo "desde calendario"
  const [showCalendar, setShowCalendar] = useState(false);
  const [candidates, setCandidates] = useState<CalendarCandidate[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [calendarBusy, setCalendarBusy] = useState(false);
  const calendarRef = useRef<HTMLDivElement>(null);
  useDialog(calendarRef, showCalendar, () => setShowCalendar(false));

  // Selección y borrado de videos
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [confirmingSingleDelete, setConfirmingSingleDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setLoadError(false);
    try {
      const videosResponse = await fetch("/api/videos");
      if (!videosResponse.ok) throw new Error("No se pudo cargar el reporte");
      const allVideos = await videosResponse.json();
      setVideos(allVideos); setNow(Date.now());
      setSelectedIds(prev => new Set([...prev].filter(id => allVideos.some((video: StoredVideo) => video.id === id))));
    } catch { setLoadError(true); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { setConfig({ title: "Videos y viralidad", titleBadge: videos.length || undefined, pageHeader: true }); return () => setConfig({}); }, [setConfig, videos.length]);

  const choosePeriod = (key: PeriodKey) => setPeriod(key);
  const [optionsLoaded, setOptionsLoaded] = useState(false);
  useEffect(() => {
    if (clientRestored || !optionsLoaded) return;
    let stored: string | null = null;
    try { stored = window.localStorage.getItem(CLIENT_STORAGE_KEY); } catch { /* navegador sin almacenamiento: se queda en «todos» */ }
    setClientKey(restoreClient(stored, options.clients.map(c => c.id)));
    setClientRestored(true);
  }, [clientRestored, optionsLoaded, options.clients]);
  function chooseClient(key: ClientKey) {
    setClientKey(key);
    clearSelection();
    try { window.localStorage.setItem(CLIENT_STORAGE_KEY, key); } catch { /* sin almacenamiento: la elección dura esta visita */ }
  }
  const customValid = customRange(custom.from, custom.to);
  const range = useMemo(() => period === "custom"
    ? (customRange(custom.from, custom.to) ?? presetRange(30, now))
    : presetRange(period === "all" ? null : (Number(period) as PeriodDays), now), [period, custom.from, custom.to, now]);
  // Lo que se mide: los videos reales (si falta el formato y lo midió el CRM, se usa el tipo de la red: «Reel», «Video»)
  // o, con el interruptor, datos de ejemplo que nunca se guardan.
  const dataset: DashVideo[] = useMemo(() => demo ? demoVideos(now) : filterByClient(videos, clientKey).map(v => ({ ...v, format: v.format || (v.social?.mediaType ? mediaTypeLabel(v.social.mediaType) : null) })), [demo, videos, now, clientKey]);
  const clientCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const v of videos) m.set(v.contentClientId ?? "none", (m.get(v.contentClientId ?? "none") ?? 0) + 1);
    return m;
  }, [videos]);
  const socialClientId = clientKey !== "all" && clientKey !== "none" ? clientKey : options.clients[0]?.id ?? "";
  const { current, previous } = useMemo(() => splitRange(dataset, range), [dataset, range]);
  const clientName = demo ? "Marca de ejemplo" : clientKey === "all" ? "Todas las marcas" : clientKey === "none" ? "Videos sin cliente" : options.clients.find(c => c.id === clientKey)?.name ?? "Cliente";
  const statsText = useMemo(() => statsForAi(current, previous), [current, previous]);
  const aiKey = `${clientKey}|${period}|${custom.from}|${custom.to}|${demo}|${current.length}`;
  const aiReport = ai.for === aiKey ? ai.report : null;
  const fallback = useMemo(() => fallbackReport(current), [current]);
  async function generateAi() {
    const key = aiKey;
    setAi({ for: key, report: aiReport, busy: true, error: null });
    try {
      const res = await fetch("/api/videos/ai-report", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ clientName, periodLabel: periodLabel(period, custom), stats: statsText }) });
      const data = await res.json().catch(() => ({}));
      setAi(prev => prev.for !== key ? prev : res.ok ? { for: key, report: data as AiReport, busy: false, error: null } : { for: key, report: prev.report, busy: false, error: data.error ?? "La IA no respondió. Inténtalo de nuevo." });
    } catch {
      setAi(prev => prev.for !== key ? prev : { ...prev, busy: false, error: "La IA no respondió. Inténtalo de nuevo." });
    }
  }
  // El asistente de IA del CRM ve lo mismo que la pantalla: cliente, periodo y cifras.
  useEffect(() => {
    setPageContext({ page: "videos", label: `Videos y viralidad · ${clientName} · ${periodLabel(period, custom)}`, data: { cifras: statsText, datos_de_ejemplo: demo } });
    return () => setPageContext(null);
  }, [setPageContext, clientName, period, custom, statsText, demo]);
  const askAssistant = () => ask(`Analiza el rendimiento de los videos de ${clientName} en ${periodLabel(period, custom)} con las cifras de esta pantalla. Dime qué funcionó, qué no y 5 ideas concretas para el próximo periodo.`);
  const social = useMemo(() => socialQuery(period, customRange(custom.from, custom.to) ? custom : { from: localDay(range.from ?? now), to: localDay(range.to) }, now), [period, custom, range, now]);

  const isPdf = fileName.toLowerCase().endsWith(".pdf");

  async function importCsv(preview: boolean) {
    if (!csv) { setResult({ error: "Selecciona un archivo CSV." }); return; }
    let parsedMapping: Record<string, string>;
    try { parsedMapping = JSON.parse(mapping); }
    catch { setResult({ error: "El mapeo de columnas no es un JSON válido." }); return; }
    setBusy(true); setResult(null);
    try {
      const response = await fetch("/api/videos/import", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csv, mapping: parsedMapping, preview }),
      });
      const data = await response.json() as ImportResult;
      setResult(data);
      if (response.ok && !preview) { await load(); }
    } catch { setResult({ error: "No se pudo procesar el archivo. Inténtalo de nuevo." }); }
    finally { setBusy(false); }
  }

  async function importPdf(preview: boolean) {
    if (!pdfBase64) { setResult({ error: "Selecciona un archivo PDF." }); return; }
    setBusy(true); setResult(null);
    try {
      const response = await fetch("/api/videos/import-pdf", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: preview
          ? JSON.stringify({ pdfBase64, defaultPlatform })
          : JSON.stringify({ rows: (result?.rows ?? []).map(row => ({ ...row, platform: row.platform || defaultPlatform || "Otra" })) }),
      });
      const data = await response.json() as ImportResult;
      setResult(data);
      if (response.ok && !preview) { await load(); }
    } catch { setResult({ error: "No se pudo procesar el PDF. Inténtalo de nuevo." }); }
    finally { setBusy(false); }
  }

  function openForm(video: StoredVideo | null) {
    setEditing(video);
    setConfirmingSingleDelete(false);
    setForm(video ? {
      title: video.title, platform: video.platform,
      publishedAt: video.publishedAt ? video.publishedAt.slice(0, 10) : "",
      reach: video.reach?.toString() ?? "", views: video.views?.toString() ?? "",
      shares: video.shares?.toString() ?? "", saves: video.saves?.toString() ?? "",
      comments: video.comments?.toString() ?? "", retention3s: video.retention3s?.toString() ?? "",
      durationSeconds: video.durationSeconds?.toString() ?? "", hookType: video.hookType ?? "",
      format: video.format ?? "", aiTool: video.aiTool ?? "", predictorScore: video.predictorScore?.toString() ?? "",
      leadsGenerated: video.leadsGenerated?.toString() ?? "",
      hook: video.hook ?? "", prompt: video.prompt ?? "", notes: video.notes ?? "",
      contentClientId: video.contentClientId ?? "", contentItemId: video.contentItemId ?? "",
    } : EMPTY_FORM);
    setResult(null);
    setShowForm(true);
    if (!options.clients.length) {
      fetch("/api/videos/form-options").then(r => r.ok ? r.json() : null).then(data => { if (data) setOptions(data); }).catch(() => undefined);
    }
  }

  async function saveForm() {
    setSaving(true);
    const body: Record<string, unknown> = { ...form };
    if (!form.contentClientId) body.contentClientId = null;
    if (!form.contentItemId) body.contentItemId = null;
    try {
      const response = await fetch(editing ? `/api/videos/${editing.id}` : "/api/videos", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (response.ok) { setShowForm(false); await load(); }
      else {
        const data = await response.json().catch(() => ({}));
        setResult({ error: data.error ?? "No se pudo guardar." });
      }
    } catch { setResult({ error: "No se pudo guardar. Inténtalo de nuevo." }); }
    finally { setSaving(false); }
  }

  function toggleSelect(id: string, checked: boolean) {
    setConfirmingDelete(false);
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function toggleMany(ids: string[], checked: boolean) {
    setConfirmingDelete(false);
    setSelectedIds(prev => {
      const next = new Set(prev);
      for (const id of ids) { if (checked) next.add(id); else next.delete(id); }
      return next;
    });
  }

  function toggleSelectAll(checked: boolean) {
    setConfirmingDelete(false);
    setSelectedIds(checked ? new Set(videos.map(video => video.id)) : new Set());
  }

  function clearSelection() {
    setConfirmingDelete(false);
    setSelectedIds(new Set());
  }

  async function deleteVideos(ids: string[]) {
    if (deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const response = ids.length === 1
        ? await fetch(`/api/videos/${ids[0]}`, { method: "DELETE" })
        : await fetch("/api/videos", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids }) });
      if (response.ok) {
        if (editing && ids.includes(editing.id)) setShowForm(false);
        clearSelection();
        setConfirmingSingleDelete(false);
        await load();
      } else {
        setDeleteError("No se pudo eliminar. Inténtalo de nuevo.");
      }
    } catch {
      setDeleteError("No se pudo eliminar. Inténtalo de nuevo.");
    } finally { setDeleting(false); }
  }

  function requestBatchDelete() {
    if (!confirmingDelete) { setConfirmingDelete(true); return; }
    void deleteVideos([...selectedIds]);
  }

  async function openCalendar() {
    setShowCalendar(true);
    setCalendarBusy(true);
    try {
      const response = await fetch("/api/videos/from-calendar");
      if (response.ok) {
        const data = await response.json() as CalendarCandidate[];
        setCandidates(data);
        setSelected(new Set(data.map(c => c.id)));
      }
    } finally { setCalendarBusy(false); }
  }

  async function createFromCalendar() {
    setCalendarBusy(true);
    try {
      const response = await fetch("/api/videos/from-calendar", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemIds: [...selected] }),
      });
      if (response.ok) { setShowCalendar(false); await load(); }
    } finally { setCalendarBusy(false); }
  }

  const setField = (key: keyof typeof EMPTY_FORM) => (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm(prev => ({ ...prev, [key]: event.target.value }));

  const formItems = options.items.filter(item => !form.contentClientId || item.clientId === form.contentClientId);
  const liveEngagement = (() => {
    const reach = Number(form.reach);
    if (!form.reach.trim() || !Number.isFinite(reach) || reach <= 0) return null;
    const shares = Number(form.shares) || 0;
    const saves = Number(form.saves) || 0;
    return 100 * (shares + saves) / reach;
  })();
  const linkedItem = options.items.find(item => item.id === form.contentItemId);
  const linkedClient = options.clients.find(client => client.id === form.contentClientId);

  const openById = (id: string) => { if (demo) return; const video = videos.find(v => v.id === id); if (video) openForm(video); };
  // Ficha de una publicación (videos de la hoja, del resumen o del ranking de redes).
  const averagePct = totals(current).engagementPct;
  const openPreview = (id: string) => {
    const v = (dataset as (DashVideo & { social?: StoredVideo["social"] })[]).find(x => x.id === id);
    if (!v) return;
    setPreview({ post: { title: v.title, platform: v.platform, publishedAt: v.publishedAt, mediaType: v.social?.mediaType ?? null, metricId: v.social?.metricId ?? null, permalink: v.social?.permalink ?? null, caption: v.social?.caption ?? null, views: v.views, reach: v.reach, likes: v.likes ?? null, comments: v.comments, shares: v.shares, saves: v.saves, engagementPct: v.engagementPct }, averagePct, videoId: demo ? null : id });
  };
  const openImport = () => { setResult(null); setShowImport(true); };
  const TABS = [
    { id: "resumen", label: "Resumen", icon: AnalyticsUpIcon },
    { id: "hoja", label: "Hoja de videos", icon: Table01Icon },
    { id: "redes", label: "Redes conectadas", icon: Share08Icon },
  ] as const;
  const periodName = periodLabel(period, custom);
  const dateCls = "h-9 rounded-control border border-line bg-surface-elevated px-2.5 text-sm tabular-nums text-text-primary outline-none focus:border-action-primary";

  return <main className="crm-mobile-bottom-clearance min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-4 py-5 sm:px-6 sm:py-6">
    <PageHeader title="Videos y viralidad" subtitle="Qué videos funcionan, dónde y por qué. Todo en un vistazo."
      actions={<ActionsMenu sections={[
        { title: "Agregar videos", items: [
          { key: "manual", label: "Agregar un video", hint: "Rellenar sus datos a mano", icon: PencilEdit02Icon, onSelect: () => openForm(null) },
          { key: "calendar", label: "Traer del calendario", hint: "Videos y reels ya programados", icon: Calendar01Icon, onSelect: openCalendar },
          { key: "import", label: "Importar de Metricool", hint: "Archivo CSV o PDF", icon: Upload01Icon, onSelect: openImport },
        ] },
        { title: "Reportes", items: [
          { key: "pdf", label: "Reporte PDF para el cliente", hint: "Con tus colores y logos", icon: Pdf01Icon, onSelect: () => setShowReport(true), disabled: current.length === 0 },
          { key: "csv", label: "Descargar la hoja en CSV", hint: "Se abre en Excel", icon: Download04Icon, onSelect: () => downloadCsv(current as typeof videos), disabled: current.length === 0 },
        ] },
        { title: "Inteligencia artificial", items: [
          { key: "assistant", label: "Analizar con el asistente", hint: "Ideas y respuestas sobre estas cifras", icon: AiChat02Icon, onSelect: askAssistant },
        ] },
      ]} />} />

    <div className="mb-4 flex flex-col gap-3 border-b border-line sm:flex-row sm:items-end sm:justify-between">
      <div role="tablist" aria-label="Vistas de videos" className="-mb-px flex gap-1 overflow-x-auto">
        {TABS.map(t => {
          const active = tab === t.id;
          return <button key={t.id} type="button" role="tab" id={`tab-${t.id}`} aria-selected={active} aria-controls={`panel-${t.id}`} onClick={() => setTab(t.id)}
            className={`inline-flex min-h-11 shrink-0 items-center gap-2 border-b-2 px-3 text-sm transition-colors lg:min-h-10 ${active ? "border-action-primary font-semibold text-text-primary" : "border-transparent font-medium text-text-secondary hover:text-text-primary"}`}>
            <HugeiconsIcon icon={t.icon} size={16} />{t.label}
            {t.id === "hoja" && <span className="rounded-full bg-surface-sidebar px-1.5 text-xs font-semibold tabular-nums text-text-secondary-strong">{current.length}</span>}
          </button>;
        })}
      </div>
    </div>

    <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2">
      <Segmented label="Periodo" value={period} onChange={value => choosePeriod(value as PeriodKey)} options={[{ value: "7", label: "7 días" }, { value: "30", label: "30 días" }, { value: "90", label: "90 días" }, { value: "all", label: "Todo" }, { value: "custom", label: "Personalizado" }]} />
      {period === "custom" && <div className="flex flex-wrap items-center gap-2 text-sm text-text-secondary">
        <label className="flex items-center gap-1.5">Desde<input type="date" value={custom.from} max={custom.to} onChange={e => setCustom(c => ({ ...c, from: e.target.value }))} className={dateCls} /></label>
        <label className="flex items-center gap-1.5">hasta<input type="date" value={custom.to} min={custom.from} onChange={e => setCustom(c => ({ ...c, to: e.target.value }))} className={dateCls} /></label>
        {!customValid && <span role="alert" className="text-xs text-danger">Elige una fecha de inicio anterior a la de fin.</span>}
      </div>}
      <label className="flex items-center gap-2 text-sm text-text-secondary">
        <span className="max-sm:sr-only">Cliente</span>
        <select value={tab === "redes" ? socialClientId : clientKey} onChange={e => chooseClient(e.target.value)} disabled={demo && tab !== "redes"}
          className="h-9 max-w-56 rounded-control border border-line bg-surface-elevated px-2.5 text-sm font-medium text-text-primary outline-none focus:border-action-primary disabled:opacity-50">
          {tab !== "redes" && <option value="all">Todos los clientes ({videos.length})</option>}
          {options.clients.map(c => <option key={c.id} value={c.id}>{c.name}{tab !== "redes" ? ` (${clientCounts.get(c.id) ?? 0})` : ""}</option>)}
          {tab !== "redes" && (clientCounts.get("none") ?? 0) > 0 && <option value="none">Sin cliente asignado ({clientCounts.get("none")})</option>}
        </select>
      </label>
      {tab !== "redes" && <label className="ml-auto flex cursor-pointer items-center gap-2 text-sm font-medium text-text-secondary-strong">
        Datos de ejemplo<Switch checked={demo} onChange={next => { setDemo(next); clearSelection(); }} label="Ver con datos de ejemplo" />
      </label>}
    </div>

    {demo && tab !== "redes" && <div role="status" className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-control border border-warning/30 bg-warning-soft px-4 py-2.5 text-sm text-warning">
      <span><strong className="font-semibold">Estás viendo datos de ejemplo.</strong> Sirven para conocer la pantalla: no se guardan ni se mezclan con tus videos.</span>
      <button type="button" onClick={() => setDemo(false)} className="font-semibold underline-offset-2 hover:underline">Volver a mis datos</button>
    </div>}

    {deleteError && <p role="alert" className="mb-3 text-sm text-danger">{deleteError}</p>}
    <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
      {tab === "redes" ? <SocialInsights clients={options.clients} period={social} clientId={socialClientId} onReport={() => setShowReport(true)}
          onOpenPost={(row, avg) => setPreview({ averagePct: avg, videoId: null, post: { title: row.caption?.split("\n")[0]?.slice(0, 120) || mediaTypeLabel(row.mediaType), platform: row.network === "INSTAGRAM" ? "Instagram" : row.network === "FACEBOOK" ? "Facebook" : row.network, publishedAt: row.publishedAt, mediaType: row.mediaType, metricId: row.id, permalink: row.permalink, caption: row.caption, views: row.views, reach: row.reach, likes: row.likes, comments: row.comments, shares: row.shares, saves: row.saves, engagementPct: row.engagementPct } })} />
        : loading ? <div className="overflow-hidden rounded-surface border border-line bg-surface-elevated"><Skeleton shape="rows" count={6} label="Cargando videos" /></div>
        : loadError ? <div className="rounded-surface border border-line bg-surface-elevated"><ErrorState title="No se pudo cargar el reporte" onRetry={() => void load()} /></div>
        : tab === "hoja" ? <VideoSheet key={`${period}-${demo}-${clientKey}`} rows={current as typeof videos} selectedIds={demo ? new Set() : selectedIds} onToggle={demo ? () => undefined : toggleSelect} onToggleAll={demo ? () => undefined : toggleMany} onEdit={openById} onOpen={openPreview} selectable={!demo} onImport={openImport} />
        : dataset.length === 0 && !demo && clientKey !== "all" ? <div className="rounded-surface border border-line bg-surface-elevated"><EmptyState title={clientKey === "none" ? "No hay videos sin cliente" : `${options.clients.find(c => c.id === clientKey)?.name ?? "Este cliente"} aún no tiene videos`} body="Asigna el cliente al agregar o editar un video, o conecta sus redes para que el CRM los mida solo." action={<button type="button" onClick={() => chooseClient("all")} className="crm-press min-h-11 rounded-control border border-line px-4 text-sm font-semibold text-text-primary hover:bg-surface-sidebar">Ver todos los clientes</button>} /></div>
        : dataset.length === 0 ? <div className="rounded-surface border border-line bg-surface-elevated"><EmptyState title="Aún no hay videos registrados" body="Importa un CSV o PDF de Metricool, añade uno a mano o trae las piezas ya programadas del calendario. Con unos pocos videos verás aquí qué funciona mejor." action={<div className="flex flex-wrap justify-center gap-2"><button type="button" onClick={openImport} className="crm-press min-h-11 rounded-control bg-action-primary px-4 text-sm font-semibold text-action-primary-foreground">Importar</button><button type="button" onClick={() => setDemo(true)} className="crm-press min-h-11 rounded-control border border-line px-4 text-sm font-semibold text-text-primary hover:bg-surface-sidebar">Ver con datos de ejemplo</button></div>} /></div>
        : current.length === 0 ? <div className="rounded-surface border border-line bg-surface-elevated"><EmptyState title={`Sin videos en ${periodName}`} body="Prueba un periodo más largo para ver tus estadísticas." action={<button type="button" onClick={() => choosePeriod("all")} className="crm-press min-h-11 rounded-control border border-line px-4 text-sm font-semibold text-text-primary hover:bg-surface-sidebar">Ver todo el historial</button>} /></div>
        : <VideoOverview current={current} previous={previous} range={range} onOpen={openPreview}
            aiSlot={<AiCard ai={aiReport} fallback={fallback} busy={ai.for === aiKey && ai.busy} error={ai.for === aiKey ? ai.error : null} onGenerate={() => void generateAi()} onAskAssistant={askAssistant} />} />}
    </div>
    {tab !== "redes" && <p className="mt-4 text-xs text-text-secondary">Tasa de interacción = (compartidos + guardados) ÷ alcance. Días y horas en hora de Cancún.</p>}
    {tab === "hoja" && selectedIds.size > 0 && <SelectionBar count={selectedIds.size} total={videos.length} allSelected={videos.length > 0 && selectedIds.size === videos.length}
      onToggleAll={toggleSelectAll} onClear={clearSelection} onDelete={requestBatchDelete} deleting={deleting} confirmingDelete={confirmingDelete} />}

    {preview && <PostPreview post={preview.post} averagePct={preview.averagePct} onClose={() => setPreview(null)}
      onEdit={preview.videoId ? () => { const id = preview.videoId!; setPreview(null); openById(id); } : undefined} />}
    {showReport && <ReportDialog onClose={() => setShowReport(false)} clientId={!demo && clientKey !== "all" && clientKey !== "none" ? clientKey : null} clientName={clientName}
      periodLabel={periodLabel(period, custom)} current={current} previous={previous} range={range}
      socialReportQuery={!demo && clientKey !== "all" && clientKey !== "none" ? social.report : null}
      ai={aiReport} aiBusy={ai.for === aiKey && ai.busy} aiError={ai.for === aiKey ? ai.error : null} onGenerateAi={() => void generateAi()} />}

    {showImport && <div className="fixed inset-0 z-50 flex items-center justify-center bg-brand-obsidian/35 p-4"><div ref={importRef} role="dialog" aria-modal="true" aria-labelledby="video-import-title" className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-surface bg-surface-elevated shadow-[0_8px_8px_rgba(11,11,24,0.10)]">
      <div className="flex items-center justify-between border-b border-line px-5 py-4"><div><h2 id="video-import-title" className="text-base font-semibold text-text-primary">Importar desde Metricool</h2><p className="mt-0.5 text-sm text-text-secondary">Acepta CSV o PDF; el PDF lo lee la IA del CRM.</p></div><button type="button" onClick={() => setShowImport(false)} aria-label="Cerrar" className="flex size-11 items-center justify-center rounded-control text-text-secondary hover:bg-surface-sidebar lg:size-9"><HugeiconsIcon icon={Cancel01Icon} size={18} /></button></div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5">
        <label className="block text-sm font-semibold text-text-primary">Archivo CSV o PDF<input type="file" accept=".csv,.pdf,text/csv,application/pdf" className="mt-2 block w-full text-sm text-text-secondary file:mr-3 file:rounded-control file:border file:border-line file:bg-surface-elevated file:px-3 file:py-2 file:text-sm file:font-semibold file:text-text-primary" onChange={async event => {
          const file = event.target.files?.[0];
          setFileName(file?.name ?? ""); setCsv(""); setPdfBase64(""); setResult(null);
          if (!file) return;
          if (file.name.toLowerCase().endsWith(".pdf")) setPdfBase64(await fileToBase64(file));
          else setCsv(await file.text());
        }} /></label>
        {fileName && <p className="text-xs text-text-secondary">{fileName}</p>}
        {isPdf && <Field label="Plataforma por defecto (si el PDF no la indica)">
          <select value={defaultPlatform} onChange={event => setDefaultPlatform(event.target.value)} className={`${inputCls} w-full bg-surface-elevated`}>
            <option value="">Elegir…</option>
            {PLATFORMS.map(p => <option key={p} value={p}>{p}</option>)}
          </select>
        </Field>}
        {!isPdf && fileName && <details className="rounded-control border border-line px-3 py-2 text-sm"><summary className="cursor-pointer font-medium text-text-secondary">Ajustar columnas si tu CSV usa otros nombres</summary><label className="mt-3 block text-xs text-text-secondary">Mapeo de columnas (JSON)<textarea value={mapping} onChange={event => setMapping(event.target.value)} rows={6} spellCheck={false} className={`${inputCls} mt-1 w-full font-mono text-xs`} /></label></details>}
        {result?.error && <p role="alert" className="text-sm text-danger">{result.error}</p>}
        {result && !result.error && <div role="status" className="rounded-control bg-surface-sidebar px-3 py-3 text-sm text-text-primary">
          {result.created != null ? `${result.created} videos importados · ${result.skipped ?? 0} omitidos` : isPdf ? `${result.total ?? 0} videos detectados en el PDF` : `${result.valid ?? 0} de ${result.total ?? 0} filas listas para importar`}
          {result.rows && result.rows.length > 0 && <ul className="mt-1 space-y-0.5 text-xs text-text-secondary">{result.rows.slice(0, 5).map((row, index) => <li key={index} className="truncate">· {String(row.title ?? "Sin título")} ({String(row.platform || defaultPlatform || "sin plataforma")})</li>)}</ul>}
          {result.sample && result.sample.length > 0 && <p className="mt-1 truncate text-xs text-text-secondary">Ejemplo: {result.sample[0].title ?? "Sin título"}</p>}
        </div>}
      </div>
      <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-4"><button type="button" onClick={() => setShowImport(false)} className="min-h-11 rounded-control px-4 text-sm font-semibold text-text-secondary hover:bg-surface-sidebar">Cerrar</button><button type="button" disabled={busy || (!csv && !pdfBase64)} onClick={() => void (isPdf ? importPdf(true) : importCsv(true))} className="min-h-11 rounded-control border border-line px-4 text-sm font-semibold text-text-primary disabled:opacity-50">{isPdf ? (busy ? "Leyendo…" : "Extraer con IA") : "Vista previa"}</button><button type="button" disabled={busy || (!csv && !pdfBase64) || (!isPdf && !result?.valid) || (isPdf && !(result?.rows?.length))} onClick={() => void (isPdf ? importPdf(false) : importCsv(false))} className="min-h-11 rounded-control bg-action-primary px-4 text-sm font-semibold text-action-primary-foreground disabled:opacity-50">{busy ? "Procesando…" : "Importar"}</button></div>
    </div></div>}

    {showForm && <div className="fixed inset-0 z-50 flex items-center justify-center bg-brand-obsidian/35 p-4"><div ref={formRef} role="dialog" aria-modal="true" aria-labelledby="video-form-title" className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-surface bg-surface-elevated shadow-[0_8px_8px_rgba(11,11,24,0.10)]">
      <div className="flex items-center justify-between border-b border-line px-5 py-4"><div><h2 id="video-form-title" className="text-base font-semibold text-text-primary">{editing ? "Editar video" : "Agregar video"}</h2><p className="mt-0.5 text-sm text-text-secondary">Los campos de métricas son opcionales; rellénalos cuando tengas los resultados.</p></div><button type="button" onClick={() => setShowForm(false)} aria-label="Cerrar" className="flex size-11 items-center justify-center rounded-control text-text-secondary hover:bg-surface-sidebar lg:size-9"><HugeiconsIcon icon={Cancel01Icon} size={18} /></button></div>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5">
        <section>
          <p className="mb-3 text-xs font-semibold text-text-secondary">Video</p>
          <div className="space-y-4">
            <Field label="Título *"><input value={form.title} onChange={setField("title")} className={`${inputCls} w-full`} placeholder="Ej. 3 errores al grabar reels" /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Plataforma *">
                <select value={form.platform} onChange={setField("platform")} className={`${inputCls} w-full bg-surface-elevated`}>{PLATFORMS.map(p => <option key={p} value={p}>{p}</option>)}</select>
              </Field>
              <Field label="Fecha de publicación"><input type="date" value={form.publishedAt} onChange={setField("publishedAt")} className={`${inputCls} w-full`} /></Field>
            </div>
          </div>
        </section>
        <section>
          <p className="mb-3 text-xs font-semibold text-text-secondary">Vínculo al calendario</p>
          <div className="space-y-4">
            <Field label="Cliente / marca de contenido">
              <select value={form.contentClientId} onChange={event => setForm(prev => ({ ...prev, contentClientId: event.target.value, contentItemId: "" }))} className={`${inputCls} w-full bg-surface-elevated`}>
                <option value="">Sin vínculo</option>
                {options.clients.map(client => <option key={client.id} value={client.id}>{client.name}</option>)}
              </select>
            </Field>
            <Field label="Pieza del calendario">
              <select value={form.contentItemId} onChange={setField("contentItemId")} className={`${inputCls} w-full bg-surface-elevated`}>
                <option value="">Sin vínculo</option>
                {formItems.map(item => <option key={item.id} value={item.id}>{shortDate(item.date)} — {item.title}</option>)}
              </select>
            </Field>
            {linkedItem && <p className="rounded-control bg-surface-sidebar px-3 py-2 text-xs text-text-secondary">Vinculado a: <span className="font-medium text-text-primary">{linkedItem.title}</span>{linkedClient ? ` · ${linkedClient.name}` : ""} · {shortDate(linkedItem.date)}</p>}
          </div>
        </section>
        <section>
          <p className="mb-3 text-xs font-semibold text-text-secondary">Métricas</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Field label="Alcance"><input inputMode="numeric" value={form.reach} onChange={setField("reach")} className={`${inputCls} w-full`} /></Field>
            <Field label="Vistas"><input inputMode="numeric" value={form.views} onChange={setField("views")} className={`${inputCls} w-full`} /></Field>
            <Field label="Compartidos"><input inputMode="numeric" value={form.shares} onChange={setField("shares")} className={`${inputCls} w-full`} /></Field>
            <Field label="Guardados"><input inputMode="numeric" value={form.saves} onChange={setField("saves")} className={`${inputCls} w-full`} /></Field>
            <Field label="Comentarios"><input inputMode="numeric" value={form.comments} onChange={setField("comments")} className={`${inputCls} w-full`} /></Field>
            <Field label="Retención 3 s (%)"><input inputMode="decimal" value={form.retention3s} onChange={setField("retention3s")} className={`${inputCls} w-full`} /></Field>
          </div>
          <p aria-live="polite" className="mt-3 text-sm text-text-secondary">Interacción estimada: {liveEngagement == null ? <span>—</span> : <span className="font-semibold tabular-nums text-text-primary">{liveEngagement.toFixed(2)} %</span>} <span className="text-xs">(compartidos + guardados ÷ alcance)</span></p>
        </section>
        <section>
          <p className="mb-3 text-xs font-semibold text-text-secondary">Clasificación</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Field label="Tipo de hook"><input value={form.hookType} onChange={setField("hookType")} className={`${inputCls} w-full`} placeholder="Ej. pregunta" /></Field>
            <Field label="Formato"><input value={form.format} onChange={setField("format")} className={`${inputCls} w-full`} placeholder="Ej. talking head" /></Field>
            <Field label="Duración (s)"><input inputMode="numeric" value={form.durationSeconds} onChange={setField("durationSeconds")} className={`${inputCls} w-full`} /></Field>
            <Field label="Herramienta de IA"><input value={form.aiTool} onChange={setField("aiTool")} className={`${inputCls} w-full`} /></Field>
            <Field label="Puntaje predictor"><input inputMode="decimal" value={form.predictorScore} onChange={setField("predictorScore")} className={`${inputCls} w-full`} /></Field>
            <Field label="Leads generados"><input inputMode="numeric" value={form.leadsGenerated} onChange={setField("leadsGenerated")} className={`${inputCls} w-full`} /></Field>
          </div>
        </section>
        <section>
          <p className="mb-3 text-xs font-semibold text-text-secondary">Detalles</p>
          <div className="space-y-4">
            <Field label="Hook"><textarea value={form.hook} onChange={setField("hook")} rows={2} className={`${inputCls} w-full`} /></Field>
            <Field label="Prompt"><textarea value={form.prompt} onChange={setField("prompt")} rows={2} className={`${inputCls} w-full`} /></Field>
            <Field label="Notas"><textarea value={form.notes} onChange={setField("notes")} rows={2} className={`${inputCls} w-full`} /></Field>
          </div>
        </section>
        {result?.error && <p role="alert" className="text-sm text-danger">{result.error}</p>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-4">
        <div>{editing && (confirmingSingleDelete
          ? <button type="button" disabled={deleting} onClick={() => void deleteVideos([editing.id])} className="crm-press min-h-11 rounded-control bg-danger px-4 text-sm font-semibold text-white disabled:opacity-50">{deleting ? "Eliminando…" : "Confirmar eliminación"}</button>
          : <button type="button" onClick={() => setConfirmingSingleDelete(true)} className="min-h-11 rounded-control px-4 text-sm font-semibold text-danger hover:bg-danger-soft">Eliminar video</button>)}</div>
        <div className="flex flex-wrap gap-2"><button type="button" onClick={() => setShowForm(false)} className="min-h-11 rounded-control px-4 text-sm font-semibold text-text-secondary hover:bg-surface-sidebar">Cancelar</button><button type="button" disabled={saving || !form.title.trim() || !form.platform.trim()} onClick={() => void saveForm()} className="min-h-11 rounded-control bg-action-primary px-4 text-sm font-semibold text-action-primary-foreground disabled:opacity-50">{saving ? "Guardando…" : editing ? "Guardar cambios" : "Agregar video"}</button></div>
      </div>
    </div></div>}

    {showCalendar && <div className="fixed inset-0 z-50 flex items-center justify-center bg-brand-obsidian/35 p-4"><div ref={calendarRef} role="dialog" aria-modal="true" aria-labelledby="video-calendar-title" className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-surface bg-surface-elevated shadow-[0_8px_8px_rgba(11,11,24,0.10)]">
      <div className="flex items-center justify-between border-b border-line px-5 py-4"><div><h2 id="video-calendar-title" className="text-base font-semibold text-text-primary">Desde el calendario</h2><p className="mt-0.5 text-sm text-text-secondary">Piezas video/reel programadas en /contenido/general que aún no tienen video registrado.</p></div><button type="button" onClick={() => setShowCalendar(false)} aria-label="Cerrar" className="flex size-11 items-center justify-center rounded-control text-text-secondary hover:bg-surface-sidebar lg:size-9"><HugeiconsIcon icon={Cancel01Icon} size={18} /></button></div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
        {calendarBusy && candidates.length === 0 ? <Skeleton shape="rows" count={4} label="Cargando piezas" /> : candidates.length === 0 ? <EmptyState title="Todo el calendario ya está registrado" body="No hay piezas video/reel pendientes de dar de alta." /> : (
          <ul className="divide-y divide-line">
            {candidates.map(item => <li key={item.id}><label className="flex cursor-pointer items-start gap-3 py-2.5">
              <input type="checkbox" checked={selected.has(item.id)} onChange={event => setSelected(prev => { const next = new Set(prev); if (event.target.checked) next.add(item.id); else next.delete(item.id); return next; })} className="mt-1 size-4 accent-[#3545D6]" />
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-text-primary">{item.title}</span><span className="mt-0.5 block text-xs text-text-secondary">{item.client.name} · {item.type} · {dateOf(item.date)}</span></span>
            </label></li>)}
          </ul>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-4">
        <span className="text-sm text-text-secondary">{selected.size} seleccionada{selected.size === 1 ? "" : "s"}</span>
        <div className="flex gap-2"><button type="button" onClick={() => setShowCalendar(false)} className="min-h-11 rounded-control px-4 text-sm font-semibold text-text-secondary hover:bg-surface-sidebar">Cerrar</button><button type="button" disabled={calendarBusy || selected.size === 0} onClick={() => void createFromCalendar()} className="min-h-11 rounded-control bg-action-primary px-4 text-sm font-semibold text-action-primary-foreground disabled:opacity-50">{calendarBusy ? "Registrando…" : "Registrar videos"}</button></div>
      </div>
    </div></div>}
  </main>;
}

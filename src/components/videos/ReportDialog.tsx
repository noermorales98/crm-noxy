"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { AiMagicIcon, Cancel01Icon, Delete02Icon, Link01Icon, Upload01Icon } from "@hugeicons/core-free-icons";
import { useDialog } from "@/src/components/ui";
import { bestAndWorst, change, groupBy, timeline, totals, type DashVideo, type Range } from "@/src/lib/video-dashboard";
import { BRANDING_KEY, CLIENT_ICONS, clientLogoKey, initials, isImageLink, isLogo, PALETTES, parseBranding, parseClientMark, patternHex, textOn, type AgencyLogoMode, type Branding, type ClientMark } from "@/src/lib/report-branding";
import { agencyLogoOnColor, BG_PATTERNS, COVER_TEMPLATES, coverOps, patternOps, type CoverTemplate, type Op } from "@/src/lib/report-cover";
import { noxyIsotipoSvg, parseNoxyIsotipo } from "@/src/lib/noxy-isotipo";
import { buildVideoReportPdf, compact, reportFileName, type PdfImage } from "@/src/lib/video-report-pdf";
import { fallbackReport, type AiReport } from "@/src/lib/video-ai";
import { mediaTypeLabel, NETWORK_LABEL } from "@/src/lib/social/ui-rules";
import { coverForPdf, fileToLogo, logoForPdf, markPng, svgToPng, urlToLogo } from "./report-images";
import { ICON_DATA, iconSvg } from "./client-icons";
import { CoverPreview } from "./CoverPreview";
import { platformColor } from "./charts";

export type ReportVideo = DashVideo & { social?: { metricId?: string } | null };
type TypeRow = { network: string; mediaType: string; posts: number; views: number | null };

const read = (key: string) => { try { return window.localStorage.getItem(key); } catch { return null; } };
const write = (key: string, value: string | null) => {
  try { if (value == null) window.localStorage.removeItem(key); else window.localStorage.setItem(key, value); return true; } catch { return false; }
};
const shortDate = (iso: string | null) => iso ? new Intl.DateTimeFormat("es-MX", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/Cancun" }).format(new Date(iso)) : "";
const pctText = (n: number | null) => (n == null ? "—" : `${n.toLocaleString("es-MX", { maximumFractionDigits: 1 })} %`);
const deltaNote = (d: number | null) => (d == null ? undefined : `${d >= 0 ? "+" : "−"}${Math.abs(Math.round(d))} % vs. periodo anterior`);

/** Logo de tu empresa listo para el PDF. «noxy» = el configurado en Cotizaciones (el isotipo, con el color elegido); si no hay, el isotipo. */
async function agencyImage(mode: AgencyLogoMode, custom: string | null, color: string, quoteLogo: string | null): Promise<PdfImage | null> {
  if (mode === "none") return null;
  if (mode === "custom") return logoForPdf(custom);
  if (quoteLogo && !parseNoxyIsotipo(quoteLogo)) {
    try { return await logoForPdf(await urlToLogo(quoteLogo)); } catch { /* imagen no disponible: se usa el isotipo */ }
  }
  return svgToPng(noxyIsotipoSvg(color), 528, 396);
}

/** Marca del cliente: su imagen, o un círculo del color de acento con su icono o sus iniciales. */
async function clientImage(mark: ClientMark, name: string, accent: string): Promise<PdfImage | null> {
  if (mark.mode === "image") return logoForPdf(mark.image);
  const fg = textOn(accent);
  const svg = mark.mode === "icon" ? iconSvg(mark.icon, fg) : null;
  return markPng(svg ? { iconSvg: svg } : { initials: initials(name) }, accent, fg);
}

function Label({ children, className = "mb-2" }: { children: React.ReactNode; className?: string }) {
  return <p className={`text-xs font-semibold uppercase tracking-wide text-text-secondary ${className}`}>{children}</p>;
}

function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: readonly (readonly [T, string])[]; label: string }) {
  return (
    <div role="group" aria-label={label} className="grid rounded-control bg-surface-app p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map(([id, name]) => (
        <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}
          className={`h-8 truncate rounded-[6px] px-2 text-xs font-semibold transition-colors ${value === id ? "bg-surface-elevated text-text-primary shadow-[0_1px_2px_rgba(11,11,24,0.08)]" : "text-text-secondary hover:text-text-primary"}`}>
          {name}
        </button>
      ))}
    </div>
  );
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex items-center gap-2 text-xs text-text-secondary">
      <input type="color" value={value} onChange={e => onChange(e.target.value.toUpperCase())} className="size-8 cursor-pointer rounded-full border border-line bg-transparent p-0.5" />
      <span><span className="block text-text-primary">{label}</span><span className="font-mono">{value}</span></span>
    </label>
  );
}

/** Muestra del gráfico de fondo (esquina superior derecha de la portada, donde más se ve). */
function PatternTile({ ops }: { ops: Op[] }) {
  return (
    <svg viewBox="60 0 150 150" className="block h-full w-full" aria-hidden>
      {ops.map((o, i) => o.k === "circle" ? <circle key={i} cx={o.cx} cy={o.cy} r={o.r} fill={o.fill ?? "none"} stroke={o.stroke} strokeWidth={o.width ? o.width * 2 : undefined} opacity={o.opacity} />
        : o.k === "poly" ? <polygon key={i} points={o.pts.map(p => p.join(",")).join(" ")} fill={o.fill} opacity={o.opacity} />
        : o.k === "line" ? <line key={i} x1={o.x1} y1={o.y1} x2={o.x2} y2={o.y2} stroke={o.stroke} strokeWidth={o.width * 2} opacity={o.opacity} />
        : o.k === "rect" ? <rect key={i} x={o.x} y={o.y} width={o.w} height={o.h} rx={o.r} fill={o.fill} opacity={o.opacity} /> : null)}
    </svg>
  );
}

function LogoPicker({ label, value, onChange, fallback }: { label: string; value: string | null; onChange: (v: string | null) => void; fallback: string }) {
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  return (
    <div>
      {label && <p className="mb-1.5 text-xs font-semibold text-text-secondary">{label}</p>}
      <div className="flex items-center gap-3">
        <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-control border border-line bg-surface-app">
          {/* eslint-disable-next-line @next/next/no-img-element -- data URL local */}
          {value ? <img src={value} alt="" className="max-h-full max-w-full object-contain" /> : <span className="text-xs text-text-secondary">{fallback}</span>}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => input.current?.click()} className="crm-press inline-flex h-9 items-center gap-1.5 rounded-control border border-line px-3 text-xs font-semibold text-text-primary hover:bg-surface-sidebar"><HugeiconsIcon icon={Upload01Icon} size={14} />{value ? "Cambiar" : "Subir logo"}</button>
          {value && <button type="button" onClick={() => onChange(null)} className="inline-flex h-9 items-center gap-1.5 rounded-control px-2.5 text-xs font-semibold text-danger hover:bg-danger-soft"><HugeiconsIcon icon={Delete02Icon} size={14} />Quitar</button>}
        </div>
        <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={async e => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          setError(null);
          try {
            const logo = await fileToLogo(file);
            if (!isLogo(logo)) throw new Error("El logo es demasiado grande. Prueba con una imagen más simple.");
            onChange(logo);
          } catch (err) { setError(err instanceof Error ? err.message : "No se pudo leer la imagen."); }
        }} />
      </div>
      {error && <p role="alert" className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  );
}

/** Personalizar y descargar el reporte PDF para el cliente. La marca se recuerda en este navegador; el logo del cliente, por cliente. */
function ClientLink({ onPick }: { onPick: (logo: string) => void }) {
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function use() {
    if (!isImageLink(url)) { setError("Pega un enlace que empiece por https://"); return; }
    setBusy(true); setError(null);
    try {
      const logo = await urlToLogo(url);
      if (!isLogo(logo)) throw new Error("El logo es demasiado grande. Prueba con una imagen más simple.");
      onPick(logo); setUrl("");
    } catch (err) { setError(err instanceof Error ? err.message : "No se pudo abrir esa imagen."); }
    setBusy(false);
  }
  return (
    <div className="mt-2">
      <div className="flex gap-2">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Enlace de la imagen del logo</span>
          <HugeiconsIcon icon={Link01Icon} size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-text-secondary" />
          <input value={url} onChange={e => setUrl(e.target.value)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); void use(); } }} placeholder="https://… enlace directo a la imagen" className="h-9 w-full rounded-control border border-line bg-surface-elevated pl-8 pr-3 text-sm text-text-primary outline-none focus:border-action-primary" />
        </label>
        <button type="button" onClick={() => void use()} disabled={busy || !url.trim()} className="crm-press h-9 shrink-0 rounded-control border border-line px-3 text-xs font-semibold text-text-primary hover:bg-surface-sidebar disabled:opacity-50">{busy ? "Cargando…" : "Usar enlace"}</button>
      </div>
      {error && <p role="alert" className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  );
}

export function ReportDialog({ onClose, clientId, clientName, periodLabel, current, previous, range, socialReportQuery, ai, aiBusy, aiError, onGenerateAi }: {
  onClose: () => void;
  clientId: string | null;
  clientName: string;
  periodLabel: string;
  current: ReportVideo[];
  previous: ReportVideo[];
  range: Range;
  /** Parámetros del reporte de redes (tipos de publicación) para este cliente y periodo; null si no aplica. */
  socialReportQuery: string | null;
  ai: AiReport | null;
  aiBusy: boolean;
  aiError: string | null;
  onGenerateAi: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useDialog(ref, true, onClose);
  const [branding, setBranding] = useState<Branding>(() => parseBranding(read(BRANDING_KEY)));
  const [mark, setMark] = useState<ClientMark>(() => parseClientMark(clientId ? read(clientLogoKey(clientId)) : null));
  const [markTab, setMarkTab] = useState<ClientMark["mode"]>(mark.mode);
  const [quoteLogo, setQuoteLogo] = useState<string | null>(null);
  const [imgs, setImgs] = useState<{ agency: PdfImage | null; client: PdfImage | null }>({ agency: null, client: null });
  const [generatedAt] = useState(() => new Date());
  const [tab, setTab] = useState<"diseno" | "logos" | "contenido">("diseno");
  const [customColors, setCustomColors] = useState(false);
  const fallback = useMemo(() => fallbackReport(current), [current]);
  const [summary, setSummary] = useState((ai ?? fallback).summary);
  const [ideas, setIdeas] = useState((ai ?? fallback).ideas.join("\n"));
  const [sections, setSections] = useState({ summary: true, ideas: true, top: true });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [types, setTypes] = useState<TypeRow[]>([]);

  // Cuando llega la IA, sus textos sustituyen a los de las reglas (se pueden seguir editando).
  const [aiSeen, setAiSeen] = useState(ai);
  if (ai && ai !== aiSeen) { setAiSeen(ai); setSummary(ai.summary); setIdeas(ai.ideas.join("\n")); }

  useEffect(() => {
    if (!socialReportQuery || !clientId) return;
    let off = false;
    fetch(`/api/social/metrics/report?clientId=${encodeURIComponent(clientId)}&${socialReportQuery}`)
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (!off && d && Array.isArray(d.byType)) setTypes(d.byType); })
      .catch(() => undefined);
    return () => { off = true; };
  }, [clientId, socialReportQuery]);

  function saveBranding(next: Branding) {
    setBranding(next);
    if (!write(BRANDING_KEY, JSON.stringify(next))) setNotice("No se pudo guardar la marca en este navegador; se usará solo ahora.");
  }
  function saveMark(m: ClientMark) {
    setMark(m);
    if (clientId && !write(clientLogoKey(clientId), m.mode === "initials" ? null : JSON.stringify(m))) setNotice("No se pudo guardar la marca del cliente en este navegador; se usará solo ahora.");
  }

  // El logo que ya configuraste en Cotizaciones (el isotipo de Noxy, o el que tengas).
  useEffect(() => {
    let off = false;
    fetch("/api/quote-settings").then(r => (r.ok ? r.json() : null)).then(d => { if (!off && typeof d?.logoUrl === "string") setQuoteLogo(d.logoUrl); }).catch(() => undefined);
    return () => { off = true; };
  }, []);

  const onColor = agencyLogoOnColor(branding.template);
  const noxyColor = branding.noxyColor === "auto" ? (onColor ? textOn(branding.primary) : branding.primary) : branding.noxyColor;
  const { agencyLogoMode, agencyLogo, accent } = branding;
  useEffect(() => {
    let off = false;
    Promise.all([agencyImage(agencyLogoMode, agencyLogo, noxyColor, quoteLogo), clientImage(mark, clientName, accent)])
      .then(([agency, client]) => { if (!off) setImgs({ agency, client }); })
      .catch(() => undefined);
    return () => { off = true; };
  }, [agencyLogoMode, agencyLogo, noxyColor, quoteLogo, mark, clientName, accent]);

  const kpis = useMemo(() => {
    const t = totals(current);
    const p = totals(previous);
    const compare = range.from != null && previous.length > 0;
    return [
      { label: "Videos publicados", value: t.count.toLocaleString("es-MX"), note: compare ? deltaNote(change(t.count, p.count)) : undefined },
      { label: "Vistas", value: compact(t.views), note: compare ? deltaNote(change(t.views, p.views)) : undefined },
      { label: "Personas alcanzadas", value: compact(t.reach), note: compare ? deltaNote(change(t.reach, p.reach)) : undefined },
      { label: "Tasa de interacción", value: pctText(t.engagementPct) },
    ];
  }, [current, previous, range]);

  const opsFor = (template: CoverTemplate) => coverOps({
    template, pattern: branding.pattern, patternColor: patternHex(branding), patternOpacity: branding.patternOpacity,
    primary: branding.primary, accent: branding.accent, ink: branding.ink, onPrimary: textOn(branding.primary),
    agencyName: branding.agencyName, showAgencyLogo: !!imgs.agency, clientName, periodLabel,
    dateLabel: generatedAt.toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" }),
    kpis: kpis.map(k => ({ label: k.label, value: k.value })),
  });

  async function download() {
    setBusy(true);
    setError(null);
    try {
      const ranked = bestAndWorst(current).best;
      const topList = (ranked.length >= 3 ? ranked : [...current].sort((a, b) => (b.views ?? 0) - (a.views ?? 0))).slice(0, 6) as ReportVideo[];
      const [agencyImg, clientImg, covers] = await Promise.all([
        agencyImage(agencyLogoMode, agencyLogo, noxyColor, quoteLogo),
        clientImage(mark, clientName, accent),
        sections.top ? Promise.all(topList.map(v => coverForPdf(v.social?.metricId))) : Promise.resolve([]),
      ]);
      const doc = await buildVideoReportPdf({
        branding, agencyLogo: agencyImg, clientLogo: clientImg, clientName, periodLabel, generatedAt,
        kpis,
        summary, ideas: ideas.split("\n").map(s => s.trim()).filter(Boolean).slice(0, 6),
        timeline: timeline(current, range).map(x => ({ label: x.label, views: x.views })),
        platforms: groupBy(current, v => v.platform).filter(g => g.views > 0).sort((a, b) => b.views - a.views).map(g => ({ label: g.key, value: g.views, color: platformColor(g.key) })),
        types: types.filter(r => r.posts > 0).map(r => ({ label: mediaTypeLabel(r.mediaType), network: NETWORK_LABEL[r.network] ?? r.network, posts: r.posts, avg: r.views == null ? null : Math.round(r.views / r.posts) })).sort((a, b) => (b.avg ?? -1) - (a.avg ?? -1)),
        top: topList.map((v, i) => ({ title: v.title, platform: v.platform, date: shortDate(v.publishedAt), views: v.views == null ? "—" : compact(v.views), engagement: pctText(v.engagementPct), color: platformColor(v.platform), image: covers[i] ?? null })),
        sections,
      });
      doc.save(reportFileName(clientName, new Date()));
    } catch {
      setError("No se pudo generar el PDF. Inténtalo de nuevo.");
    }
    setBusy(false);
  }

  const field = "w-full rounded-control border border-line bg-surface-elevated px-3 py-2 text-sm text-text-primary outline-none focus:border-action-primary";
  const pages = [sections.summary && "resumen", sections.top && "publicaciones destacadas", sections.ideas && "ideas"].filter(Boolean) as string[];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-brand-obsidian/35 p-0 sm:p-4">
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby="report-title" className="flex h-full max-h-[100dvh] w-full max-w-5xl flex-col overflow-hidden bg-surface-elevated shadow-[0_8px_8px_rgba(11,11,24,0.10)] sm:h-[min(46rem,92dvh)] sm:rounded-surface">
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <div className="min-w-0">
            <h2 id="report-title" className="truncate text-base font-semibold text-text-primary">Reporte PDF · {clientName}</h2>
            <p className="text-xs text-text-secondary first-letter:uppercase">{periodLabel} · {current.length} videos</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="flex size-9 shrink-0 items-center justify-center rounded-control text-text-secondary hover:bg-surface-sidebar"><HugeiconsIcon icon={Cancel01Icon} size={18} /></button>
        </header>

        <div className="grid min-h-0 flex-1 grid-rows-[auto_minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_25rem] lg:grid-rows-1">
          {/* Vista previa: lo que se ve aquí es lo que se descarga */}
          <section aria-label="Vista previa" className="flex items-center justify-center border-b border-line bg-surface-app px-5 py-4 lg:border-b-0 lg:border-r lg:py-6">
            <div className="flex w-full flex-col items-center">
              <CoverPreview ops={opsFor(branding.template)} agency={imgs.agency} client={imgs.client} clientName={clientName} accent={branding.accent} label="Vista previa de la portada del PDF"
                className="w-28 rounded-[3px] shadow-[0_8px_8px_rgba(11,11,24,0.10)] ring-1 ring-black/5 sm:w-36 lg:w-full lg:max-w-[19rem]" />
              <p className="mt-3 hidden text-center text-xs text-text-secondary lg:block">
                Portada · cifras y gráficos{pages.length ? ` · ${pages.join(" · ")}` : ""} · glosario
              </p>
            </div>
          </section>

          {/* Ajustes */}
          <div className="flex min-h-0 flex-col">
            <div role="tablist" aria-label="Ajustes del reporte" className="flex gap-1 border-b border-line px-4 pt-2">
              {([["diseno", "Diseño"], ["logos", "Logos"], ["contenido", "Contenido"]] as const).map(([id, name]) => (
                <button key={id} id={`tab-${id}`} role="tab" type="button" aria-selected={tab === id} aria-controls={`panel-${id}`} onClick={() => setTab(id)}
                  className={`-mb-px border-b-2 px-3 py-2.5 text-sm font-semibold transition-colors ${tab === id ? "border-action-primary text-text-primary" : "border-transparent text-text-secondary hover:text-text-primary"}`}>
                  {name}
                </button>
              ))}
            </div>

            <div id={`panel-${tab}`} role="tabpanel" aria-labelledby={`tab-${tab}`} className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-5">
              {tab === "diseno" && (<>
                <div>
                  <Label>Portada</Label>
                  <div className="grid grid-cols-4 gap-2">
                    {COVER_TEMPLATES.map(t => {
                      const active = branding.template === t.id;
                      return (
                        <button key={t.id} type="button" aria-pressed={active} title={t.hint} onClick={() => saveBranding({ ...branding, template: t.id })} className="group text-center">
                          <CoverPreview ops={opsFor(t.id)} agency={imgs.agency} client={imgs.client} clientName={clientName} accent={branding.accent} label={`Plantilla ${t.name}`}
                            className={`w-full rounded-[3px] ring-offset-2 transition ${active ? "ring-2 ring-action-primary" : "ring-1 ring-line group-hover:ring-text-secondary"}`} />
                          <span className={`mt-1.5 block truncate text-xs ${active ? "font-semibold text-text-primary" : "text-text-secondary"}`}>{t.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <Label>Colores</Label>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {PALETTES.map(p => {
                      const active = branding.paletteId === p.id;
                      return (
                        <button key={p.id} type="button" title={p.name} aria-label={`Paleta ${p.name}`} aria-pressed={active} onClick={() => saveBranding({ ...branding, paletteId: p.id, primary: p.primary, accent: p.accent, ink: p.ink })}
                          className={`size-9 overflow-hidden rounded-full ring-offset-2 transition ${active ? "ring-2 ring-action-primary" : "ring-1 ring-line hover:ring-text-secondary"}`}
                          style={{ background: `linear-gradient(135deg, ${p.primary} 0 55%, ${p.accent} 55% 100%)` }} />
                      );
                    })}
                    <button type="button" aria-expanded={customColors} onClick={() => setCustomColors(v => !v)}
                      className={`h-9 rounded-full px-3 text-xs font-semibold transition-colors ${branding.paletteId === "custom" || customColors ? "bg-nav-active text-text-primary" : "text-text-secondary hover:bg-surface-app"}`}>
                      Personalizar
                    </button>
                  </div>
                  {customColors && (
                    <div className="mt-3 flex gap-4">
                      <ColorField label="Principal" value={branding.primary} onChange={v => saveBranding({ ...branding, paletteId: "custom", primary: v })} />
                      <ColorField label="Acento" value={branding.accent} onChange={v => saveBranding({ ...branding, paletteId: "custom", accent: v })} />
                    </div>
                  )}
                </div>

                <div>
                  <Label>Fondo</Label>
                  <div className="grid grid-cols-7 gap-1.5">
                    {BG_PATTERNS.map(p => {
                      const active = branding.pattern === p.id;
                      return (
                        <button key={p.id} type="button" title={p.name} aria-label={p.name} aria-pressed={active} onClick={() => saveBranding({ ...branding, pattern: p.id })}
                          className={`aspect-square overflow-hidden rounded-control bg-white ring-offset-1 transition ${active ? "ring-2 ring-action-primary" : "ring-1 ring-line hover:ring-text-secondary"}`}>
                          {p.id === "ninguno"
                            ? <span className="flex h-full items-center justify-center text-xs text-text-secondary">—</span>
                            : <PatternTile ops={patternOps(p.id, patternHex(branding), Math.max(0.35, branding.patternOpacity))} />}
                        </button>
                      );
                    })}
                  </div>
                  {branding.pattern !== "ninguno" && (
                    <div className="mt-3 flex items-center gap-3">
                      <div className="flex shrink-0 gap-1.5" role="group" aria-label="Color del fondo">
                        {([["primary", "Principal", branding.primary], ["accent", "Acento", branding.accent]] as const).map(([id, name, hex]) => (
                          <button key={id} type="button" title={name} aria-label={`Color ${name}`} aria-pressed={branding.patternColor === id} onClick={() => saveBranding({ ...branding, patternColor: id })}
                            className={`size-7 rounded-full ring-offset-2 ${branding.patternColor === id ? "ring-2 ring-action-primary" : "ring-1 ring-line"}`} style={{ background: hex }} />
                        ))}
                      </div>
                      <label className="flex min-w-0 flex-1 items-center gap-2 text-xs text-text-secondary">
                        <span className="sr-only">Intensidad del fondo</span>
                        <input type="range" min={0} max={60} step={1} value={Math.round(branding.patternOpacity * 100)} onChange={e => saveBranding({ ...branding, patternOpacity: Number(e.target.value) / 100 })} className="min-w-0 flex-1 accent-[#3545D6]" />
                        <span className="w-9 text-right tabular-nums text-text-primary">{Math.round(branding.patternOpacity * 100)} %</span>
                      </label>
                    </div>
                  )}
                </div>
              </>)}

              {tab === "logos" && (<>
                <div>
                  <Label>Tu empresa</Label>
                  <Segmented value={branding.agencyLogoMode} onChange={v => saveBranding({ ...branding, agencyLogoMode: v })} label="Logo de tu empresa"
                    options={[["noxy", "Logo de Noxy"], ["custom", "Otro logo"], ["none", "Solo nombre"]]} />
                  <div className="mt-3 space-y-3">
                    {branding.agencyLogoMode === "noxy" && (!quoteLogo || parseNoxyIsotipo(quoteLogo)) && (
                      <div className="flex items-center gap-2" role="group" aria-label="Color del logo">
                        <span className="mr-1 text-xs text-text-secondary">Color</span>
                        <button type="button" aria-pressed={branding.noxyColor === "auto"} onClick={() => saveBranding({ ...branding, noxyColor: "auto" })}
                          className={`h-7 rounded-full px-2.5 text-xs font-semibold ${branding.noxyColor === "auto" ? "bg-nav-active text-text-primary" : "text-text-secondary hover:bg-surface-app"}`}>Automático</button>
                        {[branding.primary, branding.ink, "#FFFFFF"].map(hex => (
                          <button key={hex} type="button" aria-label={`Color ${hex}`} aria-pressed={branding.noxyColor === hex} onClick={() => saveBranding({ ...branding, noxyColor: hex })}
                            className={`size-7 rounded-full ring-offset-2 ${branding.noxyColor === hex ? "ring-2 ring-action-primary" : "ring-1 ring-line"}`} style={{ background: hex }} />
                        ))}
                      </div>
                    )}
                    {branding.agencyLogoMode === "custom" && <LogoPicker label="" value={branding.agencyLogo} onChange={v => saveBranding({ ...branding, agencyLogo: v })} fallback="—" />}
                    <label className="block"><span className="text-xs text-text-secondary">Nombre</span><input value={branding.agencyName} maxLength={60} onChange={e => saveBranding({ ...branding, agencyName: e.target.value })} className={`${field} mt-1`} /></label>
                  </div>
                </div>

                <div className="border-t border-line pt-5">
                  <Label>{clientName}</Label>
                  <Segmented value={markTab} onChange={id => { setMarkTab(id); if (id === "initials") saveMark({ mode: "initials" }); }} label="Marca del cliente"
                    options={[["initials", "Iniciales"], ["icon", "Icono"], ["image", "Logo"]]} />
                  <div className="mt-3">
                    {markTab === "initials" && <p className="text-xs text-text-secondary">Un círculo con «{initials(clientName)}» en tu color de acento.</p>}
                    {markTab === "icon" && (
                      <div className="grid grid-cols-7 gap-1.5" role="group" aria-label="Elige un icono">
                        {CLIENT_ICONS.map(i => {
                          const active = mark.mode === "icon" && mark.icon === i.id;
                          return (
                            <button key={i.id} type="button" title={i.name} aria-label={i.name} aria-pressed={active} onClick={() => saveMark({ mode: "icon", icon: i.id })}
                              className={`flex aspect-square items-center justify-center rounded-full transition-colors ${active ? "" : "text-text-secondary hover:bg-surface-app hover:text-text-primary"}`}
                              style={active ? { background: branding.accent, color: textOn(branding.accent) } : undefined}>
                              <HugeiconsIcon icon={ICON_DATA[i.id] as unknown as typeof Link01Icon} size={18} />
                            </button>
                          );
                        })}
                      </div>
                    )}
                    {markTab === "image" && (
                      <div className="space-y-3">
                        <LogoPicker label="" value={mark.mode === "image" ? mark.image : null} onChange={v => saveMark(v ? { mode: "image", image: v } : { mode: "initials" })} fallback={initials(clientName)} />
                        <ClientLink onPick={logo => saveMark({ mode: "image", image: logo })} />
                      </div>
                    )}
                  </div>
                </div>
              </>)}

              {tab === "contenido" && (<>
                <div>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <Label className="mb-0">Resumen para el cliente</Label>
                    <button type="button" onClick={onGenerateAi} disabled={aiBusy} className="crm-press inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-action-primary hover:bg-nav-active disabled:opacity-50">
                      <HugeiconsIcon icon={AiMagicIcon} size={14} />{aiBusy ? "Escribiendo…" : ai ? "Reescribir con IA" : "Escribir con IA"}
                    </button>
                  </div>
                  {aiError && <p role="alert" className="mb-1 text-xs text-danger">{aiError}</p>}
                  <textarea value={summary} onChange={e => setSummary(e.target.value)} rows={4} className={field} aria-label="Resumen para el cliente" />
                </div>
                <div>
                  <Label>Ideas <span className="font-normal normal-case tracking-normal text-text-secondary">· una por línea</span></Label>
                  <textarea value={ideas} onChange={e => setIdeas(e.target.value)} rows={5} className={field} aria-label="Ideas, una por línea" />
                </div>
                <div>
                  <Label>Páginas</Label>
                  <ul className="divide-y divide-line rounded-control border border-line">
                    <li className="flex items-center justify-between px-3 py-2.5 text-sm text-text-secondary">Portada, cifras, gráficos y glosario<span className="text-xs">Siempre</span></li>
                    {([["summary", "Resumen"], ["top", "Publicaciones destacadas"], ["ideas", "Ideas para el próximo periodo"]] as const).map(([k, l]) => (
                      <li key={k}>
                        <label className="flex cursor-pointer items-center justify-between px-3 py-2.5 text-sm text-text-primary">
                          {l}
                          <input type="checkbox" role="switch" checked={sections[k]} onChange={e => setSections(s => ({ ...s, [k]: e.target.checked }))} className="peer sr-only" />
                          <span aria-hidden className="relative h-5 w-9 rounded-full bg-line transition-colors after:absolute after:left-0.5 after:top-0.5 after:size-4 after:rounded-full after:bg-white after:transition-transform peer-checked:bg-action-primary peer-checked:after:translate-x-4 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-action-primary" />
                        </label>
                      </li>
                    ))}
                  </ul>
                </div>
              </>)}
            </div>
          </div>
        </div>

        <footer className="flex items-center justify-between gap-3 border-t border-line px-5 py-3">
          <p role="status" className="min-w-0 truncate text-xs text-text-secondary">{error ? <span className="text-danger">{error}</span> : notice ?? "Tu diseño se recuerda en este navegador."}</p>
          <div className="flex shrink-0 gap-2">
            <button type="button" onClick={onClose} className="min-h-10 rounded-control px-4 text-sm font-semibold text-text-secondary hover:bg-surface-sidebar">Cancelar</button>
            <button type="button" onClick={() => void download()} disabled={busy || current.length === 0} className="crm-press min-h-10 rounded-control bg-action-primary px-5 text-sm font-semibold text-action-primary-foreground hover:bg-action-secondary disabled:opacity-50">{busy ? "Preparando…" : "Descargar PDF"}</button>
          </div>
        </footer>
      </div>
    </div>
  );
}

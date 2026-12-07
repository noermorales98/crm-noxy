"use client";

import { useMemo, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowDown01Icon, ArrowUp01Icon, Download04Icon, LinkSquare02Icon, PencilEdit02Icon, Search01Icon } from "@hugeicons/core-free-icons";
import { EmptyState } from "@/src/components/ui";
import { sortVideos, totals, type DashVideo, type SortDir, type SortKey } from "@/src/lib/video-dashboard";
import { platformColor } from "./charts";

export type SheetVideo = DashVideo & { social?: { permalink: string | null; auto: boolean } | null };

const nf = new Intl.NumberFormat("es-MX");
const num = (n: number | null) => (n == null ? "" : nf.format(n));
const pct = (n: number | null) => (n == null ? "" : `${n.toFixed(2)} %`);
const date = (iso: string | null) => iso ? new Intl.DateTimeFormat("es-MX", { day: "2-digit", month: "2-digit", year: "2-digit", timeZone: "UTC" }).format(new Date(iso)) : "";

type Col = { key: SortKey | "hookType" | "format" | "durationSeconds"; label: string; hint: string; numeric?: boolean; width: string };
const COLS: Col[] = [
  { key: "publishedAt", label: "Fecha", hint: "Día de publicación", width: "w-[84px]" },
  { key: "kind", label: "Tipo", hint: "Reel, video, foto, carrusel, historia…", width: "w-[104px]" },
  { key: "platform", label: "Plataforma", hint: "Red social donde se publicó", width: "w-[120px]" },
  { key: "reach", label: "Alcance", hint: "Personas distintas que lo vieron", numeric: true, width: "w-[92px]" },
  { key: "views", label: "Vistas", hint: "Veces que se reprodujo", numeric: true, width: "w-[128px]" },
  { key: "likes", label: "Me gusta", hint: "Me gusta recibidos (solo en redes medidas por el CRM)", numeric: true, width: "w-[88px]" },
  { key: "shares", label: "Compartidos", hint: "Veces que alguien lo envió a otra persona", numeric: true, width: "w-[100px]" },
  { key: "saves", label: "Guardados", hint: "Veces que alguien lo guardó para verlo después", numeric: true, width: "w-[92px]" },
  { key: "comments", label: "Comentarios", hint: "Comentarios recibidos", numeric: true, width: "w-[100px]" },
  { key: "engagementPct", label: "Interacción", hint: "De cada 100 personas alcanzadas, cuántas compartieron o guardaron", numeric: true, width: "w-[100px]" },
  { key: "hookType", label: "Gancho", hint: "Cómo empieza la publicación", width: "w-[120px]" },
  { key: "format", label: "Formato", hint: "Estilo: tutorial, testimonio, detrás de cámaras…", width: "w-[120px]" },
  { key: "durationSeconds", label: "Duración", hint: "Segundos (solo videos)", numeric: true, width: "w-[80px]" },
];
const SORTABLE = new Set<string>(["title", "publishedAt", "kind", "platform", "reach", "views", "likes", "shares", "saves", "comments", "engagementPct"]);

const TH = "sticky top-0 z-10 h-8 border-b border-r border-line bg-surface-app px-2 text-xs font-medium text-text-secondary-strong whitespace-nowrap";

function SortHead({ k, label, hint, numeric, className = "", sort, onSort }: { k: string; label: string; hint: string; numeric?: boolean; className?: string; sort: { key: SortKey; dir: SortDir }; onSort: (key: SortKey) => void }) {
  const sortable = SORTABLE.has(k);
  const active = sort.key === k;
  const ariaSort = active ? (sort.dir === "asc" ? "ascending" : "descending") : "none";
  return (
    <th scope="col" aria-sort={sortable ? ariaSort : undefined} title={hint} className={`${TH} ${numeric ? "text-right" : "text-left"} ${className}`}>
      {sortable ? (
        <button type="button" onClick={() => onSort(k as SortKey)} className={`inline-flex w-full items-center gap-1 rounded-sm hover:text-text-primary focus-visible:outline-2 focus-visible:outline-focus ${numeric ? "justify-end" : ""} ${active ? "font-semibold text-text-primary" : ""}`}>
          {label}
          <HugeiconsIcon icon={active && sort.dir === "asc" ? ArrowUp01Icon : ArrowDown01Icon} size={12} className={active ? "opacity-100" : "opacity-0 group-hover/head:opacity-40"} />
        </button>
      ) : label}
    </th>
  );
}

export function toCsv(rows: SheetVideo[]): string {
  const head = ["Título", ...COLS.map(c => c.label)];
  const esc = (v: unknown) => { const s = v == null ? "" : String(v); return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const body = rows.map(r => [r.title, r.publishedAt?.slice(0, 10) ?? "", r.kind ?? "", r.platform, r.reach, r.views, r.likes, r.shares, r.saves, r.comments, r.engagementPct?.toFixed(2), r.hookType, r.format, r.durationSeconds].map(esc).join(","));
  return "﻿" + [head.map(esc).join(","), ...body].join("\n");
}

/** Descarga las filas como CSV que Excel abre bien (con BOM y comas). */
export function downloadCsv(rows: SheetVideo[]) {
  const url = URL.createObjectURL(new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `publicaciones-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/** Hoja de publicaciones (videos, fotos, carruseles, historias…) con aspecto de hoja de cálculo: cuadrícula, números de fila, cabecera y título fijos, orden por columna. */
export function VideoSheet({ rows, selectedIds, onToggle, onToggleAll, onEdit, onOpen, onImport, selectable = true }: {
  rows: SheetVideo[];
  selectedIds: Set<string>;
  onToggle: (id: string, checked: boolean) => void;
  onToggleAll: (ids: string[], checked: boolean) => void;
  onEdit: (id: string) => void;
  /** Abre la vista previa de la publicación (portada, cifras y qué significan). */
  onOpen: (id: string) => void;
  onImport: () => void;
  /** Sin selección (datos de ejemplo): el número de fila es solo un número. */
  selectable?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [platform, setPlatform] = useState("");
  const [kind, setKind] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({ key: "publishedAt", dir: "desc" });

  const platforms = useMemo(() => [...new Set(rows.map(r => r.platform))].sort(), [rows]);
  const kinds = useMemo(() => [...new Set(rows.map(r => r.kind).filter((k): k is string => !!k))].sort(), [rows]);
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = rows.filter(r => (!platform || r.platform === platform) && (!kind || r.kind === kind) && (!q || [r.title, r.hookType, r.format].some(f => f?.toLowerCase().includes(q))));
    return sortVideos(filtered, sort.key, sort.dir);
  }, [rows, query, platform, kind, sort]);
  const sum = totals(visible);
  const maxViews = Math.max(1, ...visible.map(r => r.views ?? 0));
  const maxEng = Math.max(0.0001, ...visible.map(r => r.engagementPct ?? 0));
  const allChecked = visible.length > 0 && visible.every(r => selectedIds.has(r.id));

  function toggleSort(key: SortKey) {
    setSort(s => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "title" || key === "platform" || key === "kind" ? "asc" : "desc" }));
  }
  const download = () => downloadCsv(visible);

  if (!rows.length) {
    return <div className="rounded-surface border border-line bg-surface-elevated"><EmptyState title="Aún no hay publicaciones en este periodo" body="Conecta las redes de la marca para que el CRM las mida solo, o importa un CSV o PDF de Metricool." action={<button type="button" onClick={onImport} className="crm-press min-h-11 rounded-control bg-action-primary px-4 text-sm font-semibold text-action-primary-foreground">Importar</button>} /></div>;
  }

  const th = TH;
  const td = "h-8 border-b border-r border-line px-2 text-[13px] whitespace-nowrap";
  return (
    <section className="overflow-hidden rounded-surface border border-line bg-surface-elevated">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
        <label className="relative min-w-0 flex-1 sm:max-w-72">
          <span className="sr-only">Buscar publicaciones</span>
          <HugeiconsIcon icon={Search01Icon} size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-text-secondary" />
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Buscar por título, gancho o formato" className="h-9 w-full rounded-control border border-line bg-surface-elevated pl-8 pr-3 text-sm outline-none placeholder:text-text-secondary focus:border-action-primary" />
        </label>
        {kinds.length > 1 && <>
          <label className="sr-only" htmlFor="sheet-kind">Tipo de publicación</label>
          <select id="sheet-kind" value={kind} onChange={e => setKind(e.target.value)} className="h-9 rounded-control border border-line bg-surface-elevated px-2.5 text-sm text-text-primary">
            <option value="">Todos los tipos</option>
            {kinds.map(k => <option key={k} value={k}>{k}</option>)}
          </select>
        </>}
        <label className="sr-only" htmlFor="sheet-platform">Plataforma</label>
        <select id="sheet-platform" value={platform} onChange={e => setPlatform(e.target.value)} className="h-9 rounded-control border border-line bg-surface-elevated px-2.5 text-sm text-text-primary">
          <option value="">Todas las plataformas</option>
          {platforms.map(p => <option key={p} value={p}>{p}</option>)}
        </select>
        <span className="ml-auto text-xs tabular-nums text-text-secondary">{visible.length === rows.length ? `${rows.length} filas` : `${visible.length} de ${rows.length} filas`}</span>
        <button type="button" onClick={download} disabled={!visible.length} className="crm-press inline-flex h-9 items-center gap-1.5 rounded-control border border-line px-3 text-xs font-semibold text-text-primary hover:bg-surface-sidebar disabled:opacity-50">
          <HugeiconsIcon icon={Download04Icon} size={14} />Descargar CSV
        </button>
      </div>

      <div className="max-h-[68vh] overflow-auto overscroll-x-contain">
        <table className="w-max min-w-full border-separate border-spacing-0 tabular-nums">
          <caption className="sr-only">Hoja de publicaciones. Pulsa un título para ver la publicación; pulsa el número de fila para seleccionarla; pulsa una cabecera para ordenar.</caption>
          <thead className="group/head">
            <tr>
              <th scope="col" className={`${th} sticky left-0 z-20 w-11 p-0 text-center`}>
                {selectable ? (
                  <button type="button" onClick={() => onToggleAll(visible.map(r => r.id), !allChecked)} title={allChecked ? "Quitar la selección" : "Seleccionar todas las filas"} aria-label={allChecked ? "Quitar la selección de todas las filas" : "Seleccionar todas las filas visibles"}
                    className={`h-8 w-full text-xs font-semibold hover:bg-nav-hover hover:text-text-primary ${allChecked ? "bg-[#DDE3FE] text-text-primary" : ""}`}>#</button>
                ) : "#"}
              </th>
              <SortHead sort={sort} onSort={toggleSort} k="title" label="Título" hint="Nombre de la publicación" className="sticky left-11 z-20 min-w-[240px] max-w-[320px] shadow-[1px_0_0_var(--color-border-subtle)]" />
              {COLS.map(c => <SortHead sort={sort} onSort={toggleSort} key={c.key} k={c.key} label={c.label} hint={c.hint} numeric={c.numeric} className={c.width} />)}
              <th scope="col" className={`${th} w-10 border-r-0`}><span className="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            {visible.map((r, i) => {
              const sel = selectedIds.has(r.id);
              const bg = sel ? "bg-[#EEF1FE]" : "bg-surface-elevated group-hover/row:bg-[#F7F8FD]";
              const t = r.engagementPct == null ? 0 : r.engagementPct / maxEng;
              return (
                <tr key={r.id} className="group/row" aria-selected={sel}>
                  <td className={`${td} ${sel ? "bg-[#DDE3FE] font-semibold text-text-primary" : "bg-surface-app text-text-secondary"} sticky left-0 z-[5] w-11 p-0 text-center text-xs`}>
                    {selectable ? (
                      <button type="button" aria-pressed={sel} onClick={() => onToggle(r.id, !sel)} title={sel ? "Quitar de la selección" : "Seleccionar esta fila"} aria-label={`${sel ? "Quitar de la selección" : "Seleccionar"}: ${r.title}`}
                        className="h-8 w-full tabular-nums hover:bg-nav-hover hover:text-text-primary">{i + 1}</button>
                    ) : i + 1}
                  </td>
                  <td className={`${td} ${bg} sticky left-11 z-[5] min-w-[240px] max-w-[320px] shadow-[1px_0_0_var(--color-border-subtle)]`}>
                    <button type="button" onClick={() => onOpen(r.id)} title={`${r.title} · pulsa para ver la publicación`} className="block w-full truncate text-left font-medium text-text-primary hover:text-action-ink hover:underline">{r.title}</button>
                  </td>
                  <td className={`${td} ${bg} text-text-secondary`}>{date(r.publishedAt)}</td>
                  <td className={`${td} ${bg} max-w-[120px] truncate`} title={r.kind ?? ""}>{r.kind ?? ""}</td>
                  <td className={`${td} ${bg}`}>
                    <span className="flex items-center gap-1.5">
                      <span className="size-2 shrink-0 rounded-full" style={{ background: platformColor(r.platform) }} />
                      <span className="truncate">{r.platform}</span>
                      {r.social && <span title={r.social.auto ? "Creado y medido automáticamente por el CRM" : "Cifras en vivo, medidas por el CRM"} className="rounded-sm bg-success-soft px-1 text-xs font-semibold leading-4 text-success">En vivo</span>}
                      {r.social?.permalink && <a href={r.social.permalink} target="_blank" rel="noopener noreferrer" aria-label={`Abrir ${r.title} en ${r.platform}`} className="text-text-secondary hover:text-action-ink"><HugeiconsIcon icon={LinkSquare02Icon} size={13} /></a>}
                    </span>
                  </td>
                  <td className={`${td} ${bg} text-right`}>{num(r.reach)}</td>
                  <td className={`${td} ${bg} relative text-right`}>
                    {r.views != null && <span aria-hidden className="absolute inset-y-1.5 left-1 rounded-sm bg-[#3545D6]/10" style={{ width: `calc(${(100 * r.views) / maxViews}% - 8px)` }} />}
                    <span className="relative">{num(r.views)}</span>
                  </td>
                  <td className={`${td} ${bg} text-right`}>{num(r.likes ?? null)}</td>
                  <td className={`${td} ${bg} text-right`}>{num(r.shares)}</td>
                  <td className={`${td} ${bg} text-right`}>{num(r.saves)}</td>
                  <td className={`${td} ${bg} text-right`}>{num(r.comments)}</td>
                  <td className={`${td} text-right font-semibold text-text-primary ${sel ? "bg-[#EEF1FE]" : ""}`} style={!sel && r.engagementPct != null ? { background: `rgba(53,69,214,${(0.04 + 0.26 * t).toFixed(3)})` } : undefined}>{pct(r.engagementPct)}</td>
                  <td className={`${td} ${bg} max-w-[160px] truncate text-text-secondary`} title={r.hookType ?? ""}>{r.hookType ?? ""}</td>
                  <td className={`${td} ${bg} max-w-[160px] truncate text-text-secondary`} title={r.format ?? ""}>{r.format ?? ""}</td>
                  <td className={`${td} ${bg} text-right text-text-secondary`}>{r.durationSeconds == null ? "" : `${r.durationSeconds} s`}</td>
                  <td className={`${td} ${bg} border-r-0 px-0 text-center`}>
                    <button type="button" onClick={() => onEdit(r.id)} aria-label={`Editar ${r.title}`} className="inline-flex size-7 items-center justify-center rounded-md text-text-secondary opacity-0 hover:bg-nav-hover hover:text-text-primary focus-visible:opacity-100 group-hover/row:opacity-100"><HugeiconsIcon icon={PencilEdit02Icon} size={14} /></button>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="font-semibold text-text-primary">
              <td className={`${td} sticky bottom-0 left-0 z-20 border-t bg-surface-app text-center text-xs text-text-secondary`}>Σ</td>
              <td className={`${td} sticky bottom-0 left-11 z-20 border-t bg-surface-app shadow-[1px_0_0_var(--color-border-subtle)]`}>Total · {visible.length} publicaciones</td>
              <td className={`${td} sticky bottom-0 z-10 border-t bg-surface-app`} />
              <td className={`${td} sticky bottom-0 z-10 border-t bg-surface-app`} />
              <td className={`${td} sticky bottom-0 z-10 border-t bg-surface-app`} />
              <td className={`${td} sticky bottom-0 z-10 border-t bg-surface-app text-right`}>{nf.format(sum.reach)}</td>
              <td className={`${td} sticky bottom-0 z-10 border-t bg-surface-app text-right`}>{nf.format(sum.views)}</td>
              <td className={`${td} sticky bottom-0 z-10 border-t bg-surface-app text-right`}>{nf.format(sum.likes)}</td>
              <td className={`${td} sticky bottom-0 z-10 border-t bg-surface-app text-right`}>{nf.format(sum.shares)}</td>
              <td className={`${td} sticky bottom-0 z-10 border-t bg-surface-app text-right`}>{nf.format(sum.saves)}</td>
              <td className={`${td} sticky bottom-0 z-10 border-t bg-surface-app text-right`}>{nf.format(sum.comments)}</td>
              <td className={`${td} sticky bottom-0 z-10 border-t bg-surface-app text-right`} title="Interacción media ponderada por alcance">{pct(sum.engagementPct)}</td>
              <td className={`${td} sticky bottom-0 z-10 border-t bg-surface-app`} colSpan={4} />
            </tr>
          </tfoot>
        </table>
      </div>
      {!visible.length && <p className="border-t border-line px-4 py-6 text-center text-sm text-text-secondary">Ninguna publicación coincide con la búsqueda.</p>}
    </section>
  );
}

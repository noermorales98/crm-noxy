"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon, ArrowRight01Icon, Delete02Icon, Notion01Icon, PencilEdit01Icon, ReloadIcon } from "@hugeicons/core-free-icons";
import { buttonClass, iconButtonClass, Segmented } from "@/src/components/ui";
import KbMarkdown from "@/src/components/kb/KbMarkdown";
import { useToast } from "@/src/context/ToastContext";
import { useConfirm } from "@/src/context/ConfirmContext";
import { input as inputCls } from "@/src/lib/crm-ui";
import { SaveNoteToDocs } from "@/src/components/appointments/SaveNoteToDocs";
import { NoteSkeleton } from "@/src/components/appointments/AppointmentDetailSkeleton";
import { extractMarkdownTitle } from "@/src/lib/markdown-title";
import { chipLabel, outlineNote, sentenceCase } from "@/src/lib/note-outline";
import { NOTE_SOURCE_INFO, countBySource, filterNotes, onAppointmentAction, reportAppointmentBusy, reportLinkedGranola, showUnassignedSessions, type NoteSource } from "@/src/lib/appointment-actions";

type Item = { id: string; text: string; taskId: string | null; task: { id: string; title: string; isCompleted: boolean } | null };
type MeetingNote = {
  id: string;
  source: "GRANOLA" | "MANUAL" | "NOTION";
  title: string | null;
  url: string | null;
  startedAt: string | null;
  summary: string | null;
  privateNotes: string | null;
  items: Item[];
};
type Unassigned = { id: string; title: string | null; startedAt: string | null; itemCount: number };

const when = (value: string | null) =>
  value ? new Date(value).toLocaleString("es-MX", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
/** Solo la hora si la nota es del día de la cita (ese día ya está en las pastillas); si es de otro día, con el día. */
const noteTime = (value: string, appointmentStart?: string) => {
  const d = new Date(value);
  const sameDay = appointmentStart ? new Date(appointmentStart).toDateString() === d.toDateString() : false;
  return sameDay ? d.toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit" }) : when(value);
};

/** Un enlace de nota solo se abre si es http(s): nada de `javascript:` ni `data:`. */
const safeHref = (url: string | null) => (url && /^https?:\/\//i.test(url) ? url : null);

// Botones de la gramática única (DESIGN.md › Buttons): contorno para «Cancelar», «Guardar», «Sincronizar»…
const smallBtn = buttonClass({ variant: "outline", size: "xs" });

function NoteEditor({
  draftText,
  setDraftText,
  draftTitle,
  setDraftTitle,
  onCancel,
  onSave,
  busy,
  showTitleField,
}: {
  draftText: string;
  setDraftText: (v: string) => void;
  draftTitle: string;
  setDraftTitle: (v: string) => void;
  onCancel: () => void;
  onSave: () => void;
  busy: boolean;
  showTitleField: boolean;
}) {
  const [mode, setMode] = useState<"write" | "preview">("write");
  const detected = useMemo(() => extractMarkdownTitle(draftText), [draftText]);
  const liveTitle = detected.title ?? (draftTitle.trim() || null);

  return (
    <div className="space-y-2">
      {liveTitle ? (
        <p className="text-sm font-semibold text-text-primary">{liveTitle}</p>
      ) : showTitleField ? (
        <input value={draftTitle} onChange={(e) => setDraftTitle(e.target.value)} placeholder="Título (opcional, o usa # en el markdown)" className={inputCls} />
      ) : null}
      <div className="flex gap-1 text-xs font-semibold text-text-secondary">
        <button type="button" className={`rounded-control px-2 py-1 ${mode === "write" ? "bg-surface-sidebar text-text-primary" : "hover:bg-nav-hover"}`} onClick={() => setMode("write")}>
          Escribir
        </button>
        <button type="button" className={`rounded-control px-2 py-1 ${mode === "preview" ? "bg-surface-sidebar text-text-primary" : "hover:bg-nav-hover"}`} onClick={() => setMode("preview")}>
          Vista previa
        </button>
      </div>
      {mode === "write" ? (
        <textarea
          value={draftText}
          onChange={(e) => setDraftText(e.target.value)}
          rows={10}
          placeholder={"# Título de la nota\n\nEscribe en markdown.\n\n## Contexto\n- …"}
          className={`${inputCls} font-mono text-sm`}
          aria-label="Texto en markdown"
        />
      ) : (
        <div className="min-h-[12rem] rounded-control border border-line bg-surface-elevated p-3">
          {detected.body.trim() || (!detected.title && draftText.trim()) ? (
            <KbMarkdown content={detected.title ? detected.body : draftText} allowImages={false} className="kb-compact" />
          ) : detected.title ? (
            <p className="text-sm text-text-secondary">Solo título; el cuerpo queda vacío.</p>
          ) : (
            <p className="text-sm text-text-secondary">Nada que previsualizar.</p>
          )}
        </div>
      )}
      <div className="flex justify-end gap-2">
        <button type="button" className={smallBtn} onClick={onCancel}>
          Cancelar
        </button>
        <button type="button" className={smallBtn} onClick={onSave} disabled={busy || !draftText.trim()}>
          Guardar
        </button>
      </div>
    </div>
  );
}

const SOURCE_ICON = { GRANOLA: ReloadIcon, MANUAL: PencilEdit01Icon, NOTION: Notion01Icon } as const;
/**
 * Origen de una nota: icono y texto discretos, para distinguir una nota de Granola de una escrita a mano o de Notion.
 * Con enlace, el nombre de la fuente abre la nota en su app («Abrir en Granola»).
 */
function SourceLabel({ source, href }: { source: NoteSource; href: string | null }) {
  const info = NOTE_SOURCE_INFO[source];
  const content = (
    <>
      <HugeiconsIcon icon={SOURCE_ICON[source]} size={12} aria-hidden="true" />
      {info.label}
    </>
  );
  return href ? (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      title={`Abrir en ${info.label}`}
      aria-label={`Abrir en ${info.label}`}
      className="-my-3 inline-flex min-h-11 items-center gap-1.5 font-medium text-text-secondary-strong underline decoration-[color-mix(in_srgb,currentColor_75%,transparent)] underline-offset-[3px] outline-none hover:text-text-primary hover:decoration-current focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-focus lg:my-0 lg:min-h-0"
    >
      {content}
    </a>
  ) : (
    <span title={info.hint} className="inline-flex items-center gap-1.5 font-medium text-text-secondary-strong">
      {content}
    </span>
  );
}

/**
 * Una nota por secciones: chips arriba que llevan a cada sección y, debajo, las secciones plegables (cerradas dicen
 * cuántos puntos tienen). La primera empieza abierta. Una nota corta se ve completa; una sin títulos, recortada con
 * «Leer nota completa».
 */
function NoteBody({ markdown }: { markdown: string }) {
  const outline = useMemo(() => outlineNote(markdown), [markdown]);
  const uid = useId();
  const [full, setFull] = useState(false);
  const [open, setOpen] = useState<Set<number>>(() => new Set([0]));
  const [current, setCurrent] = useState<number | null>(null);
  // Alto real del índice fijo: al saltar a una sección, su título queda justo debajo (con 1, 2 o 3 filas de chips).
  // Ref de función: el índice no existe en el primer render de una nota corta, así que se observa cuando aparece.
  const [navHeight, setNavHeight] = useState(0);
  const observer = useRef<ResizeObserver | null>(null);
  const navRef = useCallback((nav: HTMLElement | null) => {
    observer.current?.disconnect();
    observer.current = null;
    if (!nav || typeof ResizeObserver === "undefined") return;
    observer.current = new ResizeObserver(() => setNavHeight(nav.offsetHeight));
    observer.current.observe(nav);
  }, []);
  // Al cambiar entre recortada y completa el botón se rehace: el foco pasa al botón nuevo y no se pierde en la página.
  const toggleId = `${uid}-toggle`;
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    document.getElementById(toggleId)?.focus();
  }, [full, toggleId]);
  const toggleFull = (value: boolean) => {
    moved.current = true;
    setFull(value);
  };
  const flip = (i: number) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  // Un chip abre su sección, la marca y la trae a la vista (sin animación si se pidió menos movimiento).
  const jump = (i: number) => {
    setOpen((prev) => new Set(prev).add(i));
    setCurrent(i);
    requestAnimationFrame(() => {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      document.getElementById(`${uid}-s${i}`)?.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
      document.getElementById(`${uid}-b${i}`)?.focus({ preventScroll: true });
    });
  };

  if (outline.sections.length < 2 && markdown.length < 1200) return <KbMarkdown content={markdown} allowImages={false} className="kb-compact" />;
  if (outline.sections.length === 0) {
    return full ? (
      <div className="space-y-3">
        <KbMarkdown content={markdown} allowImages={false} className="kb-compact" />
        <button id={toggleId} type="button" className={readBtn} onClick={() => toggleFull(false)}>
          Ver recortada
        </button>
      </div>
    ) : (
      <div className="space-y-3">
        <div className="relative max-h-64 overflow-hidden" inert>
          <KbMarkdown content={markdown} allowImages={false} className="kb-compact" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-surface-elevated" />
        </div>
        <button id={toggleId} type="button" className={readBtn} onClick={() => toggleFull(true)}>
          Leer nota completa
          <HugeiconsIcon icon={ArrowRight01Icon} size={14} aria-hidden="true" />
        </button>
      </div>
    );
  }
  const allOpen = open.size === outline.sections.length;
  return (
    <div style={navHeight ? ({ "--note-index-h": `${navHeight}px` } as React.CSSProperties) : undefined}>
      {/* El índice se queda arriba al desplazar la nota (escritorio): es lo que da sentido a los chips. El filete lo
          separa del cuerpo y cruza la tarjeta de lado a lado. */}
      <nav ref={navRef} aria-label="Secciones de la nota" className="-mx-4 flex flex-wrap items-center gap-1.5 border-b border-line bg-surface-elevated px-4 pb-4 sm:-mx-6 sm:px-6 lg:sticky lg:top-0 lg:z-10 lg:pt-3">
        {outline.sections.map((s, i) => (
          <button
            key={s.id}
            type="button"
            onClick={() => jump(i)}
            title={sentenceCase(s.title)}
            aria-current={i === current ? "true" : undefined}
            className={`inline-flex min-h-11 max-w-[20ch] items-center rounded-control border px-2.5 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-focus lg:min-h-7 ${
              i === current
                ? "border-action-ink bg-[color-mix(in_srgb,var(--color-action-ink)_10%,transparent)] text-text-primary"
                : "border-line text-text-secondary-strong hover:bg-nav-hover hover:text-text-primary"
            }`}
          >
            <span className="truncate">{chipLabel(s.title)}</span>
          </button>
        ))}
        {/* Texto, no icono: un icono suelto aquí no se reconocía. Va al final de la fila de chips, sin fila propia. */}
        <button
          type="button"
          className={buttonClass({ variant: "link", size: "xs", className: "lg:min-h-7!" })}
          aria-label={allOpen ? "Cerrar todas las secciones" : "Abrir todas las secciones"}
          onClick={() => setOpen(allOpen ? new Set() : new Set(outline.sections.map((_, i) => i)))}
        >
          {allOpen ? "Cerrar todas" : "Abrir todas"}
        </button>
      </nav>
      {/* El filete cruza la tarjeta de lado a lado: cabecera de la nota arriba, cuerpo abajo. */}
      <div className="pt-2">
        {outline.intro && <KbMarkdown content={outline.intro} allowImages={false} className="kb-compact" />}
        <ul className="divide-y divide-line">
          {outline.sections.map((s, i) => {
            const isOpen = open.has(i);
            return (
              <li key={s.id} id={`${uid}-s${i}`} className="scroll-mt-3 lg:scroll-mt-[calc(var(--note-index-h,7rem)+0.75rem)]">
                <h3>
                  <button
                    id={`${uid}-b${i}`}
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={isOpen ? `${uid}-p${i}` : undefined}
                    onClick={() => flip(i)}
                    className="flex min-h-11 w-full items-center gap-2 rounded-control py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-focus lg:min-h-10 lg:py-1.5"
                  >
                    <HugeiconsIcon icon={ArrowRight01Icon} size={14} aria-hidden="true" className={`shrink-0 text-text-secondary transition-transform motion-reduce:transition-none ${isOpen ? "rotate-90" : ""}`} />
                    <span className={`min-w-0 text-sm font-semibold ${isOpen ? "text-text-primary" : "text-text-secondary-strong"}`}>{sentenceCase(s.title)}</span>
                    {!isOpen && s.points > 0 && <span className="shrink-0 text-xs text-text-secondary">· {s.points} {s.points === 1 ? "punto" : "puntos"}</span>}
                  </button>
                </h3>
                {isOpen && (
                  <div id={`${uid}-p${i}`} className="pb-3 pl-[22px]">
                    {s.body ? <KbMarkdown content={s.body} allowImages={false} className="kb-compact" /> : <p className="text-sm text-text-secondary">Sección vacía.</p>}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

const readBtn = buttonClass({ variant: "link", size: "xs", className: "-ml-2.5" });

/** Notas de la reunión de una cita (Granola, Notion o escritas a mano), en markdown con el estilo de `/kb`. Son el centro de la pantalla. */
export function AppointmentMeetingPanel({ appointmentId, upcoming = false, appointmentStart, onNotesCount }: { appointmentId: string; upcoming?: boolean; appointmentStart?: string; onNotesCount?: (notes: { count: number; sources: NoteSource[] } | null) => void }) {
  const { addToast } = useToast();
  const { confirm } = useConfirm();

  const [notes, setNotes] = useState<MeetingNote[] | null>(null);
  const [unassigned, setUnassigned] = useState<Unassigned[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [adding, setAdding] = useState<"write" | "notion" | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftText, setDraftText] = useState("");
  const [notionUrl, setNotionUrl] = useState("");
  const [filter, setFilter] = useState<NoteSource | "ALL">("ALL");

  const load = useCallback(async () => {
    setLoadError(false);
    try {
      const [mine, free] = await Promise.all([fetch(`/api/appointments/${appointmentId}/granola`), fetch("/api/granola/notes")]);
      if (!mine.ok) throw new Error();
      setNotes((await mine.json()) as MeetingNote[]);
      setUnassigned(free.ok ? ((await free.json()) as Unassigned[]) : []);
    } catch {
      setLoadError(true);
      setNotes([]);
    }
  }, [appointmentId]);

  useEffect(() => {
    setNotes(null);
    setAdding(null);
    setEditingId(null);
    void load();
  }, [load]);

  const call = async (key: string, url: string, init: RequestInit, ok: string) => {
    setBusy(key);
    try {
      const res = await fetch(url, init);
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        addToast(data.error ?? "No se pudo completar la acción.", "error");
        return false;
      }
      addToast(ok, "success");
      await load();
      window.dispatchEvent(new CustomEvent("meeting-notes-changed"));
      return true;
    } catch {
      addToast("Error de red.", "error");
      return false;
    } finally {
      setBusy(null);
    }
  };
  const json = (method: string, body: unknown): RequestInit => ({ method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

  const syncNow = () => call("sync", "/api/granola/sync", { method: "POST" }, "Granola sincronizado.");
  const link = (noteId: string) => call(`link-${noteId}`, `/api/granola/notes/${noteId}`, json("PATCH", { appointmentId: appointmentId }), "Sesión vinculada a la cita.");
  const unlink = async (note: { id: string }) => {
    if (!(await confirm({ title: "Desvincular la sesión", description: "La nota deja de mostrarse en esta cita y queda como «sin asignar».", confirmText: "Desvincular", variant: "warning" }))) return;
    await call(`unlink-${note.id}`, `/api/granola/notes/${note.id}`, json("PATCH", { appointmentId: null }), "Sesión desvinculada.");
  };
  const remove = async (note: MeetingNote) => {
    if (!(await confirm({ title: "Borrar la nota", description: "Se borra la nota. Las tareas que ya creaste se conservan.", confirmText: "Borrar", variant: "danger" }))) return;
    await call(`del-${note.id}`, `/api/granola/notes/${note.id}`, { method: "DELETE" }, "Nota borrada.");
  };

  const saveNew = async () => {
    if (await call("save", `/api/appointments/${appointmentId}/notes`, json("POST", { title: draftTitle, markdown: draftText }), "Nota guardada.")) {
      setAdding(null);
      setDraftTitle("");
      setDraftText("");
    }
  };
  const saveEdit = async (note: MeetingNote) => {
    if (await call("save", `/api/granola/notes/${note.id}`, json("PATCH", { title: draftTitle, markdown: draftText }), "Nota actualizada.")) setEditingId(null);
  };
  const importNotion = async () => {
    if (await call("notion", `/api/appointments/${appointmentId}/notes/notion`, json("POST", { url: notionUrl }), "Página de Notion importada.")) {
      setAdding(null);
      setNotionUrl("");
    }
  };

  const startEdit = (note: MeetingNote) => {
    setEditingId(note.id);
    setDraftTitle(note.title ?? "");
    setDraftText(note.summary ?? "");
  };
  const openWrite = useCallback(() => {
    setAdding((current) => (current === "write" ? null : "write"));
    setDraftTitle("");
    setDraftText("");
  }, []);

  // La barra de la cita pide estas acciones; el estado de «sincronizando» vuelve a su botón.
  const syncRef = useRef(syncNow);
  syncRef.current = syncNow;
  const unlinkRef = useRef(unlink);
  unlinkRef.current = unlink;
  useEffect(
    () =>
      onAppointmentAction((action, target) => {
        if (action === "write") openWrite();
        else if (action === "notion") setAdding((current) => (current === "notion" ? null : "notion"));
        else if (action === "sync") void syncRef.current();
        else if (action === "unlink" && target) void unlinkRef.current({ id: target });
      }),
    [openWrite],
  );
  useEffect(() => reportAppointmentBusy("sync", busy === "sync"), [busy]);

  // La barra ofrece «Desvincular» por cada sesión de Granola de la cita.
  useEffect(() => {
    reportLinkedGranola((notes ?? []).filter((n) => n.source === "GRANOLA").map((n) => ({ id: n.id, title: n.title })));
  }, [notes]);
  useEffect(() => () => reportLinkedGranola([]), []);
  // La página sabe así si hay notas (para ofrecer «Sugerir pasos») y cuál es su origen; al cambiar de cita vuelve a «sin saber».
  useEffect(() => {
    onNotesCount?.(notes && !loadError ? { count: notes.length, sources: [...new Set(notes.map((n) => n.source))] } : null);
  }, [notes, loadError, onNotesCount]);
  useEffect(() => () => onNotesCount?.(null), [onNotesCount]);

  const counts = countBySource(notes ?? []);
  const sourcesPresent = (Object.keys(counts) as NoteSource[]).filter((k) => counts[k] > 0);
  const visible = filterNotes(notes ?? [], filter);

  return (
    <div className="space-y-4">
      {sourcesPresent.length > 1 && (
        <Segmented
          label="Origen de las notas"
          value={filter}
          onChange={(value) => setFilter(value as NoteSource | "ALL")}
          options={[{ value: "ALL", label: "Todas" }, ...sourcesPresent.map((k) => ({ value: k, label: `${NOTE_SOURCE_INFO[k].label} · ${counts[k]}` }))]}
        />
      )}

      {adding === "write" && (
        <div className="rounded-surface bg-surface-elevated p-4">
          <NoteEditor draftText={draftText} setDraftText={setDraftText} draftTitle={draftTitle} setDraftTitle={setDraftTitle} onCancel={() => setAdding(null)} onSave={saveNew} busy={busy === "save"} showTitleField />
        </div>
      )}
      {adding === "notion" && (
        <div className="space-y-2 rounded-surface bg-surface-elevated p-4">
          <input value={notionUrl} onChange={(e) => setNotionUrl(e.target.value)} placeholder="Enlace o id de la página de Notion" className={inputCls} aria-label="Enlace de Notion" />
          <p className="text-xs text-text-secondary">La página debe estar compartida con la integración de Notion. Importarla otra vez la actualiza.</p>
          <div className="flex justify-end gap-2">
            <button type="button" className={smallBtn} onClick={() => setAdding(null)}>Cancelar</button>
            <button type="button" className={smallBtn} onClick={importNotion} disabled={busy === "notion" || !notionUrl.trim()}>
              {busy === "notion" ? "Importando…" : "Importar"}
            </button>
          </div>
        </div>
      )}

      {notes === null ? (
        <NoteSkeleton />
      ) : loadError ? (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-danger">
          <p>No se pudieron cargar las notas de la reunión.</p>
          <button type="button" className={smallBtn} onClick={() => { setNotes(null); void load(); }}>Reintentar</button>
        </div>
      ) : notes.length === 0 ? (
        adding === null && (
          <div className="flex flex-col items-start gap-2 rounded-surface border border-line bg-surface-elevated p-4">
            <p className="text-sm font-semibold text-text-primary">{upcoming ? "La reunión aún no termina" : "Aún no hay notas de esta reunión"}</p>
            <p className="max-w-[44ch] text-xs text-text-secondary">
              {upcoming
                ? "Las notas aparecen aquí al terminar, si la grabas con Granola. Mientras, puedes escribir lo que quieras preparar."
                : unassigned.length > 0
                  ? "Hay sesiones de Granola sin asignar: vincula la de esta reunión, o escribe una nota."
                  : "Sincroniza Granola para traer la sesión de esta reunión, o escribe una nota."}
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              {!upcoming && (
                <button type="button" className={smallBtn} onClick={syncNow} disabled={busy === "sync"}>
                  <HugeiconsIcon icon={ReloadIcon} size={14} aria-hidden="true" className={`mr-1.5 ${busy === "sync" ? "animate-spin motion-reduce:animate-none" : ""}`} />
                  {busy === "sync" ? "Sincronizando…" : "Sincronizar Granola"}
                </button>
              )}
              <button type="button" className={smallBtn} onClick={openWrite}>
                <HugeiconsIcon icon={Add01Icon} size={14} aria-hidden="true" className="mr-1.5" />
                Escribir una nota
              </button>
            </div>
          </div>
        )
      ) : (
        <>
          <div className="flex flex-col gap-4">
            {visible.map((note) => {
              const editable = note.source !== "GRANOLA";
              return (
                <article key={note.id} aria-label={note.title ?? "Nota"} className="group/note space-y-4 rounded-surface border border-line bg-surface-elevated p-4 sm:p-6">
                  {/* Título arriba y, debajo, la fuente con su hora y sus acciones: el título encabeza la nota, como en un documento. */}
                  {note.title && <h2 className="text-balance text-lg font-semibold leading-snug text-text-primary">{note.title}</h2>}
                  <div className="-mt-2 flex items-center gap-2 text-xs text-text-secondary">
                    <SourceLabel source={note.source} href={safeHref(note.url)} />
                    {note.startedAt && (
                      <span className="whitespace-nowrap tabular-nums" title={when(note.startedAt)}>
                        · {noteTime(note.startedAt, appointmentStart)}
                      </span>
                    )}
                    <span className="flex-1" />
                    {note.summary?.trim() && editingId !== note.id && <SaveNoteToDocs noteId={note.id} title={note.title} />}
                    {editable && editingId !== note.id && (
                      <>
                        <button type="button" aria-label="Editar nota" title="Editar" onClick={() => startEdit(note)} className={iconButtonClass({ variant: "ghost" })}>
                          <HugeiconsIcon icon={PencilEdit01Icon} size={16} aria-hidden="true" />
                        </button>
                        <button type="button" aria-label="Borrar nota" title="Borrar" onClick={() => remove(note)} className={iconButtonClass({ variant: "ghost", tone: "danger" })}>
                          <HugeiconsIcon icon={Delete02Icon} size={16} aria-hidden="true" />
                        </button>
                      </>
                    )}
                  </div>

                  {editingId === note.id ? (
                    <div>
                      <NoteEditor draftText={draftText} setDraftText={setDraftText} draftTitle={draftTitle} setDraftTitle={setDraftTitle} onCancel={() => setEditingId(null)} onSave={() => saveEdit(note)} busy={busy === "save"} showTitleField />
                    </div>
                  ) : (
                    <div>
                      {note.summary ? <NoteBody key={note.summary} markdown={note.summary} /> : <p className="text-sm text-text-secondary">Sin contenido.</p>}
                    </div>
                  )}

                  {note.privateNotes && (
                    <details>
                      <summary className="cursor-pointer text-xs font-semibold text-text-secondary">Notas privadas</summary>
                      <KbMarkdown content={note.privateNotes} allowImages={false} className="kb-compact" />
                    </details>
                  )}
                </article>
              );
            })}
          </div>

          {/* Siempre se puede sumar otra nota, aunque ya haya varias. */}
          {adding === null && (
            <button type="button" onClick={openWrite} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-surface border border-dashed lg:min-h-10 border-line text-sm font-semibold text-text-secondary-strong outline-none transition-colors hover:bg-nav-hover hover:text-text-primary focus-visible:ring-2 focus-visible:ring-focus">
              <HugeiconsIcon icon={Add01Icon} size={16} aria-hidden="true" />
              Agregar otra nota
            </button>
          )}
        </>
      )}

      {/* Antes de la reunión no se ofrece vincular sesiones: aún no hay ninguna que sea de esta cita. */}
      {!upcoming && notes !== null && !loadError && unassigned.length > 0 && showUnassignedSessions(notes) && (
        <section aria-label="Sesiones de Granola sin asignar" className="space-y-2">
          <h3 className="text-xs font-semibold text-text-secondary">Sesiones de Granola sin asignar</h3>
          <ul className="divide-y divide-line rounded-surface bg-surface-elevated">
            {unassigned.map((note) => (
              <li key={note.id} className="flex items-center gap-3 px-4 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-text-primary">{note.title || "Sin título"}</span>
                  <span className="block text-xs text-text-secondary">
                    {when(note.startedAt)}
                    {note.itemCount ? ` · ${note.itemCount} pasos` : ""}
                  </span>
                </span>
                <button type="button" className={smallBtn} disabled={busy === `link-${note.id}`} onClick={() => link(note.id)}>
                  Vincular a esta cita
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

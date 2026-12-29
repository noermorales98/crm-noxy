"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon, FullscreenIcon, LeftToRightListBulletIcon, PencilEdit02Icon, Settings02Icon } from "@hugeicons/core-free-icons";
import KbMarkdown from "@/src/components/kb/KbMarkdown";
import { KbReaderFix, KbReaderMessage, KbReaderTransport, KbReaderVoice, READER_ICON_BUTTON, type KbReaderEdges, type KbReaderSave } from "@/src/components/kb/KbReaderControls";
import { Button, useDialog } from "@/src/components/ui";
import { cn } from "@/src/components/ui/cn";
import { READER_SIZE, type KbReader } from "@/src/hooks/useKbReader";
import type { KbReaderLine } from "@/src/lib/kb-reader-script";
import "./kb-reader.css";

/** Frases ya leídas que siguen en pantalla: en un libro no se acumulan miles. */
const KEEP = 24;
const HIDE_AFTER = 3_500;

export type KbStagePart = { key: string; title: string; level: number; current: boolean; onSelect: () => void };
type Props = {
  reader: KbReader;
  title: string;
  parts: KbStagePart[];
  onSave: KbReaderSave;
  onNote?: () => void;
  onResume: () => void;
  /** En una carpeta: hay otro documento antes o después. */
  edges?: KbReaderEdges;
  onEdge?: (side: -1 | 1) => void;
  onClose: () => void;
  /** Aviso de quien lo abre: cargando, un fallo al leer o algo sin guardar. */
  notice?: ReactNode;
};

/** Leer con voz a pantalla completa, para compartirla: el texto aparece en grande según suena. Tapa todo el CRM, avisos incluidos. */
export function KbReaderStage({ reader, title, parts, onSave, onNote, onResume, edges, onEdge, onClose, notice }: Props) {
  const { at, playing, script, prefs, setPrefs } = reader;
  const rootRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const playRef = useRef<HTMLButtonElement>(null);
  const [panel, setPanel] = useState<"parts" | "fix" | null>(null);
  const [options, setOptions] = useState(false);
  const [quiet, setQuiet] = useState(false);
  const [full, setFull] = useState(false);

  const closePanel = () => {
    setPanel(null);
    playRef.current?.focus();
  };
  useDialog(rootRef, true, () => (panel ? closePanel() : onClose()));
  useEffect(() => playRef.current?.focus(), []);

  // ─── Pantalla completa ──────────────────────────────────────────────────────
  const leave = useRef(onClose);
  const fixing = useRef(false);
  useLayoutEffect(() => {
    leave.current = onClose;
    fixing.current = panel === "fix";
  });
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let entered = false;
    const onChange = () => {
      setFull(document.fullscreenElement === root);
      if (document.fullscreenElement === root) entered = true;
      // Escape sale de la pantalla completa sin avisar a la página. Con una corrección a medias, se queda en la ventana.
      else if (entered) {
        entered = false;
        if (!fixing.current) leave.current();
      }
    };
    root.addEventListener("fullscreenchange", onChange);
    // Si el navegador no lo permite, la presentación ocupa la ventana.
    void root.requestFullscreen?.().catch(() => {});
    return () => {
      root.removeEventListener("fullscreenchange", onChange);
      if (document.fullscreenElement === root) void document.exitFullscreen().catch(() => {});
    };
  }, []);

  // El equipo no se duerme mientras se presenta. El permiso se pierde al cambiar de pestaña: se pide otra vez al volver.
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let closed = false;
    const ask = async () => {
      if (document.visibilityState !== "visible") return;
      const next = await navigator.wakeLock?.request("screen").catch(() => null);
      if (closed) void next?.release();
      else lock = next ?? null;
    };
    void ask();
    document.addEventListener("visibilitychange", ask);
    return () => {
      closed = true;
      document.removeEventListener("visibilitychange", ask);
      void lock?.release();
    };
  }, []);

  // ─── Mandos: se esconden mientras suena y nadie toca nada ───────────────────
  const canHide = playing && !panel && !options && !reader.spot && !notice;
  useEffect(() => {
    if (!canHide) return;
    let timer = setTimeout(() => setQuiet(true), HIDE_AFTER);
    const wake = () => {
      setQuiet(false);
      clearTimeout(timer);
      timer = setTimeout(() => setQuiet(true), HIDE_AFTER);
    };
    const root = rootRef.current;
    const events = ["pointermove", "pointerdown", "keydown", "focusin"] as const;
    events.forEach((name) => root?.addEventListener(name, wake));
    return () => {
      clearTimeout(timer);
      events.forEach((name) => root?.removeEventListener(name, wake));
      setQuiet(false);
    };
  }, [canHide]);

  // ─── La frase de ahora, siempre a la vista ──────────────────────────────────
  useLayoutEffect(() => {
    const box = textRef.current;
    const now = box?.querySelector<HTMLElement>("[data-now]");
    if (!box || !now) return;
    const place = (behavior: ScrollBehavior) => {
      const room = box.clientHeight - now.offsetHeight;
      box.scrollTo({ top: now.offsetTop - Math.max(24, room * 0.4), behavior });
    };
    place(window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");
    let first = true;
    const watch = new ResizeObserver(() => {
      if (!first) place("auto");
      first = false;
    });
    watch.observe(box);
    watch.observe(now);
    return () => watch.disconnect();
  }, [at, script]);

  const toggle = () => (playing ? reader.pause() : reader.play());
  const step = (side: -1 | 1) => {
    const to = at + side;
    if (to >= 0 && to < script.lines.length) reader.go(to);
    else onEdge?.(side);
  };
  const onKeyDown = (event: React.KeyboardEvent) => {
    const target = event.target as HTMLElement;
    if (event.ctrlKey || event.metaKey || event.altKey || target.closest("input, select, textarea")) return;
    // Con una corrección abierta, la frase no se mueve.
    if (panel === "fix") return;
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      step(event.key === "ArrowRight" ? 1 : -1);
    }
    // Con un botón elegido por teclado, espacio pulsa ese botón.
    if (event.key === " " && !target.matches("button:focus-visible")) {
      event.preventDefault();
      if (!panel) toggle();
    }
  };

  const openFix = () => {
    reader.pause();
    setPanel("fix");
  };
  const resize = (step: number) => setPrefs({ size: Math.round(Math.min(READER_SIZE.max, Math.max(READER_SIZE.min, prefs.size + step)) * 10) / 10 });

  const from = Math.max(0, at - KEEP);
  const shown = script.lines.slice(from, at + 1);
  const currentPart = parts.findIndex((part) => part.current);

  return createPortal(
    <div
      ref={rootRef}
      data-kb
      role="dialog"
      aria-modal="true"
      aria-label={`Presentación: ${title}`}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      className={cn("fixed inset-0 z-[9999] flex flex-col bg-surface-elevated text-text-primary outline-none", quiet && "cursor-none")}
      style={{ ["--reader-size" as string]: prefs.size }}
    >
      <header className="flex shrink-0 items-center gap-3 px-4 pt-3 text-sm text-text-secondary-strong sm:px-8 sm:pt-5">
        <p className="min-w-0 flex-1 truncate">{title}</p>
        {parts.length > 1 && currentPart !== -1 && <p className="shrink-0 tabular-nums">Parte {currentPart + 1} de {parts.length}</p>}
      </header>

      <div className="relative flex min-h-0 flex-1">
        {panel === "parts" && (
          <nav aria-label="Partes" className="flex w-72 shrink-0 flex-col overflow-y-auto border-r border-line p-3 max-lg:absolute max-lg:inset-0 max-lg:z-10 max-lg:w-full max-lg:bg-surface-elevated">
            <PanelTitle text="Partes" onClose={closePanel} />
            <ul>
              {parts.map((part) => (
                <li key={part.key}>
                  <button
                    type="button"
                    aria-current={part.current ? "true" : undefined}
                    onClick={() => {
                      part.onSelect();
                      closePanel();
                    }}
                    style={{ paddingLeft: `${12 + (part.level - 1) * 14}px` }}
                    className={cn("min-h-11 w-full rounded-control py-2 pr-3 text-left text-sm outline-none [overflow-wrap:anywhere] hover:bg-nav-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus", part.current && "bg-nav-active font-semibold")}
                  >
                    {part.title}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        )}

        <div ref={textRef} className="kb-reader-text relative min-w-0 flex-1 overflow-y-auto overflow-x-hidden">
          {shown.map((line, i) => {
            const index = from + i;
            const now = index === at;
            // La tabla crece fila a fila: solo se dibuja la última.
            const next = shown[i + 1];
            if (line.kind === "row" && line.markdown && next?.kind === "row" && next.block?.start === line.block?.start) return null;
            return (
              <div key={index} data-now={now || undefined} className={cn("kb-reader-line", now ? "text-text-primary" : "text-text-secondary")}>
                {now ? <Current line={line} word={reader.word} /> : (
                  // Con el ratón se vuelve a cualquier frase leída; con el teclado, con «Frase anterior».
                  <button type="button" tabIndex={-1} disabled={panel === "fix"} onClick={() => reader.go(index)} className="block w-full cursor-pointer text-left"><Line line={line}>{line.text}</Line></button>
                )}
              </div>
            );
          })}
        </div>

        {panel === "fix" && (
          <section aria-label="Corregir" className="flex w-96 shrink-0 flex-col overflow-y-auto border-l border-line p-4 max-lg:absolute max-lg:inset-0 max-lg:z-10 max-lg:w-full max-lg:bg-surface-elevated">
            <PanelTitle text="Corregir" onClose={closePanel} />
            <KbReaderFix
              reader={reader}
              onSave={onSave}
              onNote={onNote}
              onCancel={closePanel}
              onDone={() => {
                closePanel();
                reader.play();
              }}
            />
          </section>
        )}
      </div>

      <footer inert={panel === "fix"} className={cn("shrink-0 border-t border-line px-3 pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))] pt-2 transition-opacity duration-200 motion-reduce:transition-none", quiet && "opacity-0", panel === "fix" && "opacity-50")}>
        {notice && <div className="pb-2 text-center text-sm">{notice}</div>}
        <KbReaderMessage reader={reader} onResume={onResume} className="[&>p]:justify-center [&>p]:pb-2 [&>p]:text-center" />
        <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-2">
          {parts.length > 1 && (
            <button type="button" className={cn(READER_ICON_BUTTON, "gap-2 lg:w-auto! lg:px-3")} aria-expanded={panel === "parts"} aria-label="Partes" onClick={() => setPanel(panel === "parts" ? null : "parts")}>
              <HugeiconsIcon icon={LeftToRightListBulletIcon} size={18} aria-hidden="true" /> <span className="text-sm font-medium max-lg:hidden">Partes</span>
            </button>
          )}
          <KbReaderTransport reader={reader} edges={edges} onEdge={onEdge} playRef={playRef} />
          <button type="button" className={cn(READER_ICON_BUTTON, "gap-2 lg:w-auto! lg:px-3")} aria-label="Corregir" disabled={!reader.line} onClick={openFix}>
            <HugeiconsIcon icon={PencilEdit02Icon} size={18} aria-hidden="true" /> <span className="text-sm font-medium max-lg:hidden">Corregir</span>
          </button>
          <button type="button" className={cn(READER_ICON_BUTTON, "lg:hidden")} aria-label="Voz y tamaño" aria-expanded={options} onClick={() => setOptions((open) => !open)}>
            <HugeiconsIcon icon={Settings02Icon} size={18} aria-hidden="true" />
          </button>
          <div className={cn("flex min-w-0 items-center gap-1 max-lg:order-last max-lg:w-full max-lg:flex-wrap max-lg:justify-center", !options && "max-lg:hidden")}>
            <KbReaderVoice reader={reader} />
            <button type="button" className={cn(READER_ICON_BUTTON, "text-sm font-semibold")} aria-label="Letra más pequeña" disabled={prefs.size <= READER_SIZE.min} onClick={() => resize(-READER_SIZE.step)}>A−</button>
            <button type="button" className={cn(READER_ICON_BUTTON, "text-lg font-semibold")} aria-label="Letra más grande" disabled={prefs.size >= READER_SIZE.max} onClick={() => resize(READER_SIZE.step)}>A+</button>
          </div>
          {!full && (
            <button type="button" className={READER_ICON_BUTTON} aria-label="Pantalla completa" title="Pantalla completa" onClick={() => void rootRef.current?.requestFullscreen?.().catch(() => {})}>
              <HugeiconsIcon icon={FullscreenIcon} size={18} aria-hidden="true" />
            </button>
          )}
          <Button variant="secondary" onClick={onClose} className="max-lg:px-3!">
            <HugeiconsIcon icon={Cancel01Icon} size={16} aria-hidden="true" /> Salir
          </Button>
        </div>
      </footer>
    </div>,
    document.body,
  );
}

function PanelTitle({ text, onClose }: { text: string; onClose: () => void }) {
  return (
    <div className="mb-2 flex items-center justify-between gap-2">
      <h2 className="text-base font-semibold">{text}</h2>
      <button type="button" aria-label={`Cerrar ${text.toLowerCase()}`} onClick={onClose} className={READER_ICON_BUTTON}><HugeiconsIcon icon={Cancel01Icon} size={16} aria-hidden="true" /></button>
    </div>
  );
}

/** Una frase con su forma: título, punto de lista, figura o texto. */
function Line({ line, children }: { line: KbReaderLine; children: ReactNode }) {
  if (line.markdown) return <span className="kb-reader-figure block"><KbMarkdown content={line.markdown} /></span>;
  return (
    <span className={cn("flex gap-[0.4em]", (line.kind === "title" || line.kind === "heading") && "kb-reader-heading")}>
      {line.marker && <span aria-hidden="true" className="shrink-0 text-text-secondary">{line.marker}</span>}
      <span className="min-w-0">{children}</span>
    </span>
  );
}

function Current({ line, word }: { line: KbReaderLine; word: number | null }) {
  return (
    <Line line={line}>
      {[...line.text.matchAll(/\S+|\s+/g)].map(({ 0: text, index }) => (
        <span key={index} className={text.trim() ? cn("kb-reader-word", word !== null && word >= index && word < index + text.length && "is-now") : undefined}>{text}</span>
      ))}
    </Line>
  );
}

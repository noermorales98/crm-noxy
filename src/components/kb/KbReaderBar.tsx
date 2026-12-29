"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon, PencilEdit02Icon, Presentation01Icon } from "@hugeicons/core-free-icons";
import { KbDialog } from "@/src/components/kb/KbDialog";
import { KbReaderFix, KbReaderMessage, KbReaderTransport, KbReaderVoice, READER_ICON_BUTTON, type KbReaderSave } from "@/src/components/kb/KbReaderControls";
import { KbReaderStage, type KbStagePart } from "@/src/components/kb/KbReaderStage";
import { Button } from "@/src/components/ui";
import { useKbReader, type KbReaderDoc } from "@/src/hooks/useKbReader";
import { compactText } from "@/src/lib/kb-markdown-index";
import { alignLines, letterAt, rangeOf, readScreen, screenSources, spanAt, type KbScreenText, type KbSpan, type KbWordSpot } from "@/src/lib/kb-reading-marks";
import { lineAtOffset, lineInBlock, type KbReaderScript } from "@/src/lib/kb-reader-script";
import "./kb-reader.css";

/**
 * Dónde empezar. Leyendo: una letra de la pantalla. Escribiendo: un punto del Markdown y, si la hoja solo da el
 * bloque, las letras que hay dentro de él hasta lo elegido.
 */
export type KbReaderStart = { offset?: number; letter?: number };
type Props = {
  doc: KbReaderDoc;
  start: KbReaderStart;
  proseRef: RefObject<HTMLDivElement | null>;
  scrollRef: RefObject<HTMLDivElement | null>;
  onSave: KbReaderSave;
  onNote: () => void;
  onEditWord: (word: KbWordSpot) => void;
  onClose: () => void;
};

/** Tras mover la página a mano, la lectura no la vuelve a mover durante este rato. */
const HANDS_OFF = 4_000;
const MARKS = ["kb-reading", "kb-reading-word"] as const;
/** Marca la frase y la palabra sin tocar el HTML del documento. Va aquí porque el compilador de CSS no entiende `::highlight`. */
const MARK_STYLES = "::highlight(kb-reading){background-color:rgb(83 99 238 / 0.18)}::highlight(kb-reading-word){background-color:rgb(83 99 238 / 0.36)}";
const highlights = () => (typeof CSS !== "undefined" && "highlights" in CSS && typeof Highlight !== "undefined" ? CSS.highlights : null);

type Marks = { script: KbReaderScript; screen: KbScreenText; spans: KbSpan[] };
function alignWith(root: HTMLElement, script: KbReaderScript): Marks {
  const screen = readScreen(root);
  return { script, screen, spans: alignLines(screen.chars, screenSources(script.lines)) };
}

/** Escuchar un documento sin salir de él: los mandos arriba y la frase que suena marcada en el texto. */
export function KbReaderBar({ doc, start, proseRef, scrollRef, onSave, onNote, onEditWord, onClose }: Props) {
  const reader = useKbReader({
    doc,
    spotKey: doc.id,
    onFinish: () => reader.clearSpot(),
    begin: (script) => {
      const { offset, letter } = start;
      const root = proseRef.current;
      if (offset !== undefined) return Math.max(1, letter === undefined ? lineAtOffset(doc.content, script.lines, offset) : lineInBlock(doc.content, script.lines, offset, letter));
      return Math.max(1, letter !== undefined && root ? spanAt(alignWith(root, script).spans, letter) : 1);
    },
  });
  const { at, word, script, go } = reader;
  const [presenting, setPresenting] = useState(false);
  const [fixing, setFixing] = useState(false);
  const saving = useRef(false);
  const playRef = useRef<HTMLButtonElement>(null);
  // El foco pasa a los mandos: espacio pausa y sigue, también si se abrió con el teclado.
  useEffect(() => playRef.current?.focus({ preventScroll: true }), []);
  const { playing, play, pause } = reader;
  useEffect(() => {
    if (presenting || fixing) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== " " || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      // En un botón, un enlace o un campo, espacio hace lo suyo.
      if (event.target instanceof Element && event.target.closest("a,button,input,select,textarea,summary,[contenteditable=true],[role=dialog]")) return;
      event.preventDefault();
      if (playing) pause();
      else play();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [fixing, pause, play, playing, presenting]);

  // ─── La frase que suena, marcada en el documento ────────────────────────────
  const marks = useRef<Marks | null>(null);
  const align = useCallback(() => {
    const root = proseRef.current;
    if (!root) return null;
    const known = marks.current;
    // Un gráfico que termina de dibujarse cambia los nodos: se vuelve a mirar.
    if (known?.script === script && known.screen.pieces.every(({ node }) => node.isConnected)) return known;
    return (marks.current = alignWith(root, script));
  }, [proseRef, script]);

  useEffect(() => {
    const registry = highlights();
    const known = align();
    const span = known?.spans[at];
    const range = span ? rangeOf(known.screen, span.from, span.to) : null;
    if (range) registry?.set("kb-reading", new Highlight(range));
    else registry?.delete("kb-reading");
  }, [align, at]);
  useEffect(() => {
    const registry = highlights();
    const span = marks.current?.spans[at];
    const line = script.lines[at];
    const text = word === null ? "" : (/^\S+/.exec(line?.text.slice(word) ?? "")?.[0] ?? "");
    const from = span && text && line.text === line.source ? span.from + compactText(line.text.slice(0, word!)).length : null;
    const range = from === null ? null : rangeOf(marks.current!.screen, from, from + compactText(text).length);
    if (range) registry?.set("kb-reading-word", new Highlight(range));
    else registry?.delete("kb-reading-word");
  }, [at, script, word]);
  useEffect(() => () => MARKS.forEach((name) => highlights()?.delete(name)), []);

  // La página sigue a la voz, salvo que alguien la esté moviendo.
  const moved = useRef(-HANDS_OFF);
  useEffect(() => {
    const scroller = scrollRef.current;
    const onMove = () => {
      moved.current = performance.now();
    };
    const events = ["wheel", "touchmove"] as const;
    events.forEach((name) => scroller?.addEventListener(name, onMove, { passive: true }));
    return () => events.forEach((name) => scroller?.removeEventListener(name, onMove));
  }, [scrollRef]);
  useEffect(() => {
    const scroller = scrollRef.current;
    const known = align();
    const span = known?.spans[at];
    const range = span ? rangeOf(known.screen, span.from, span.to) : null;
    if (!scroller || !range || performance.now() - moved.current < HANDS_OFF) return;
    const view = scroller.getBoundingClientRect();
    const box = range.getBoundingClientRect();
    if (box.top >= view.top + 24 && box.bottom <= view.top + view.height * 0.75) return;
    scroller.scrollBy({ top: box.top - view.top - view.height * 0.3, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [align, at, scrollRef]);

  // Pulsar una frase lleva la lectura allí.
  useEffect(() => {
    const root = proseRef.current;
    if (!root) return;
    const onClick = (event: MouseEvent) => {
      if ((event.target as Element).closest("a, button, input, summary, select, textarea") || !(window.getSelection()?.isCollapsed ?? true)) return;
      const point = document.caretPositionFromPoint?.(event.clientX, event.clientY);
      const range = point ? null : document.caretRangeFromPoint?.(event.clientX, event.clientY);
      const node = point?.offsetNode ?? range?.startContainer;
      const letter = node ? letterAt(root, node, point?.offset ?? range?.startOffset ?? 0) : null;
      const to = letter === null ? -1 : spanAt(align()?.spans ?? [], letter);
      if (to !== -1) go(to);
    };
    root.addEventListener("click", onClick);
    return () => root.removeEventListener("click", onClick);
  }, [align, go, proseRef]);

  // ─── Partes ─────────────────────────────────────────────────────────────────
  const { parts } = script;
  const part = parts.findLastIndex(({ line }) => line <= at);
  const stageParts = useMemo<KbStagePart[]>(
    () => parts.map(({ title, level, line }, i) => ({ key: `${i}`, title, level, current: i === part, onSelect: () => go(line) })),
    [go, part, parts],
  );
  const resume = () => {
    if (!reader.spot) return;
    reader.forgetSpot();
    reader.play(reader.spot.at);
  };

  return (
    <section aria-label="Lectura en voz alta" className="shrink-0 border-b border-line bg-surface-elevated px-3 py-2 text-text-primary sm:px-4">
      <style>{MARK_STYLES}</style>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <KbReaderTransport reader={reader} playRef={playRef} />
        {parts.length > 1 && (
          <select
            aria-label="Parte"
            value={part}
            onChange={(event) => go(parts[Number(event.target.value)].line)}
            className="h-11 w-40 min-w-0 flex-1 cursor-pointer rounded-control border border-line bg-surface-elevated px-2 text-sm text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-focus sm:max-w-64 lg:h-10"
          >
            {parts.map(({ title, level }, i) => <option key={i} value={i}>{"\u2003".repeat(level - 1)}{title}</option>)}
          </select>
        )}
        <KbReaderVoice reader={reader} className="flex-1 basis-60 sm:max-w-80" />
        <div className="ml-auto flex items-center gap-1">
          <Button
            variant="ghost"
            className="px-3!"
            onClick={() => {
              reader.pause();
              setFixing(true);
            }}
          >
            <HugeiconsIcon icon={PencilEdit02Icon} size={16} aria-hidden="true" /> Corregir
          </Button>
          <Button
            variant="secondary"
            className="px-3!"
            onClick={() => {
              // Quien presenta comparte la pantalla y empieza cuando está listo.
              reader.pause();
              setPresenting(true);
            }}
          >
            <HugeiconsIcon icon={Presentation01Icon} size={16} aria-hidden="true" /> Presentar
          </Button>
          <button type="button" aria-label="Cerrar la lectura" title="Cerrar la lectura" onClick={onClose} className={READER_ICON_BUTTON}>
            <HugeiconsIcon icon={Cancel01Icon} size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
      {!presenting && <KbReaderMessage reader={reader} onResume={resume} className="[&>p]:pt-2" />}

      <KbDialog open={fixing} onClose={() => !saving.current && setFixing(false)} title="Corregir la frase">
        <KbReaderFix
          reader={reader}
          onSave={onSave}
          onNote={onNote}
          onBusy={(busy) => {
            saving.current = busy;
          }}
          onCancel={() => setFixing(false)}
          onDone={() => {
            setFixing(false);
            reader.play();
          }}
        />
      </KbDialog>
      {presenting && (
        <KbReaderStage
          reader={reader}
          title={doc.title || "Sin título"}
          parts={stageParts}
          onSave={onSave}
          onNote={onNote}
          onResume={resume}
          onEditWord={onEditWord}
          onClose={() => {
            reader.pause();
            setPresenting(false);
          }}
        />
      )}
    </section>
  );
}

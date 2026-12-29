"use client";

import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon, File02Icon, FullscreenIcon, LeftToRightListBulletIcon, PencilEdit02Icon, PlayIcon, Settings02Icon } from "@hugeicons/core-free-icons";
import KbMarkdown from "@/src/components/kb/KbMarkdown";
import { KbReaderFix, KbReaderMessage, KbReaderTransport, KbReaderVoice, READER_ICON_BUTTON, type KbReaderEdges, type KbReaderSave } from "@/src/components/kb/KbReaderControls";
import { KbReaderMenu } from "@/src/components/kb/KbReaderMenu";
import { Button, useDialog } from "@/src/components/ui";
import type { ActionMenuItem } from "@/src/components/ui/ActionMenu";
import { cn } from "@/src/components/ui/cn";
import { READER_SIZE, type KbReader } from "@/src/hooks/useKbReader";
import { compactText } from "@/src/lib/kb-markdown-index";
import type { KbReaderLine } from "@/src/lib/kb-reader-script";
import { sourceLetter, wordAt, type KbWordSpot } from "@/src/lib/kb-reading-marks";
import "./kb-reader.css";

/** Frases dibujadas alrededor de la que suena. Un libro tiene miles: el resto se añade al acercarse, leyendo o moviendo la página. */
const BEFORE = 150;
const AFTER = 350;
const EDGE = 40;
const MORE = 200;
const MOST = 1_200;
const HIDE_AFTER = 3_500;

export type KbStagePart = { key: string; title: string; level: number; current: boolean; onSelect: () => void };
type Props = {
  reader: KbReader;
  title: string;
  parts: KbStagePart[];
  onSave: KbReaderSave;
  onNote?: () => void;
  /** Se abre la corrección. */
  onFix?: () => void;
  onResume: () => void;
  /** Ir al documento, a esa palabra, para escribir allí. */
  onEditWord: (word: KbWordSpot) => void;
  /** En una carpeta: hay otro documento antes o después. */
  edges?: KbReaderEdges;
  onEdge?: (side: -1 | 1) => void;
  onClose: () => void;
  /** Aviso de quien lo abre: cargando, un fallo al leer o algo sin guardar. */
  notice?: ReactNode;
};

/** Leer con voz a pantalla completa, para compartirla: todo el texto en grande y en gris, y en negro lo que suena. Tapa todo el CRM, avisos incluidos. */
export function KbReaderStage({ reader, title, parts, onSave, onNote, onFix, onResume, onEditWord, edges, onEdge, onClose, notice }: Props) {
  const { at, playing, script, prefs, setPrefs } = reader;
  const [view, setView] = useState({ from: 0, to: 0 });
  const total = script.lines.length;
  if (view.to > total || (view.from > 0 && at - view.from < EDGE) || (view.to < total && view.to - at < EDGE)) {
    const near = at >= view.from && at < view.to && view.to <= total && view.to - view.from < MOST;
    setView({ from: near ? Math.max(0, Math.min(view.from, at - BEFORE)) : Math.max(0, at - BEFORE), to: Math.min(total, at + AFTER) });
  }
  const rootRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const playRef = useRef<HTMLButtonElement>(null);
  const [panel, setPanel] = useState<"parts" | "fix" | null>(null);
  const [options, setOptions] = useState(false);
  const [quiet, setQuiet] = useState(false);
  const [full, setFull] = useState(false);

  const saving = useRef(false);
  const closePanel = () => {
    if (saving.current) return;
    setPanel(null);
  };
  /** Menú del clic derecho: dónde se pulsó, sobre qué palabra y si la voz estaba sonando. */
  const [menu, setMenu] = useState<{ x: number; y: number; word: KbWordSpot; label: string; resume: boolean } | null>(null);
  const closeMenu = () => {
    setMenu(null);
    playRef.current?.focus();
    if (menu?.resume) reader.play();
  };
  useDialog(rootRef, true, () => (menu ? closeMenu() : panel ? closePanel() : onClose()));
  // Al abrir y al cerrar un panel. Mientras se corrige los mandos no admiten foco: se espera a que vuelvan.
  useEffect(() => {
    if (!panel) playRef.current?.focus();
  }, [panel]);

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

  // Al añadir o quitar texto por arriba, lo que se está viendo no se mueve.
  const held = useRef<{ line: HTMLElement; top: number } | null>(null);
  useLayoutEffect(() => {
    const box = textRef.current;
    const before = held.current;
    held.current = null;
    if (box && before?.line.isConnected) box.scrollTop += before.line.getBoundingClientRect().top - before.top;
  }, [view.from]);

  // ─── La frase de ahora, siempre a la vista ──────────────────────────────────
  const placed = useRef(false);
  useLayoutEffect(() => {
    const box = textRef.current;
    // En una tabla, la fila que suena: la tabla entera puede no caber.
    const now = box?.querySelector<HTMLElement>("[data-now] tr.is-now") ?? box?.querySelector<HTMLElement>("[data-now]");
    if (!box || !now) return;
    const place = (behavior: ScrollBehavior) => {
      const [outer, inner] = [box.getBoundingClientRect(), now.getBoundingClientRect()];
      box.scrollTo({ top: box.scrollTop + inner.top - outer.top - Math.max(24, (outer.height - inner.height) * 0.4), behavior });
    };
    // Al abrir se va directo: un recorrido largo añadiría texto por el camino y acabaría en otro sitio.
    place(!placed.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth");
    placed.current = true;
    let first = true;
    const watch = new ResizeObserver(() => {
      if (!first) place("instant");
      first = false;
    });
    watch.observe(box);
    watch.observe(now);
    return () => watch.disconnect();
  }, [at, script, panel]);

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
    if (panel === "fix" || menu) return;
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
    onFix?.();
    reader.pause();
    setPanel("fix");
  };
  const resize = (step: number) => setPrefs({ size: Math.round(Math.min(READER_SIZE.max, Math.max(READER_SIZE.min, prefs.size + step)) * 10) / 10 });

  const blocks = useMemo(() => toBlocks(script.lines), [script]);

  /** La palabra que hay bajo el puntero. */
  const wordUnder = (event: React.MouseEvent): (KbWordSpot & { label: string }) | null => {
    const root = (event.target as Element).closest<HTMLElement>("[data-block]");
    const block = root && blocks.find(({ from }) => from === Number(root.dataset.block));
    if (!root || !block) return null;
    const row = block.rows ? (event.target as Element).closest("tr") : null;
    const found = row && block.rows ? rowsOf(root, block.rows).indexOf(row) : 0;
    const line = block.from + Math.max(0, found);
    const text = (found !== -1 && row) || root.querySelector<HTMLElement>("[data-text]");
    const point = document.caretPositionFromPoint?.(event.clientX, event.clientY);
    const range = point ? null : document.caretRangeFromPoint?.(event.clientX, event.clientY);
    const node = point?.offsetNode ?? range?.startContainer;
    const word = text && node ? wordAt(text, node, point?.offset ?? range?.startOffset ?? 0) : null;
    const { kind, text: shown, source } = script.lines[line];
    // Una fila sin tabla dibujada se enseña con comas que el documento no tiene.
    const own = (letter: number) => (kind === "row" && !row ? sourceLetter(shown, source, letter) : letter);
    const label = word && text ? compactText(text.textContent ?? "").slice(word.from, word.to) : "";
    return { line, from: own(word?.from ?? 0), to: own(word?.to ?? 0), label };
  };
  // El primer clic mueve el texto, así que el doble clic se queda con la palabra del primero.
  const pressed = useRef<KbWordSpot | null>(null);
  const onTextClick = (event: React.MouseEvent) => {
    if (event.detail >= 2) {
      const word = pressed.current;
      pressed.current = null;
      if (word && !saving.current) onEditWord(word);
      return;
    }
    pressed.current = null;
    if (panel === "fix" || (event.target as Element).closest("a, button, input, summary, textarea") || !(window.getSelection()?.isCollapsed ?? true)) return;
    const word = wordUnder(event);
    if (!word) return;
    pressed.current = word;
    // Pulsar la frase en negro es corregirla; pulsar otra lleva la lectura allí.
    if (word.line === at) openFix();
    else reader.go(word.line);
  };
  const onTextMenu = (event: React.MouseEvent) => {
    if (panel === "fix") return;
    const word = wordUnder(event);
    if (!word) return;
    event.preventDefault();
    // En pausa mientras se elige: el texto no se mueve ni cambia de documento.
    reader.pause();
    setMenu({ x: event.clientX, y: event.clientY, word, label: word.label, resume: playing });
  };
  const menuItems: ActionMenuItem[] = !menu ? [] : [
    {
      key: "read",
      label: "Leer desde aquí",
      icon: PlayIcon,
      onSelect: () => {
        setMenu(null);
        playRef.current?.focus();
        reader.play(menu.word.line);
      },
    },
    {
      key: "fix",
      label: script.lines[menu.word.line]?.editable ? "Corregir esta frase" : "Dejar una nota aquí",
      icon: PencilEdit02Icon,
      onSelect: () => {
        setMenu(null);
        reader.go(menu.word.line);
        openFix();
      },
    },
    { key: "document", label: "Editar en el documento", icon: File02Icon, onSelect: () => onEditWord(menu.word) },
  ];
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

        <div
          ref={textRef}
          className="kb-reader-text relative min-w-0 flex-1 overflow-y-auto overflow-x-hidden"
          onScroll={(event) => {
            const { scrollTop, scrollHeight, clientHeight } = event.currentTarget;
            if (view.to < script.lines.length && scrollHeight - scrollTop - clientHeight < 2_000) setView({ from: view.from, to: Math.min(script.lines.length, view.to + MORE) });
            else if (view.from > 0 && scrollTop < 1_000) {
              const line = event.currentTarget.querySelector<HTMLElement>("[data-block]");
              held.current = line && { line, top: line.getBoundingClientRect().top };
              setView({ from: Math.max(0, view.from - MORE), to: view.to });
            }
          }}
          onClick={onTextClick}
          onContextMenu={onTextMenu}
        >
          {blocks.map((block) => {
            if (block.to <= view.from || block.from >= view.to) return null;
            const now = at >= block.from && at < block.to;
            const line = <StageLine key={block.from} block={block} at={now ? at : null} word={now ? reader.word : null} marked={panel !== "fix"} />;
            if (!now || panel !== "fix") return line;
            // Se escribe sobre la frase. Lleva su propia clave: si la frase cambia de sitio, no se pierde lo escrito.
            return [
              script.lines[at].editable ? null : line,
              <section key="fix" data-now aria-label="Corregir" className="kb-reader-line text-text-primary">
                <KbReaderFix
                  inPlace
                  reader={reader}
                  onSave={onSave}
                  onNote={onNote}
                  onBusy={(busy) => {
                    saving.current = busy;
                  }}
                  onCancel={closePanel}
                  onOpenDocument={() => onEditWord({ line: at, from: 0, to: 0 })}
                  onDone={() => {
                    saving.current = false;
                    closePanel();
                    reader.play();
                  }}
                />
              </section>,
            ];
          }).flat()}
        </div>
      </div>
      {menu && <KbReaderMenu x={menu.x} y={menu.y} header={menu.label && `«${menu.label}»`} items={menuItems} onClose={closeMenu} />}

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

/** Una frase o, en una tabla, todas sus filas juntas. */
type StageBlock = { from: number; to: number; line: KbReaderLine; rows: string[] | null };
function toBlocks(lines: readonly KbReaderLine[]): StageBlock[] {
  const blocks: StageBlock[] = [];
  lines.forEach((line, i) => {
    const last = blocks.at(-1);
    // Cada fila lleva la tabla hasta ella: la última la lleva entera.
    if (last?.rows && line.kind === "row" && line.markdown && last.line.block?.start === line.block?.start) {
      last.to = i + 1;
      last.line = line;
      last.rows.push(line.source);
    } else blocks.push({ from: i, to: i + 1, line, rows: line.kind === "row" && line.markdown ? [line.source] : null });
  });
  return blocks;
}

/** Las filas de la tabla en pantalla que se leen, en orden: las vacías no están en el guion. */
function rowsOf(root: HTMLElement, rows: readonly string[]): (HTMLTableRowElement | null)[] {
  const drawn = [...root.querySelectorAll("tr")];
  let next = 0;
  return rows.map((source) => {
    const found = drawn.findIndex((row, i) => i >= next && compactText(row.textContent ?? "") === compactText(source));
    if (found === -1) return null;
    next = found + 1;
    return drawn[found];
  });
}

/** Gris mientras espera y cuando ya se leyó; negro cuando suena. Sin cambios no se vuelve a dibujar: un libro tiene miles. */
const StageLine = memo(function StageLine({ block, at, word, marked }: { block: StageBlock; at: number | null; word: number | null; marked: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const { line, rows, from } = block;
  // Antes de que la pantalla vaya a la fila que suena.
  useLayoutEffect(() => {
    if (!rows || at === null || !ref.current) return;
    const row = rowsOf(ref.current, rows)[at - from];
    row?.classList.add("is-now");
    return () => row?.classList.remove("is-now");
  }, [at, from, rows]);
  const now = at !== null;
  return (
    <div ref={ref} data-block={from} data-now={(now && marked) || undefined} className={cn("kb-reader-line", now ? "text-text-primary" : "is-waiting")}>
      {line.markdown ? (
        <span className={cn("kb-reader-figure block", !now && "is-waiting")}><KbMarkdown content={line.markdown} /></span>
      ) : (
        <span className={cn("flex gap-[0.4em]", (line.kind === "title" || line.kind === "heading") && "kb-reader-heading")}>
          {line.marker && <span aria-hidden="true" className="shrink-0">{line.marker}</span>}
          <span data-text className="min-w-0">
            {!now ? line.text : [...line.text.matchAll(/\S+|\s+/g)].map(({ 0: text, index }) => (
              <span key={index} className={text.trim() ? cn("kb-reader-word", word !== null && word >= index && word < index + text.length && "is-now") : undefined}>{text}</span>
            ))}
          </span>
        </span>
      )}
    </div>
  );
});

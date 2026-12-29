"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { NextIcon, PauseIcon, PlayIcon, PreviousIcon } from "@hugeicons/core-free-icons";
import { Button } from "@/src/components/ui";
import { cn } from "@/src/components/ui/cn";
import { READER_RATES, type KbReader } from "@/src/hooks/useKbReader";
import { kbRequest } from "@/src/lib/kb-client";
import { changeKbReaderLine, lineAnchor, relocateLine } from "@/src/lib/kb-reader-script";
import { kbTextVersion } from "@/src/lib/kb-version";

export const READER_ICON_BUTTON =
  "crm-press flex size-11 shrink-0 items-center justify-center rounded-control text-text-primary outline-none hover:bg-nav-hover focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-40 lg:size-10";
const SELECT =
  "h-11 min-w-0 cursor-pointer rounded-control border border-line bg-surface-elevated px-2 text-sm text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-focus lg:h-10";

const PROBLEMS: Record<NonNullable<KbReader["problem"]>, string> = {
  missing: "Este navegador no tiene voces en español. Puedes avanzar con Anterior y Siguiente.",
  silent: "La voz no está sonando. Sube el volumen, prueba con otra voz o abre el CRM en Chrome o Safari.",
  failed: "La voz no respondió. Vuelve a intentarlo o prueba con otra.",
};

export type KbReaderEdges = { before: boolean; after: boolean };

/** Anterior, leer o pausar, y siguiente. `onEdge`: al salirse por un lado, en una carpeta, se pasa de documento. */
export function KbReaderTransport({ reader, edges, onEdge, playRef }: { reader: KbReader; edges?: KbReaderEdges; onEdge?: (side: -1 | 1) => void; playRef?: React.Ref<HTMLButtonElement> }) {
  const { at, playing, script } = reader;
  const last = script.lines.length - 1;
  return (
    <div className="flex shrink-0 items-center gap-1">
      <button type="button" className={READER_ICON_BUTTON} aria-label="Frase anterior" title="Frase anterior" disabled={at <= 0 && !edges?.before} onClick={() => (at > 0 ? reader.go(at - 1) : onEdge?.(-1))}>
        <HugeiconsIcon icon={PreviousIcon} size={18} aria-hidden="true" />
      </button>
      <Button ref={playRef} disabled={reader.problem === "missing" || last < 0} onClick={() => (playing ? reader.pause() : reader.play())} className="w-28">
        <HugeiconsIcon icon={playing ? PauseIcon : PlayIcon} size={16} aria-hidden="true" /> {playing ? "Pausar" : "Leer"}
      </Button>
      <button type="button" className={READER_ICON_BUTTON} aria-label="Frase siguiente" title="Frase siguiente" disabled={at >= last && !edges?.after} onClick={() => (at < last ? reader.go(at + 1) : onEdge?.(1))}>
        <HugeiconsIcon icon={NextIcon} size={18} aria-hidden="true" />
      </button>
    </div>
  );
}

export function KbReaderVoice({ reader, className }: { reader: KbReader; className?: string }) {
  const { voices, voice, prefs, setPrefs } = reader;
  return (
    <div className={cn("flex min-w-0 items-center gap-2", className)}>
      <select aria-label="Voz" className={`${SELECT} w-44 flex-1`} value={voice?.voiceURI ?? ""} disabled={voices.length === 0} onChange={(event) => setPrefs({ voice: event.target.value })}>
        {voices.length === 0 && <option value="">{reader.problem === "missing" ? "Sin voces en español" : "Buscando voces…"}</option>}
        {voices.map((item) => (
          // Una voz que no está en el equipo recibe el texto por internet: se dice antes de elegirla.
          <option key={item.voiceURI} value={item.voiceURI}>{item.name}{item.localService ? "" : " (envía el texto por internet)"}</option>
        ))}
      </select>
      <select aria-label="Velocidad" className={SELECT} value={prefs.rate} onChange={(event) => setPrefs({ rate: Number(event.target.value) })}>
        {READER_RATES.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
      </select>
    </div>
  );
}

/** Lo que hay que saber ahora: la voz no suena, o se puede seguir donde se dejó. */
export function KbReaderMessage({ reader, onResume, className }: { reader: KbReader; onResume: () => void; className?: string }) {
  return (
    <div role="status" className={cn("text-sm", className)}>
      {reader.problem ? (
        <p className="font-medium text-danger">{PROBLEMS[reader.problem]}</p>
      ) : reader.spot ? (
        <p className="flex flex-wrap items-center gap-x-1 text-text-secondary-strong">
          La última vez te quedaste en otro punto.
          <Button size="sm" variant="link" onClick={onResume}>Seguir desde ahí</Button>
          <Button size="sm" variant="ghost" onClick={reader.forgetSpot}>No, gracias</Button>
        </p>
      ) : null}
    </div>
  );
}

export type KbReaderSave = (content: string) => Promise<{ ok: true } | { ok: false; error: string; /** El cambio está puesto en el documento, aunque sin guardar: no hay que repetirlo. */ applied?: true }>;

/** Corregir la frase en la que se paró: cambiar su texto, dejar una nota, o las dos cosas. */
export function KbReaderFix({ reader, onSave, onNote, onBusy, onDone, onCancel, inPlace = false, onOpenDocument }: { reader: KbReader; onSave: KbReaderSave; onNote?: () => void; /** Mientras guarda no se puede cerrar: se perdería lo escrito si falla. */ onBusy: (busy: boolean) => void; onDone: () => void; onCancel: () => void; /** Se escribe sobre la propia frase, en grande. */ inPlace?: boolean; onOpenDocument?: () => void }) {
  // La frase y el documento no cambian mientras se corrige, aunque la lectura se mueva.
  const [line] = useState(reader.line);
  const [docId] = useState(reader.doc.id);
  const [text, setText] = useState(line?.text ?? "");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; asNote?: boolean } | null>(null);
  /** El texto que ya se cambió, cuando solo falta la nota: reintentar no lo cambia otra vez. */
  const [saved, setSaved] = useState<string | null>(null);
  /** Dónde está la frase ahora en el documento. */
  const target = useRef({ line, at: reader.at, content: reader.doc.content });
  const live = useRef(reader);
  const mounted = useRef(true);
  const working = useRef(false);
  useLayoutEffect(() => {
    live.current = reader;
  });
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  if (!line) return null;

  const base = saved ?? line.text;
  const wanted = text.trim();
  const editable = line.editable;
  const changes = editable && wanted !== base;
  const removes = changes && !wanted;

  const run = async () => {
    if (reader.doc.id !== docId) return setError({ text: "La lectura pasó a otro documento. Vuelve a él para corregir esta frase." });
    if (changes) {
      // El documento pudo cambiar desde que se abrió la corrección: se busca la frase en el texto de ahora, primero en su sitio.
      const { lines } = reader.script;
      const { at } = target.current;
      const now = base === "" ? -1 : lines[at]?.text === base ? at : relocateLine(lines, base, at);
      const done = now === -1 ? { ok: false as const, reason: "Esa frase ya no está en el documento. Déjalo como nota" } : changeKbReaderLine(reader.doc.content, lines[now], wanted);
      if (!done.ok) return setError({ text: `${done.reason}.`, asNote: true });
      // Se sigue en el mismo sitio, aunque haya otra frase igual más adelante.
      reader.plan({ at: now, play: false });
      const result = await onSave(done.content);
      // La frase ocupa ahora otro espacio: su bloque termina antes o después.
      const { block } = lines[now];
      const placed = { line: { ...lines[now], block: block && { ...block, end: block.end + done.content.length - reader.doc.content.length } }, at: now, content: done.content };
      if (!result.ok && result.applied) {
        target.current = placed;
        setSaved(wanted);
        return setError({ text: result.error });
      }
      if (!result.ok) {
        // Al deshacer, o con el texto nuevo de otra persona, se vuelve a la frase que se corregía.
        const after = live.current.script.lines;
        const back = after[now]?.text === base ? now : relocateLine(after, base, now);
        if (back !== -1) {
          target.current.at = back;
          live.current.go(back);
        }
        // Con el texto de otra persona no se sabe cuál de varias frases iguales era: la elige quien corrige.
        const unsure = live.current.doc.content !== reader.doc.content && [lines, after].some((list) => list.filter((other) => other.text === base).length > 1);
        return setError({ text: unsure ? `${result.error} Esa frase estaba repetida: comprueba que la marcada es la que quieres cambiar.` : result.error });
      }
      target.current = placed;
      setSaved(wanted);
    }

    if (note.trim()) {
      const { line: place, content } = target.current;
      const about = line.kind === "title" || line.kind === "figure" || (editable && !wanted) ? null : editable && wanted !== line.text ? wanted : line.source;
      const result = await kbRequest(`/api/kb/${docId}/suggestions`, "No se guardó la nota", {
        method: "POST",
        body: { text: about, startOffset: about && place ? lineAnchor(content, { ...place, source: about }) : null, version: kbTextVersion({ title: "", content }), comment: note.trim() },
      });
      if (!result.ok) return setError({ text: `${changes || saved !== null ? "El cambio de texto ya está guardado, pero no la nota" : result.error}. Lo que escribiste sigue aquí: vuelve a intentarlo.` });
      onNote?.();
    }
    // Si se cerró el lector mientras se guardaba, la voz no vuelve a sonar.
    if (mounted.current) onDone();
  };
  const save = async () => {
    // Intro envía aunque el botón esté bloqueado: sin esto, un segundo Intro buscaría la frase ya cambiada y tocaría otra igual.
    if (working.current) return;
    working.current = true;
    setBusy(true);
    onBusy(true);
    setError(null);
    await run();
    working.current = false;
    setBusy(false);
    onBusy(false);
  };

  return (
    <form
      className={cn("flex flex-col text-text-primary", inPlace ? "gap-5" : "gap-4")}
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      {editable && inPlace ? (
        <textarea
          autoFocus
          data-kb-line
          aria-label="Texto de la frase"
          value={text}
          readOnly={busy}
          rows={Math.max(1, Math.ceil(text.length / 28))}
          onFocus={(event) => event.target.setSelectionRange(event.target.value.length, event.target.value.length)}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            // Es una sola frase: Intro la guarda.
            if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
            event.preventDefault();
            if (event.repeat) return;
            event.currentTarget.form?.requestSubmit();
          }}
          className={cn("kb-reader-edit", line.kind === "heading" && "kb-reader-heading")}
        />
      ) : editable ? (
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Texto de la frase
          <textarea autoFocus value={text} readOnly={busy} onChange={(event) => setText(event.target.value)} rows={5} className="crm-input resize-y text-base! font-normal" />
        </label>
      ) : (
        <p className="text-sm text-text-secondary-strong">
          {line.kind === "title" ? "El nombre del documento se cambia desde el editor." : "Las tablas y las figuras se cambian desde el editor."} Aquí puedes dejar una nota.
        </p>
      )}
      <label className={cn("flex flex-col gap-1.5 text-sm font-medium", inPlace && "max-w-xl")}>
        Nota para revisar después
        <textarea autoFocus={!editable} value={note} readOnly={busy} onChange={(event) => setNote(event.target.value)} rows={inPlace ? 2 : 3} aria-describedby="kb-reader-note" placeholder="Lo que pide el cliente" className="crm-input resize-y text-base! font-normal" />
        <span id="kb-reader-note" className="text-xs font-normal text-text-secondary-strong">Queda en Sugerencias. También la ve quien tenga un enlace para comentar este documento.</span>
      </label>
      {error && (
        <div role="alert" className="text-sm font-medium text-danger">
          {error.text}
          {error.asNote && editable && (
            <Button
              size="sm"
              variant="link"
              onClick={() => {
                setNote((before) => [before.trim(), wanted ? `Cambiar por: «${wanted}»` : "Quitar esta frase"].filter(Boolean).join("\n"));
                setText(base);
                setError(null);
              }}
            >
              Dejarlo como nota
            </Button>
          )}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={busy} disabled={!changes && !note.trim() && saved === null}>{removes ? "Quitar la frase y seguir" : "Guardar y seguir"}</Button>
        <Button variant="ghost" disabled={busy} onClick={onCancel}>Cancelar</Button>
        {onOpenDocument && !changes && !note.trim() && saved === null && <Button variant="ghost" disabled={busy} onClick={onOpenDocument}>Abrir en el documento</Button>}
      </div>
    </form>
  );
}
